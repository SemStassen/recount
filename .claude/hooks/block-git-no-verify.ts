import { readFileSync } from "node:fs";

interface HookInput {
  readonly tool_input?: {
    readonly command?: string;
  };
}

const hookBypassReason =
  "Blocked hook bypass: this command skips or disables Git hooks. Fix: remove the bypass (--no-verify, git commit -n, LEFTHOOK=0, LEFTHOOK_EXCLUDE, core.hooksPath, lefthook uninstall, or .git/hooks edits), read the hook output, and fix the failure.";

const bypassPatterns: ReadonlyArray<RegExp> = [
  /\bgit\b[^\n;&|]*\s--no-verify(?:\s|$)/u,
  /\bgit\b[^\n;&|]*\bcommit\b[^\n;&|]*\s-[a-zA-Z]*n[a-zA-Z]*(?:\s|$)/u,
  /\bLEFTHOOK=(?:0|false)\b/iu,
  /\bLEFTHOOK_EXCLUDE=\S/u,
  /\bcore\.hooksPath\b/iu,
  /\blefthook\s+uninstall\b/u,
  /(?:>|>>|\b(?:rm|mv|cp|chmod|tee|touch)\b)[^\n;&|]*\.git\/hooks\b/u,
];

function stripQuotedText(command: string): string {
  return command.replace(/'[^']*'|"[^"\\]*(?:\\.[^"\\]*)*"/gu, '""');
}

function skipsGitHooks(command: string): boolean {
  const unquoted = stripQuotedText(command);

  return bypassPatterns.some((pattern) => pattern.test(unquoted));
}

let command = "";

try {
  const raw = readFileSync(0, "utf8").trim();

  if (raw !== "") {
    const input = JSON.parse(raw) as HookInput;
    command = input.tool_input?.command ?? "";
  }
} catch {
  process.exit(0);
}

if (skipsGitHooks(command)) {
  process.stdout.write(
    `${JSON.stringify({
      hookSpecificOutput: {
        hookEventName: "PreToolUse",
        permissionDecision: "deny",
        permissionDecisionReason: hookBypassReason,
      },
    })}\n`
  );
}
