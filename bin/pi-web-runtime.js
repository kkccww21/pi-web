"use strict";

// FORK(bun): The Next.js server the launcher spawns. bun is the default
// runtime; node is the opt-in fallback (PI_WEB_RUNTIME=node). Fork-only
// file — upstream has no counterpart. See docs/agents/fork-merge.md.
//
// eslint-disable-next-line @typescript-eslint/no-require-imports
const fs = require("fs");
// eslint-disable-next-line @typescript-eslint/no-require-imports
const path = require("path");

// The Next.js server the launcher spawns. bun is the default runtime; node
// is the opt-in fallback (PI_WEB_RUNTIME=node).
const BUN = "bun";
const NODE = "node";
const RUNTIME_ENV = "PI_WEB_RUNTIME";

function isBunProcess() {
  return typeof Bun !== "undefined" && typeof Bun.version === "string";
}

function resolveOnPath(binary) {
  const pathEnv = process.env.PATH || "";
  const separator = process.platform === "win32" ? ";" : ":";
  const extensions = process.platform === "win32" ? [".cmd", ".exe", ""] : [""];
  for (const dir of pathEnv.split(separator)) {
    if (!dir) continue;
    for (const extension of extensions) {
      const candidate = path.join(dir, binary + extension);
      try {
        if (fs.existsSync(candidate)) return candidate;
      } catch {
        // Unreadable PATH entry: keep looking.
      }
    }
  }
  return null;
}

// Returns { runtime, command }; command is never null. When bun is requested
// but missing the process falls back to node and prints a warning; when node
// is requested but missing it throws.
function getServerRunner(env = process.env) {
  const requested = String(env[RUNTIME_ENV] || "").trim().toLowerCase() === NODE ? NODE : BUN;

  if (requested === BUN) {
    const command = isBunProcess() ? process.execPath : resolveOnPath(BUN);
    if (command) return { runtime: BUN, command };
    console.warn(
      `pi-web: bun not found, falling back to node. Install bun (https://bun.sh) or set ${RUNTIME_ENV}=node to silence this.`,
    );
  }

  const command = isBunProcess() ? resolveOnPath(NODE) : process.execPath;
  if (!command) {
    throw new Error(
      `pi-web: node not found on PATH. Set ${RUNTIME_ENV}=bun (bun is the default) or install node.`,
    );
  }
  return { runtime: NODE, command };
}

module.exports = { BUN, NODE, RUNTIME_ENV, getServerRunner };
