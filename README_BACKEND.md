1) Install:
   cd server
   npm install

2) Set environment variables (example):
   export ATL_CLIENT_ID=your_atl_client_id
   export ATL_CLIENT_SECRET=your_atl_client_secret
   export BASE_URL=https://your-backend-domain
   export OPENAI_API_KEY=sk-...
   export DEMO_PROJECT_KEY=YOUR_JIRA_PROJECT_KEY
   export DEMO_CLOUD_ID=your_cloud_id (optional)

3) Start server:
   npm start

4) Configure Atlassian app:
   - In Atlassian developer console, create app, set redirect URI to:
       https://YOUR_BACKEND_DOMAIN/auth/callback
   - Use the Client ID & secret above.

5) In extension/manifest.json set host_permissions to your backend domain.

6) Load extension in Chrome (developer mode).
   Click "Sign in with Atlassian" from popup: this opens backend /auth/start and completes OAuth.

7) For production:
   - Replace placeholder OCR/LLM functions with your Gemini/OpenAI code.
   - Persist sessions & tokens in a real DB.
   - Use HTTPS, secure cookies, CSRF protections.
