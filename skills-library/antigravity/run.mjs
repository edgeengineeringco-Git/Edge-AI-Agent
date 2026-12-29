#!/usr/bin/env node

import { execFileSync, spawnSync } from "node:child_process";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";

function parseArgs(argv) {
  const opts = {
    prompt: "",
    model: "",
    effort: "",
    json: false,
    autoApprove: false,
    timeout: "10m",
    cwd: process.cwd(),
    check: false,
  };
  const positional = [];

  for (let i = 0; i < argv.length; i++) {
    const arg = argv[i];
    if (arg === "--model" && argv[i + 1]) {
      opts.model = argv[++i];
    } else if (arg === "--effort" && argv[i + 1]) {
      opts.effort = argv[++i];
    } else if (arg === "--timeout" && argv[i + 1]) {
      opts.timeout = argv[++i];
    } else if (arg === "--cwd" && argv[i + 1]) {
      opts.cwd = argv[++i];
    } else if ((arg === "--prompt" || arg === "-p") && argv[i + 1]) {
      opts.prompt = argv[++i];
    } else if (arg === "--json") {
      opts.json = true;
    } else if (arg === "--auto-approve" || arg === "--dangerously-skip-permissions") {
      opts.autoApprove = true;
    } else if (arg === "--check") {
      opts.check = true;
    } else if (arg === "--help" || arg === "-h") {
      printUsage();
      process.exit(0);
    } else {
      positional.push(arg);
    }
  }

  if (!opts.prompt && positional.length > 0) {
    opts.prompt = positional.join(" ");
  }

  if (opts.prompt === "-") {
    opts.prompt = fs.readFileSync(0, "utf8").trim();
  }

  return opts;
}

function printUsage() {
  console.error(`Usage: skills/antigravity/run.mjs [options] "<prompt>"

Options:
  -p, --prompt <text>   Prompt text (or "-" to read from stdin)
  --model <slug>        Model slug (e.g. gemini-4-neon, gemini-4-hydrogen)
  --effort <level>      Reasoning effort: low | medium | high | xhigh | max
  --json                Output structured JSON (--output-format json)
  --auto-approve        Auto-approve file edits and shell commands
  --timeout <duration>  Execution timeout (default: 10m)
  --cwd <dir>           Working directory (default: current directory)
  --check               Verify agy installation and Gemini API key`);
}

function findAgyBinary() {
  const home = os.homedir();
  const candidates = [
    process.env.AGY_BIN,
    path.join(home, ".local", "bin", "agy"),
    "/usr/local/bin/agy",
    path.join(home, ".antigravity", "bin", "agy"),
  ].filter(Boolean);

  for (const candidate of candidates) {
    if (fs.existsSync(candidate)) return candidate;
  }

  const which = spawnSync("which", ["agy"], { encoding: "utf8" });
  if (which.status === 0 && which.stdout.trim()) {
    return which.stdout.trim();
  }
  return null;
}

function ensureAgyInstalled() {
  let bin = findAgyBinary();
  if (bin) return bin;

  console.error("[antigravity] agy CLI not found — installing from https://antigravity.google/cli/install.sh ...");
  const install = spawnSync(
    "bash",
    ["-c", "curl -fsSL https://antigravity.google/cli/install.sh | bash"],
    {
      stdio: ["ignore", "pipe", "pipe"],
      encoding: "utf8",
      env: { ...process.env, HOME: os.homedir() },
    }
  );

  if (install.status !== 0) {
    throw new Error(
      `Failed to install agy CLI (exit ${install.status}):\n${install.stderr || install.stdout}`
    );
  }

  bin = findAgyBinary();
  if (!bin) {
    throw new Error(
      "agy installer finished, but the agy binary could not be located in PATH or ~/.local/bin/agy."
    );
  }
  return bin;
}

async function fetchPopebotSecret(keyName) {
  const token = process.env.AGENT_JOB_TOKEN;
  const appUrl = (process.env.APP_URL || "").replace(/\/+$/, "");
  if (!token || !appUrl) return null;

  try {
    const res = await fetch(
      `${appUrl}/api/get-agent-job-secret?key=${encodeURIComponent(keyName)}`,
      { headers: { "x-api-key": token } }
    );
    if (!res.ok) return null;
    const data = await res.json();
    return data?.value || null;
  } catch {
    return null;
  }
}

async function resolveGeminiApiKey() {
  if (process.env.GEMINI_API_KEY) {
    return { key: process.env.GEMINI_API_KEY, source: "env:GEMINI_API_KEY" };
  }
  if (process.env.GOOGLE_API_KEY) {
    return { key: process.env.GOOGLE_API_KEY, source: "env:GOOGLE_API_KEY" };
  }

  for (const secretName of ["GEMINI_API_KEY", "GOOGLE_API_KEY"]) {
    const val = await fetchPopebotSecret(secretName);
    if (val) {
      return { key: val, source: `popebot-secret:${secretName}` };
    }
  }

  return null;
}

function ensureGeminiProviderSettings() {
  const settingsDir = path.join(os.homedir(), ".gemini", "antigravity-cli");
  const settingsPath = path.join(settingsDir, "settings.json");
  fs.mkdirSync(settingsDir, { recursive: true });

  let current = {};
  if (fs.existsSync(settingsPath)) {
    try {
      current = JSON.parse(fs.readFileSync(settingsPath, "utf8"));
    } catch {
      current = {};
    }
  }

  if (current.modelProvider !== "gemini") {
    current.modelProvider = "gemini";
    fs.writeFileSync(settingsPath, JSON.stringify(current, null, 2) + "\n", {
      mode: 0o600,
    });
  }
}

async function main() {
  const opts = parseArgs(process.argv.slice(2));

  if (!opts.check && !opts.prompt) {
    printUsage();
    process.exit(1);
  }

  const agyBin = ensureAgyInstalled();
  const resolved = await resolveGeminiApiKey();

  if (opts.check) {
    let version = "unknown";
    try {
      version = execFileSync(agyBin, ["--version"], { encoding: "utf8" }).trim();
    } catch {
      // ignore
    }
    console.log(
      JSON.stringify(
        {
          agy_binary: agyBin,
          agy_version: version,
          gemini_api_key_found: Boolean(resolved),
          gemini_api_key_source: resolved ? resolved.source : null,
        },
        null,
        2
      )
    );
    if (!resolved) {
      console.error(
        "Missing GEMINI_API_KEY. Add GEMINI_API_KEY in Popebot Admin -> Event Handler -> Agent Secrets (/admin/event-handler/agent-secrets)."
      );
      process.exit(2);
    }
    process.exit(0);
  }

  if (!resolved) {
    console.error(
      "[antigravity] Error: No Gemini API key found in GEMINI_API_KEY, GOOGLE_API_KEY, or Popebot Agent Secrets.\n" +
        "Add GEMINI_API_KEY at /admin/event-handler/agent-secrets in the Popebot Admin UI."
    );
    process.exit(1);
  }

  ensureGeminiProviderSettings();

  const args = ["-p", opts.prompt, "--print-timeout", opts.timeout];
  if (opts.json) {
    args.push("--output-format", "json");
  }
  if (opts.model) {
    args.push("--model", opts.model);
  }
  if (opts.effort) {
    args.push("--effort", opts.effort);
  }
  if (opts.autoApprove) {
    args.push("--dangerously-skip-permissions");
  }

  const child = spawnSync(agyBin, args, {
    cwd: opts.cwd,
    stdio: "inherit",
    env: {
      ...process.env,
      GEMINI_API_KEY: resolved.key,
      PATH: `${path.dirname(agyBin)}:${process.env.PATH || ""}`,
    },
  });

  process.exit(child.status ?? 1);
}

main().catch((err) => {
  console.error(`[antigravity] ${err instanceof Error ? err.message : String(err)}`);
  process.exit(1);
});
