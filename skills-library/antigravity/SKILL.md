---
name: antigravity
description: Run headless Google Antigravity CLI (agy) tasks powered by Gemini models for deep reasoning, code generation, research, and agentic workflows.
---

# Antigravity CLI Skill

Delegate tasks to **Google Antigravity CLI (`agy`)** in headless mode from inside Popebot live chat or background agent jobs.

## How It Works

`skills/antigravity/run.mjs` handles everything automatically:
1. Installs the official Linux `agy` CLI (`https://antigravity.google/cli/install.sh`) on first run if not already present.
2. Resolves your Gemini API key automatically from:
   - `GEMINI_API_KEY` or `GOOGLE_API_KEY` environment variables, or
   - Popebot's encrypted Agent Secrets (`GEMINI_API_KEY` or `GOOGLE_API_KEY` via `AGENT_JOB_TOKEN`).
3. Configures `~/.gemini/antigravity-cli/settings.json` with `"modelProvider": "gemini"` for non-interactive API-key authentication.
4. Executes `agy -p "<prompt>"` headlessly and returns the response to stdout.

## Setup (One-Time)

If Popebot is running a non-Gemini coding agent (e.g., Claude Code), make sure your Gemini API key is also stored in **Admin → Event Handler → Agent Secrets** (`/admin/event-handler/agent-secrets`) as `GEMINI_API_KEY` (or `GOOGLE_API_KEY`).

## Usage

```bash
# Verify binary and API key resolution without calling a model
skills/antigravity/run.mjs --check

# Run a read-only reasoning or code analysis task
skills/antigravity/run.mjs "Review src/auth.js for security issues and list concrete fixes."

# Return structured JSON output (includes conversation_id, status, response, usage)
skills/antigravity/run.mjs --json "Summarize the git diff in 5 bullet points."

# Specify model and reasoning effort
skills/antigravity/run.mjs --model gemini-4-neon --effort high "Design a migration plan for PostgreSQL."

# Allow file edits and command execution inside the container
skills/antigravity/run.mjs --auto-approve --cwd /workspace "Fix failing unit tests and verify they pass."

# Set a custom timeout (default: 10m)
skills/antigravity/run.mjs --timeout 15m "Refactor the data pipeline module."
```

## Flags

| Flag | Description |
|------|-------------|
| `--prompt <text>` | Prompt text (alternative to positional argument; use `-` to read from stdin) |
| `--model <slug>` | Optional Antigravity model slug (e.g. `gemini-4-neon`, `gemini-4-carbon`, `gemini-4-hydrogen`) |
| `--effort <level>` | Reasoning effort: `low`, `medium`, `high`, `xhigh`, or `max` |
| `--json` | Emit Antigravity's full JSON envelope (`--output-format json`) |
| `--auto-approve` | Pass `--dangerously-skip-permissions` to allow file edits & commands |
| `--timeout <dur>` | Max runtime before aborting (default `10m`) |
| `--cwd <dir>` | Working directory for the Antigravity run |
| `--check` | Check/install `agy` and verify Gemini API key availability |
