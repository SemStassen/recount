// screenpipe — AI that knows everything you've seen, said, or heard
// https://screenpi.pe

import * as fs from "node:fs";
import * as path from "node:path";
import * as os from "node:os";
import { execFileSync } from "node:child_process";

/** Discover credentials locally; never invoke a package manager or download a CLI. */
export function discoverApiKey(): string {
  const envKey = process.env.SCREENPIPE_LOCAL_API_KEY || process.env.SCREENPIPE_API_KEY;
  if (envKey) return envKey;
  const home = os.homedir();
  const executable = process.env.SCREENPIPE_EXECUTABLE;
  if (executable) {
    if (!path.isAbsolute(executable)) {
      throw new Error("SCREENPIPE_EXECUTABLE must be an absolute path to the reviewed local collector.");
    }
    // A configured executable failure is actionable; do not silently switch
    // installations or fetch a replacement from a registry.
    const token = execFileSync(executable, ["auth", "token"], {
      timeout: 5000, encoding: "utf-8", stdio: ["pipe", "pipe", "pipe"],
    }).trim();
    if (token) return token;
    throw new Error("The configured collector returned an empty API token.");
  }

  // Plaintext sqlite3 fallback read of the secret store (last-resort). Plaintext
  //    entries only — encrypted ones live behind the keychain, which the
  //    configured CLI already covers. Used when the user has screenpipe
  //    data on disk but no working CLI install.
  const sqliteCandidates: string[] =
    process.platform === "win32"
      ? ["sqlite3.exe", "C:\\Windows\\System32\\sqlite3.exe"]
      : process.platform === "darwin"
      ? ["sqlite3", "/usr/bin/sqlite3", "/opt/homebrew/bin/sqlite3", "/usr/local/bin/sqlite3"]
      : ["sqlite3", "/usr/bin/sqlite3", "/usr/local/bin/sqlite3"];
  try {
    const dbPath = path.join(process.env.SCREENPIPE_DATA_DIR || path.join(home, ".screenpipe"), "db.sqlite");
    if (fs.existsSync(dbPath)) {
      let row: string | null = null;
      for (const candidate of sqliteCandidates) {
        try {
          row = execFileSync(
            candidate,
            [dbPath, "SELECT hex(nonce), value FROM secrets WHERE key = 'api_auth_key';"],
            { timeout: 5000, encoding: "utf-8", stdio: ["pipe", "pipe", "pipe"] },
          ).trim();
          break;
        } catch {
          // try next candidate
        }
      }
      if (row) {
        const sepIdx = row.indexOf("|");
        const nonceHex = sepIdx >= 0 ? row.substring(0, sepIdx) : "";
        const value = sepIdx >= 0 ? row.substring(sepIdx + 1) : row;
        const isPlaintext = !nonceHex || /^0+$/.test(nonceHex);
        if (isPlaintext && value) {
          const decoded = Buffer.from(value, "base64").toString("utf-8");
          if (decoded && decoded.startsWith("sp-")) return decoded;
          if (value.startsWith("sp-")) return value;
        }
        // Encrypted — only the configured local CLI can decrypt this; we
        // already tried them.
      }
    }
  } catch {}

  // Local discovery missed. Log loudly to stderr so the host's MCP
  // panel surfaces this instead of the user seeing cryptic 403s from
  // the screenpipe server on every tool call.
  process.stderr.write(
    [
      "[screenpipe-mcp] could not discover SCREENPIPE_LOCAL_API_KEY from any source.",
      "  - env vars (SCREENPIPE_LOCAL_API_KEY / SCREENPIPE_API_KEY) not set",
      "  - SCREENPIPE_EXECUTABLE was not configured with a reviewed local collector",
      "  - direct sqlite3 read of ~/.screenpipe/db.sqlite failed",
      "Fix: set SCREENPIPE_LOCAL_API_KEY in your MCP launcher's env block,",
      "or set SCREENPIPE_EXECUTABLE to the reviewed local collector binary.",
      "",
    ].join("\n"),
  );
  return "";
}
