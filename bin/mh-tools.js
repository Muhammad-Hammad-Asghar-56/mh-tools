#!/usr/bin/env node
import { spawnSync } from "node:child_process";
import readline from "node:readline/promises";
import { stdin, stdout } from "node:process";

const repo = "Muhammad-Hammad-Asghar-56/mh-tools";
const marketplace = "mh-tools-marketplace";
const plugin = "repo-desk";
const args = process.argv.slice(2);
const command = args[0] || "help";
const selected = args.filter(arg => arg.startsWith("--")).map(arg => arg.slice(2));
const has = name => selected.includes(name);

function available(name) {
  const result = spawnSync(process.platform === "win32" ? "where.exe" : "which", [name], { stdio: "ignore" });
  return result.status === 0;
}

function run(bin, argv) {
  const result = spawnSync(bin, argv, { stdio: "inherit", shell: process.platform === "win32" });
  return result.status === 0;
}

function help() {
  console.log(`MH Tools installer\n\nUsage:\n  npx mh-tools install [--claude] [--codex]\n  npx mh-tools help\n\nWith no provider flags, the installer detects Claude Code and Codex CLIs.\nClaude Code installs Repo Desk. Codex adds the marketplace; finish plugin installation in the Codex Plugins Directory.`);
}

if (command !== "install") { help(); process.exit(command === "help" ? 0 : 1); }

let providers = [];
if (has("claude") || has("codex")) providers = ["claude", "codex"].filter(name => has(name));
else providers = ["claude", "codex"].filter(name => available(name));

if (!providers.length) {
  console.error("No Claude Code or Codex CLI was detected. Install either CLI, or rerun with --claude or --codex.");
  process.exit(1);
}

if (!has("yes") && process.stdin.isTTY) {
  const rl = readline.createInterface({ input: stdin, output: stdout });
  console.log(`Detected: ${providers.join(", ")}`);
  const answer = await rl.question("Set up MH Tools for these providers? [Y/n] ");
  rl.close();
  if (/^(n|no)$/i.test(answer.trim())) process.exit(0);
}

let failed = false;
for (const provider of providers) {
  if (!available(provider)) {
    console.error(`${provider} CLI is not available; skipping it.`); failed = true; continue;
  }
  if (provider === "claude") {
    console.log("\nAdding the MH Tools marketplace and installing Repo Desk in Claude Code…");
    const added = run("claude", ["plugin", "marketplace", "add", repo]);
    const installed = added && run("claude", ["plugin", "install", `${plugin}@${marketplace}`, "--scope", "user"]);
    if (!installed) { console.error("Claude Code setup did not complete."); failed = true; }
  } else {
    console.log("\nAdding the MH Tools marketplace to Codex…");
    if (!run("codex", ["plugin", "marketplace", "add", repo])) { console.error("Codex marketplace registration failed."); failed = true; }
    else console.log("Marketplace added. Open Codex Plugins Directory, select MH Tools Marketplace, and install Repo Desk.");
  }
}
process.exit(failed ? 1 : 0);
