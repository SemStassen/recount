import * as BunRuntime from "@effect/platform-bun/BunRuntime";
import * as BunServices from "@effect/platform-bun/BunServices";
import type { PlatformError } from "effect";
import { Console, Effect, FileSystem, Path } from "effect";

const skippedDirectories = new Set([
  ".git",
  ".agent_sources",
  ".agents",
  ".codex",
  ".cache",
  ".tanstack",
  ".vite",
  ".vite-plus",
  "node_modules",
  "dist",
  "coverage",
  "anti-slop-effect",
  "ratstack",
]);

const entryFiles = new Set(["README.md", "AGENTS.md", "CONTEXT.md"]);

const sourceSuffixPattern = /\.(?:[cm]?[jt]sx?)$/u;

const lintOverridePattern =
  /^\s*(?:\/\/|\/\*)\s*(?:oxlint|eslint)-disable(?:-next-line|-line)?\b/gmu;

const effectOverridePattern =
  /^\s*(?:\/\/|\/\*)\s*@effect-diagnostics(?:-next-line)?\b/gmu;

interface OverrideCounts {
  readonly lint: number;
  readonly effect: number;
}

function sumOverrides(items: ReadonlyArray<OverrideCounts>): OverrideCounts {
  let lint = 0;
  let effect = 0;

  for (const item of items) {
    lint += item.lint;
    effect += item.effect;
  }

  return { lint, effect };
}

/** Ignore fenced examples; they are not document navigation. */
function withoutFencedCode(markdown: string) {
  const lines: Array<string> = [];
  let fence = "";

  for (const line of markdown.split("\n")) {
    const marker = /^\s*(?<marker>`{3,}|~{3,})/u.exec(line)?.groups?.marker;

    if (marker !== undefined) {
      if (fence === "") {
        fence = marker;
      } else if (marker.startsWith(fence)) {
        fence = "";
      }
    } else if (fence === "") {
      lines.push(line);
    }
  }

  return lines.join("\n");
}

const checkDocs = Effect.gen(function* () {
  const fileSystem = yield* FileSystem.FileSystem;
  const path = yield* Path.Path;

  const root = yield* path.fromFileUrl(new URL("../..", import.meta.url));

  const screenpipeRoot = path.join(
    root,
    "apps",
    "desktop",
    "native",
    "screenpipe"
  );

  const directiveRuleFiles = new Set([
    path.join(
      root,
      "tools",
      "oxlint",
      "recount",
      "rules",
      "directive-reason.ts"
    ),
    path.join(
      root,
      "tools",
      "oxlint",
      "recount",
      "tests",
      "directive-reason.test.ts"
    ),
  ]);

  const collectMarkdown = Effect.fn("collectMarkdown")(function* (
    directory: string,
    shouldIncludeAllMarkdown: boolean
  ): Effect.fn.Return<Array<string>, PlatformError.PlatformError> {
    const names = yield* fileSystem.readDirectory(directory);

    const groups = yield* Effect.forEach(
      names,
      Effect.fn("collectEntry")(function* (name) {
        const entryPath = path.join(directory, name);
        const { type } = yield* fileSystem.stat(entryPath);

        if (
          type === "Directory" &&
          !skippedDirectories.has(name) &&
          entryPath !== screenpipeRoot
        ) {
          return yield* collectMarkdown(entryPath, shouldIncludeAllMarkdown);
        }

        if (
          type === "File" &&
          (shouldIncludeAllMarkdown
            ? name.endsWith(".md")
            : entryFiles.has(name))
        ) {
          return [entryPath];
        }

        return [];
      }),
      { concurrency: "unbounded" }
    );

    return groups.flat();
  });

  const collectOverrides = Effect.fn("collectOverrides")(function* (
    directory: string
  ): Effect.fn.Return<OverrideCounts, PlatformError.PlatformError> {
    const names = yield* fileSystem.readDirectory(directory);

    const counts = yield* Effect.forEach(
      names,
      Effect.fn("collectOverrideEntry")(function* (name) {
        const entryPath = path.join(directory, name);
        const { type } = yield* fileSystem.stat(entryPath);

        if (
          type === "Directory" &&
          !skippedDirectories.has(name) &&
          entryPath !== screenpipeRoot
        ) {
          return yield* collectOverrides(entryPath);
        }

        if (
          type === "File" &&
          sourceSuffixPattern.test(name) &&
          !name.endsWith(".gen.ts") &&
          !directiveRuleFiles.has(entryPath)
        ) {
          const contents = yield* fileSystem.readFileString(entryPath);

          return {
            lint: [...contents.matchAll(lintOverridePattern)].length,
            effect: [...contents.matchAll(effectOverridePattern)].length,
          };
        }

        return { lint: 0, effect: 0 };
      }),
      { concurrency: "unbounded" }
    );

    return sumOverrides(counts);
  });

  const checkLink = Effect.fn("checkLink")(function* (
    file: string,
    target: string | undefined
  ) {
    if (
      target === undefined ||
      /^(?:[a-z][a-z\d+.-]*:|#|\/\/)/iu.test(target)
    ) {
      return null;
    }

    const destination = decodeURIComponent(target.split(/[?#]/u)[0] ?? "");

    if (destination === "") {
      return null;
    }

    if (path.isAbsolute(destination)) {
      return `${path.relative(root, file)}: use a relative link: ${target}`;
    }

    if (
      !(yield* fileSystem.exists(path.resolve(path.dirname(file), destination)))
    ) {
      return `${path.relative(root, file)}: missing local target: ${target}`;
    }

    return null;
  });

  const checkDocument = Effect.fn("checkDocument")(function* (file: string) {
    const contents = yield* fileSystem.readFileString(file);
    const markdown = withoutFencedCode(contents);

    const links = [
      ...markdown.matchAll(
        /\[[^\]\n]*\]\((?:<(?<angle>[^>]+)>|(?<plain>[^\s)]+))(?:\s+"[^"]*")?\)/gu
      ),
      ...markdown.matchAll(
        /^\s*\[[^\]\n]+\]:\s*(?:<(?<angle>[^>]+)>|(?<plain>[^\s]+))/gmu
      ),
    ];

    const results = yield* Effect.forEach(
      links,
      (link) => checkLink(file, link.groups?.angle ?? link.groups?.plain),
      { concurrency: "unbounded" }
    );

    return results.filter((result) => result !== null);
  });

  const rootNames = yield* fileSystem.readDirectory(root);

  const groups = yield* Effect.forEach(
    ["docs", "apps", "packages", "tools"],
    (directory) =>
      collectMarkdown(path.join(root, directory), directory === "docs"),
    { concurrency: "unbounded" }
  );

  const overrideCounts = yield* Effect.forEach(
    ["apps", "packages", "stacks", "tools"],
    (directory) => collectOverrides(path.join(root, directory)),
    { concurrency: "unbounded" }
  );

  const totalOverrides = sumOverrides(overrideCounts);

  const files = [
    ...rootNames
      .filter((name) => entryFiles.has(name))
      .map((name) => path.join(root, name)),
    ...groups.flat(),
  ];

  const documentResults = yield* Effect.forEach(files, checkDocument, {
    concurrency: "unbounded",
  });

  const adrDirectory = path.join(root, "docs", "adr");

  const adrIndex = yield* fileSystem.readFileString(
    path.join(adrDirectory, "README.md")
  );

  const unlistedAdrs = (yield* fileSystem.readDirectory(adrDirectory))
    .filter((name) => /^\d{4}-.+\.md$/u.test(name))
    .filter((name) => !adrIndex.includes(`(${name})`))
    .map((name) => `docs/adr/README.md: list ${name}`);

  const failures = [...documentResults.flat(), ...unlistedAdrs];

  if (failures.length > 0) {
    yield* Console.error(failures.join("\n"));
    process.exitCode = 1;
  } else {
    yield* Console.log(
      `Checked local Markdown links in ${files.length} documents. Active overrides: ${totalOverrides.lint} lint, ${totalOverrides.effect} Effect diagnostics.`
    );
  }
});

BunRuntime.runMain(checkDocs.pipe(Effect.provide(BunServices.layer)));
