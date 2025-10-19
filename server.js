// server.js - Node/Express backend (demo)
// ENV variables required:
// - ATL_CLIENT_ID
// - ATL_CLIENT_SECRET
// - BASE_URL (e.g. "https://YOUR_BACKEND_DOMAIN")
// - OPENAI_API_KEY (or GEMINI API key)  [if using LLM calls]
// - DEMO_CLOUD_ID and DEMO_PROJECT_KEY (if you want demo jira create shortcut)

const express = require('express');
const fetch = require('node-fetch');
const bodyParser = require('body-parser');
const cookieParser = require('cookie-parser');
const { v4: uuidv4 } = require('uuid');

const app = express();
app.use(bodyParser.json({ limit: '12mb' })); // images can be large (base64)
app.use(cookieParser());

// In-memory stores (replace with DB)
const sessions = {}; // sessionId -> { atlAccess, atlRefresh, cloudId, accountId, expiresAt, userinfo }
const authRequests = {}; // short-lived mapping for popup flow

// env
const CLIENT_ID = process.env.ATL_CLIENT_ID;
const CLIENT_SECRET = process.env.ATL_CLIENT_SECRET;
const BASE_URL = process.env.BASE_URL; // e.g. https://api.taskflow.example
const OPENAI_KEY = process.env.OPENAI_API_KEY; // optional

if (!CLIENT_ID || !CLIENT_SECRET || !BASE_URL) {
  console.error("Please set ATL_CLIENT_ID, ATL_CLIENT_SECRET and BASE_URL env vars.");
  process.exit(1);
}

// Utility: set session cookie
function createSession(res, data) {
  const sid = uuidv4();
  sessions[sid] = data;
  // cookie (secure, httpOnly). In dev you might set secure=false.
  res.cookie('tf_sid', sid, { httpOnly: true, secure: true, sameSite: 'lax' });
  return sid;
}

// --- OAuth start: redirect user to Atlassian auth ---
app.get('/auth/start', (req, res) => {
  // create state to validate
  const state = uuidv4();
  authRequests[state] = { created: Date.now() };

  const redirectUri = `${BASE_URL}/auth/callback`;
  const scopes = 'read:jira-user write:jira-work offline_access';
  const url = `https://auth.atlassian.com/authorize?audience=api.atlassian.com&client_id=${CLIENT_ID}&scope=${encodeURIComponent(scopes)}&redirect_uri=${encodeURIComponent(redirectUri)}&response_type=code&prompt=consent&state=${state}`;
  res.redirect(url);
});

// --- OAuth callback (Atlassian redirects here) ---
app.get('/auth/callback', async (req, res) => {
  const { code, state } = req.query;
  if (!code || !state || !authRequests[state]) {
    return res.status(400).send('Invalid OAuth callback');
  }
  delete authRequests[state];

  try {
    // Exchange code for tokens
    const tokenResp = await fetch('https://auth.atlassian.com/oauth/token', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        grant_type: 'authorization_code',
        client_id: CLIENT_ID,
        client_secret: CLIENT_SECRET,
        code,
        redirect_uri: `${BASE_URL}/auth/callback`
      })
    });
    const tokenJson = await tokenResp.json();

    if (!tokenJson.access_token) {
      console.error('token exchange failed', tokenJson);
      return res.status(500).send('Token exchange failed');
    }

    // get accessible resources (cloudId) so we can call Jira later
    const accessToken = tokenJson.access_token;
    const resourcesResp = await fetch('https://api.atlassian.com/oauth/token/accessible-resources', {
      method: 'GET',
      headers: { Authorization: `Bearer ${accessToken}` }
    });
    const resources = await resourcesResp.json();
    // pick first resource as default
    const resource = resources[0];
    if (!resource) {
      console.warn('No Atlassian resources available for user', resources);
    }

    // Create session cookie and store tokens
    const sessionData = {
      atlAccess: tokenJson.access_token,
      atlRefresh: tokenJson.refresh_token,
      atlExpiry: Date.now() + (tokenJson.expires_in || 3600) * 1000,
      cloudId: resource ? resource.id : process.env.DEMO_CLOUD_ID,
      accountId: resource ? resource.accountId : null,
      siteBaseUrl: resource ? resource.url : null
    };

    createSession(res, sessionData);

    // Final page: show a simple page telling user they can close
    const html = `
      <html><body style="font-family:Inter,system-ui,Arial,Helvetica;display:flex;align-items:center;justify-content:center;height:100vh">
        <div style="max-width:560px;padding:24px;border-radius:12px;box-shadow:0 8px 32px rgba(2,6,23,0.08)">
          <h2>Connected to Atlassian ✅</h2>
          <p>You can now return to the extension popup. Close this tab when ready.</p>
          <script>
            // try to notify extension via a tiny fetch to a special endpoint that sets a flag
            fetch('/notify-extension', { method:'POST', credentials:'include' }).catch(()=>{});
          </script>
        </div>
      </body></html>
    `;
    res.send(html);
  } catch (err) {
    console.error('auth callback error', err);
    res.status(500).send('Auth callback error');
  }
});

// small endpoint invoked by the callback page to mark the session as "connected" so the extension can detect via storage polling
app.post('/notify-extension', (req, res) => {
  // read cookie
  const sid = req.cookies?.tf_sid;
  if (!sid || !sessions[sid]) return res.status(400).send('no session');
  sessions[sid].connected = true;
  return res.json({ ok: true });
});

// helper middleware to get session from cookie
function requireSession(req, res, next) {
  const sid = req.cookies?.tf_sid;
  if (!sid || !sessions[sid]) return res.status(401).json({ error: 'not_authenticated' });
  req.session = sessions[sid];
  req.sid = sid;
  next();
}

// --- Analyze endpoint: run OCR + LLM to extract fields ---
// Input: { image: "data:image/png;base64,..." }
// Output: structured JSON: { assignmentName, dueDate, description, files:[], subtasks:[], labels:[]}
app.post('/api/analyze', requireSession, async (req, res) => {
  try {
    const { image } = req.body;
    if (!image) return res.status(400).json({ error: 'missing image' });

    // 1) (Optional) Run OCR to convert image to text. Here we'll call OpenAI as a placeholder
    // You must replace this with your Gemini/OCR flow if needed.
    const ocrText = await runOCRWithOpenAI(image);

    // 2) Call LLM to parse structured fields from ocrText
    const parsed = await parseAssignmentWithLLM(ocrText);

    return res.json(parsed);
  } catch (err) {
    console.error('analyze error', err);
    res.status(500).json({ error: String(err) });
  }
});

// --- Create issue in Jira endpoint ---
// Expects body: { className, assignmentName, dueDate, description, files, subtasks, points }
// Requires session cookies to map to Atlassian tokens
app.post('/api/create-issue', requireSession, async (req, res) => {
  try {
    const session = req.session;
    const { cloudId } = session;
    if (!cloudId) return res.status(400).json({ error: 'no_cloud_id' });

    const payload = req.body;
    // Build jira payload
    const jiraPayload = {
      fields: {
        project: { key: process.env.DEMO_PROJECT_KEY || 'PROJ' },
        summary: payload.assignmentName || 'New assignment',
        description: payload.description || '',
        issuetype: { name: 'Task' },
        labels: payload.labels || []
      }
    };
    // optional due date field mapping — Jira Cloud uses custom fields; this demo uses the "duedate" field:
    if (payload.dueDate) jiraPayload.fields.duedate = payload.dueDate;

    // POST to Jira
    const resp = await fetch(`https://api.atlassian.com/ex/jira/${cloudId}/rest/api/3/issue`, {
      method: 'POST',
      headers: {
        Authorization: `Bearer ${session.atlAccess}`,
        'Content-Type': 'application/json'
      },
      body: JSON.stringify(jiraPayload)
    });

    if (!resp.ok) {
      const errText = await resp.text();
      return res.status(resp.status).json({ error: errText });
    }
    const issueJson = await resp.json();
    // Optionally create subtasks too (requires additional calls)

    return res.json({ ok: true, issueKey: issueJson.key, issueId: issueJson.id, issue: issueJson });
  } catch (err) {
    console.error('create issue error', err);
    res.status(500).json({ error: String(err) });
  }
});

// --- Placeholder: OCR using OpenAI Vision (or Gemini if you replace it) ---
// This function shows a simple pattern: send base64 image to OpenAI Vision/LLM and get text.
// Replace with your real Gemini OCR API call.
async function runOCRWithOpenAI(dataUrl) {
  if (!process.env.OPENAI_API_KEY) {
    // fallback: return a small placeholder
    return "Scanned assignment: Read chapter 5 and answer questions 1-6. Due next Friday.";
  }
  // Example approach: send the image as base64 and ask the LLM to extract text
  // (Replace with correct OpenAI/Gemini APIs + SDK usage)
  // For demonstration: return a very simple extracted text
  return "Read chapter 5 and answer questions 1-6. Due: 2025-10-24.";
}

// --- Placeholder: parse assignment text into structured fields with LLM ---
async function parseAssignmentWithLLM(ocrText) {
  // In production, call an LLM to parse: e.g., send prompt "Extract assignment title, due date (ISO), description, subtasks, files, labels, className suggestion"
  // For the demo, return a fake parsed result derived from OCR text heuristics.
  return {
    assignmentName: (ocrText.match(/Read chapter \d+/) ? ocrText.match(/Read chapter \d+/)[0] : 'Assignment'),
    dueDate: (() => {
      const m = ocrText.match(/\d{4}-\d{2}-\d{2}/);
      if (m) return m[0];
      const m2 = ocrText.match(/Due[:\s]+([A-Za-z0-9 ,]+)/i);
      if (m2) return '';
      return '';
    })(),
    description: ocrText,
    files: [],
    subtasks: ['Read chapter 5', 'Answer questions 1-6'],
    labels: ['reading']
  };
}

const PORT = process.env.PORT || 8080;
app.listen(PORT, ()=>console.log(`Server running on ${PORT}`));
