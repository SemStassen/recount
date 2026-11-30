import { readFileSync } from "node:fs";

interface HookInput {
  readonly tool_input?: {
    readonly command?: string;
  };
}

interface Token {
  readonly assignable: boolean;
  readonly isOperator: boolean;
  readonly text: string;
}

const hookBypassReason =
  "Blocked hook bypass: this command skips or disables the Git hooks. Fix: remove the bypass (--no-verify, git commit -n, LEFTHOOK=0, LEFTHOOK_EXCLUDE, core.hooksPath, lefthook uninstall, or writes under .git/hooks), read the hook output, and fix the failure.";

const segmentBreaks = new Set([";", "&", "|", "(", ")", "`", "\n"]);
const redirects = new Set([">", ">>", ">|"]);
const shells = new Set(["bash", "dash", "ksh", "sh", "zsh"]);
const wrappers = new Set(["command", "env", "exec", "nohup", "sudo", "time"]);

const hookReaders = new Set([
  "[",
  "bat",
  "cat",
  "diff",
  "file",
  "grep",
  "head",
  "less",
  "ls",
  "more",
  "rg",
  "stat",
  "tail",
  "test",
  "tree",
  "wc",
]);

const gitGlobalsWithValue = new Set([
  "--exec-path",
  "--git-dir",
  "--namespace",
  "--super-prefix",
  "--work-tree",
  "-C",
]);

const commitShortWithValue = new Set(["C", "F", "c", "m", "t"]);

const commitLongWithValue = new Set([
  "--author",
  "--cleanup",
  "--date",
  "--file",
  "--fixup",
  "--message",
  "--pathspec-from-file",
  "--reedit-message",
  "--reuse-message",
  "--squash",
  "--template",
  "--trailer",
]);

const configReads = new Set([
  "--get",
  "--get-all",
  "--get-regexp",
  "--list",
  "--show-origin",
  "--unset",
  "--unset-all",
  "-l",
  "get",
  "list",
  "unset",
]);

const noVerify = "--no-verify";
const noVerifyShortestPrefix = "--no-veri".length;
const assignmentPattern = /^[A-Za-z_][A-Za-z0-9_]*=/u;

function segmentsOf(command: string): Array<Array<Token>> {
  const segments: Array<Array<Token>> = [[]];
  let text = "";
  let hasStarted = false;
  let isAssignable = true;
  let quote: "'" | '"' | null = null;

  const current = () => segments.at(-1) ?? [];

  const finish = () => {
    if (hasStarted) {
      current().push({ assignable: isAssignable, isOperator: false, text });
    }

    text = "";
    hasStarted = false;
    isAssignable = true;
  };

  for (let index = 0; index < command.length; index += 1) {
    const char = command.charAt(index);

    if (quote !== null) {
      if (char === quote) {
        quote = null;
      } else if (char === "\\" && quote === '"' && index + 1 < command.length) {
        index += 1;
        text += command.charAt(index);
      } else {
        text += char;
      }
    } else if (char === "'" || char === '"') {
      if (!hasStarted) {
        isAssignable = false;
      }

      quote = char;
      hasStarted = true;
    } else if (char === "\\" && index + 1 < command.length) {
      index += 1;
      text += command.charAt(index);
      hasStarted = true;
    } else if (/\s/u.test(char) && char !== "\n") {
      finish();
    } else if (segmentBreaks.has(char)) {
      finish();
      segments.push([]);
    } else if (char === ">") {
      finish();
      const next = command.charAt(index + 1);
      const operator = next === ">" || next === "|" ? `>${next}` : ">";
      index += operator.length - 1;
      current().push({ assignable: false, isOperator: true, text: operator });
    } else {
      text += char;
      hasStarted = true;
    }
  }

  finish();

  return segments.filter((segment) => segment.length > 0);
}

function basename(word: string): string {
  return word.slice(word.lastIndexOf("/") + 1);
}

function disablesHooks(token: Token): boolean {
  if (!token.assignable || !assignmentPattern.test(token.text)) {
    return false;
  }

  const [name = "", ...rest] = token.text.split("=");
  const value = rest.join("=").trim().toLowerCase();

  return (
    (name === "LEFTHOOK" && (value === "0" || value === "false")) ||
    (name === "HUSKY" && value === "0") ||
    (name === "LEFTHOOK_EXCLUDE" && value !== "")
  );
}

function withoutPrefixes(words: ReadonlyArray<Token>): Array<Token> {
  const index = words.findIndex(
    (token) =>
      !(token.assignable && assignmentPattern.test(token.text)) &&
      !wrappers.has(basename(token.text)),
  );

  return index === -1 ? [] : words.slice(index);
}

function isNoVerify(arg: string): boolean {
  return arg.length >= noVerifyShortestPrefix && noVerify.startsWith(arg);
}

function setsHooksPath(setting: string): boolean {
  return setting.split("=")[0]?.trim().toLowerCase() === "core.hookspath";
}

function commitSkipsHooks(args: ReadonlyArray<string>): boolean {
  for (let index = 0; index < args.length; index += 1) {
    const arg = args[index] ?? "";

    if (arg === "--") {
      return false;
    }

    if (isNoVerify(arg)) {
      return true;
    }

    if (commitLongWithValue.has(arg)) {
      index += 1;
    } else if (/^-[^-]/u.test(arg)) {
      for (let flag = 1; flag < arg.length; flag += 1) {
        const char = arg.charAt(flag);

        if (char === "n") {
          return true;
        }

        if (commitShortWithValue.has(char)) {
          if (flag === arg.length - 1) {
            index += 1;
          }

          break;
        }
      }
    }
  }

  return false;
}

function configSetsHooksPath(args: ReadonlyArray<string>): boolean {
  const key = args.findIndex(setsHooksPath);

  if (key === -1 || args.some((arg) => configReads.has(arg))) {
    return false;
  }

  return (args[key] ?? "").includes("=") || key < args.length - 1;
}

function gitSkipsHooks(args: ReadonlyArray<string>): boolean {
  let index = 0;

  while (index < args.length && (args[index] ?? "").startsWith("-")) {
    const option = args[index] ?? "";

    if (option === "-c") {
      if (setsHooksPath(args[index + 1] ?? "")) {
        return true;
      }

      index += 2;
    } else if (option.startsWith("-c") && option.length > 2) {
      if (setsHooksPath(option.slice(2))) {
        return true;
      }

      index += 1;
    } else if (option.startsWith("--config-env=")) {
      if (setsHooksPath(option.slice("--config-env=".length))) {
        return true;
      }

      index += 1;
    } else {
      index += gitGlobalsWithValue.has(option) ? 2 : 1;
    }
  }

  const [subcommand = "", ...rest] = args.slice(index);

  if (subcommand === "commit") {
    return commitSkipsHooks(rest);
  }

  if (rest.some(isNoVerify)) {
    return true;
  }

  return subcommand === "config" && configSetsHooksPath(rest);
}

function touchesHooksDirectory(segment: ReadonlyArray<Token>): boolean {
  const words = withoutPrefixes(segment.filter((token) => !token.isOperator));
  const program = basename(words[0]?.text ?? "");

  return segment.some((token, index) => {
    if (!token.text.includes(".git/hooks") || token.isOperator) {
      return false;
    }

    const previous = segment[index - 1];

    return (
      (previous !== undefined &&
        previous.isOperator &&
        redirects.has(previous.text)) ||
      !hookReaders.has(program)
    );
  });
}

export function skipsGitHooks(command: string): boolean {
  return segmentsOf(command).some((segment) => {
    if (segment.some(disablesHooks) || touchesHooksDirectory(segment)) {
      return true;
    }

    const words = withoutPrefixes(segment.filter((token) => !token.isOperator));
    const [program, ...args] = words.map((token) => token.text);
    const name = basename(program ?? "");

    if (name === "git") {
      return gitSkipsHooks(args);
    }

    if (name === "export") {
      return words.slice(1).some(disablesHooks);
    }

    if (args.includes("lefthook") || name === "lefthook") {
      const lefthookIndex = name === "lefthook" ? -1 : args.indexOf("lefthook");

      return args.slice(lefthookIndex + 1).includes("uninstall");
    }

    if (shells.has(name)) {
      const script = args.findIndex((arg) => /^-[a-z]*c[a-z]*$/u.test(arg));

      return script !== -1 && skipsGitHooks(args[script + 1] ?? "");
    }

    return false;
  });
}

if (import.meta.main) {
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
      })}\n`,
    );
  }
}
