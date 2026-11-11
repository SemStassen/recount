import { readFileSync } from "node:fs";

interface HookInput {
  readonly tool_input: {
    readonly file_path?: string;
    readonly old_string?: string;
    readonly new_string?: string;
    readonly content?: string;
    readonly edits?: ReadonlyArray<{ readonly old_string: string; readonly new_string: string }>;
  };
}

const input = JSON.parse(readFileSync(0, "utf8")) as HookInput;
const { file_path: filePath = "", content, edits } = input.tool_input;

if (/\.(?:[cm]?[jt]sx?)$/u.test(filePath)) {
  const changes = edits ?? [
    { old_string: input.tool_input.old_string ?? "", new_string: input.tool_input.new_string ?? content ?? "" },
  ];
  const added = changes.flatMap((change) => {
    const before = new Set(commentLines(change.old_string));
    return commentLines(change.new_string).filter((line) => !before.has(line));
  });

  if (added.length > 0) {
    process.stdout.write(
      JSON.stringify({
        hookSpecificOutput: {
          hookEventName: "PostToolUse",
          additionalContext: [
            `You wrote comments in ${filePath}:`,
            ...added.map((line) => `  ${line}`),
            "Keep each one only if it states a decision that the surrounding code cannot show. See the Comments section in AGENTS.md.",
            "First try to say it with a name, a type, a test or a lint rule. Otherwise delete it.",
          ].join("\n"),
        },
      }),
    );
  }
}

function commentLines(source: string): Array<string> {
  return source
    .split("\n")
    .map((line) => line.trim())
    .map((line) => (/^(?:\/\/|\/\*|\*)/u.test(line) ? line : (/\s(\/\/\s.*)$/u.exec(line)?.[1] ?? "")))
    .filter((line) => line !== "" && !/(?:oxlint|eslint)-disable|@ts-|^\*\/$/u.test(line));
}
