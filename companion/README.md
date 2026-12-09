# Taskflow companion

A small local server that reads assignment screenshots for the Taskflow extension. It uses the Claude Agent SDK with **your Claude Code login**, so requests count against your Claude subscription instead of API billing.

**Personal use only.** It listens on `127.0.0.1:47821`, rejects requests that don't come from a Chrome extension, and ignores any `ANTHROPIC_API_KEY` in the environment. Don't deploy it to a server or share it: Anthropic doesn't allow products to offer claude.ai login or subscription limits to their users. To let other people use Taskflow, use a hosted server with an API key instead.

## Setup

Requires Node 18+ and Claude Code signed in on this Mac (`claude` → `/login`).

```sh
cd companion
npm install
npm start            # runs in the foreground
```

### Start automatically at login

```sh
./install-launch-agent.sh            # install and start now
./install-launch-agent.sh uninstall  # remove
```

Logs go to `~/Library/Logs/taskflow-companion.log`.

## Configuration

| Variable | Default |
|---|---|
| `TASKFLOW_PORT` | `47821` (also update `popup.js` and `manifest.json` if you change it) |
| `TASKFLOW_MODEL` | `claude-opus-5-5` |

## API

`POST /process-image` with `{ "image": "data:image/png;base64,...", "labels": ["Math 101", ...] }` returns
`{ "tasks": [{ "name", "due_date", "description", "label" }] }`. `GET /health` returns `{ "ok": true }`.
