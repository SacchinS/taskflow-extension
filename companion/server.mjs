// Taskflow companion: a local-only OCR server for the Taskflow extension.
//
// Runs on your own Mac and reads assignment screenshots with Claude through
// the Claude Agent SDK, authenticated with *your* Claude Code login (your
// Claude subscription). It is for personal use only: it listens on 127.0.0.1
// and only accepts requests from Chrome extensions. Don't deploy it to a
// server or share it with other users.

import http from "node:http";
import os from "node:os";
import fs from "node:fs";
import path from "node:path";
import { query } from "@anthropic-ai/claude-agent-sdk";

// Always use the Claude Code login, never an API key that happens to be in the env.
delete process.env.ANTHROPIC_API_KEY;
delete process.env.ANTHROPIC_AUTH_TOKEN;

const HOST = "127.0.0.1";
const PORT = Number(process.env.TASKFLOW_PORT || 47821);
const MODEL = process.env.TASKFLOW_MODEL || "claude-opus-5-5";
const MAX_BODY_BYTES = 25 * 1024 * 1024;

// Empty working directory so the agent never sees a project.
const WORKDIR = fs.mkdtempSync(path.join(os.tmpdir(), "taskflow-companion-"));

const TASK_SCHEMA = {
  type: "object",
  properties: {
    tasks: {
      type: "array",
      items: {
        type: "object",
        properties: {
          name: { type: "string", description: "Assignment title" },
          due_date: { type: "string", description: "Due date as YYYY-MM-DD, or empty string if none is shown" },
          description: { type: "string", description: "One or two sentence summary of what must be done" },
          label: { type: "string", description: "The best-matching class from the provided list, or empty string" },
        },
        required: ["name", "due_date", "description", "label"],
        additionalProperties: false,
      },
    },
  },
  required: ["tasks"],
  additionalProperties: false,
};

const SYSTEM_PROMPT = `You extract assignment details from screenshots of course websites (Canvas, Gradescope, Google Classroom, course pages, PDFs, emails).
Return one entry in "tasks" per distinct assignment visible; return an empty list if the screenshot shows no assignment.
Use only information visible in the screenshot. Resolve relative dates ("next Friday") against today's date. Write due_date as YYYY-MM-DD.
For "label", pick the class from the user's class list that the assignment belongs to (fuzzy match on course names and codes); use an empty string if none fits.`;

function parseDataUrl(dataUrl) {
  const m = /^data:(image\/(?:png|jpeg|gif|webp));base64,(.+)$/s.exec(dataUrl || "");
  if (!m) throw Object.assign(new Error("image must be a base64 data URL (png, jpeg, gif or webp)"), { status: 400 });
  return { mediaType: m[1], data: m[2] };
}

async function extractTasks(image, labels) {
  const { mediaType, data } = parseDataUrl(image);
  const today = new Date().toISOString().slice(0, 10);
  const classList = labels.length ? labels.map((l) => `- ${l}`).join("\n") : "(none provided)";

  async function* prompt() {
    yield {
      type: "user",
      parent_tool_use_id: null,
      message: {
        role: "user",
        content: [
          { type: "image", source: { type: "base64", media_type: mediaType, data } },
          { type: "text", text: `Today's date: ${today}\n\nMy classes:\n${classList}\n\nExtract the assignment details from this screenshot.` },
        ],
      },
    };
  }

  for await (const message of query({
    prompt: prompt(),
    options: {
      model: MODEL,
      systemPrompt: SYSTEM_PROMPT,
      tools: [],
      settingSources: [],
      persistSession: false,
      maxTurns: 4,
      cwd: WORKDIR,
      outputFormat: { type: "json_schema", schema: TASK_SCHEMA },
    },
  })) {
    if (message.type !== "result") continue;
    if (message.subtype === "success" && message.structured_output) return message.structured_output;
    const detail = message.subtype === "success" ? message.result : (message.errors || []).join("; ") || message.subtype;
    throw new Error(`Claude couldn't extract the assignment: ${detail}`);
  }
  throw new Error("Claude returned no result");
}

function send(res, status, body, origin) {
  const headers = { "Content-Type": "application/json" };
  if (origin) {
    headers["Access-Control-Allow-Origin"] = origin;
    headers["Access-Control-Allow-Headers"] = "Content-Type";
    headers["Access-Control-Allow-Methods"] = "GET, POST, OPTIONS";
  }
  res.writeHead(status, headers);
  res.end(body === null ? "" : JSON.stringify(body));
}

function readBody(req) {
  return new Promise((resolve, reject) => {
    let size = 0;
    const chunks = [];
    req.on("data", (c) => {
      size += c.length;
      if (size > MAX_BODY_BYTES) {
        reject(Object.assign(new Error("image too large"), { status: 413 }));
        req.destroy();
      } else chunks.push(c);
    });
    req.on("end", () => resolve(Buffer.concat(chunks).toString("utf8")));
    req.on("error", reject);
  });
}

const server = http.createServer(async (req, res) => {
  const origin = req.headers.origin || "";
  const fromExtension = origin.startsWith("chrome-extension://");

  if (req.method === "GET" && req.url === "/health") {
    return send(res, 200, { ok: true, model: MODEL }, fromExtension ? origin : null);
  }

  // Websites can't spoof Origin, so this keeps random pages from using your subscription.
  if (!fromExtension) return send(res, 403, { error: "Only the Taskflow extension can use this server." });

  if (req.method === "OPTIONS") return send(res, 204, null, origin);

  if (req.method === "POST" && req.url === "/process-image") {
    const started = Date.now();
    try {
      const body = JSON.parse(await readBody(req));
      const labels = Array.isArray(body.labels) ? body.labels.filter((l) => typeof l === "string").slice(0, 50) : [];
      const result = await extractTasks(body.image, labels);
      console.log(`[taskflow] extracted ${result.tasks.length} task(s) in ${Date.now() - started}ms`);
      return send(res, 200, result, origin);
    } catch (err) {
      console.error("[taskflow] error:", err.message);
      return send(res, err.status || 500, { error: err.message }, origin);
    }
  }

  send(res, 404, { error: "not found" }, origin);
});

server.listen(PORT, HOST, () => {
  console.log(`[taskflow] companion listening on http://${HOST}:${PORT} (model: ${MODEL})`);
});
