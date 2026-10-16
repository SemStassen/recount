import { access, readFile, readdir } from "node:fs/promises";
import path from "node:path";
import { fileURLToPath } from "node:url";

const root = fileURLToPath(new URL("../..", import.meta.url));

const skippedDirectories = new Set([
  ".git",
  ".agents",
  ".codex",
  ".cache",
  ".tanstack",
  ".vite",
  ".vite-plus",
  "node_modules",
  "dist",
  "coverage",
  "anti-slop",
]);

const entryFiles = new Set(["README.md", "AGENTS.md", "CONTEXT.md"]);

async function collectMarkdown(
  directory: string,
  shouldIncludeAllMarkdown: boolean
): Promise<Array<string>> {
  const entries = await readdir(directory, { withFileTypes: true });

  const groups = await Promise.all(
    entries.map(async (entry) => {
      const entryPath = path.join(directory, entry.name);

      if (
        entry.isDirectory() &&
        !skippedDirectories.has(entry.name) &&
        entryPath !== path.join(root, "apps", "desktop", "native", "screenpipe")
      ) {
        return await collectMarkdown(entryPath, shouldIncludeAllMarkdown);
      }

      if (
        entry.isFile() &&
        (shouldIncludeAllMarkdown
          ? entry.name.endsWith(".md")
          : entryFiles.has(entry.name))
      ) {
        return [entryPath];
      }

      return [];
    })
  );

  return groups.flat();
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

async function checkLink(file: string, target: string | undefined) {
  if (target === undefined || /^(?:[a-z][a-z\d+.-]*:|#|\/\/)/iu.test(target)) {
    return null;
  }

  const destination = decodeURIComponent(target.split(/[?#]/u)[0] ?? "");

  if (destination === "") {
    return null;
  }

  if (path.isAbsolute(destination)) {
    return `${path.relative(root, file)}: use a relative link: ${target}`;
  }

  try {
    await access(path.resolve(path.dirname(file), destination));
  } catch {
    return `${path.relative(root, file)}: missing local target: ${target}`;
  }

  return null;
}

async function checkDocument(file: string) {
  const markdown = withoutFencedCode(await readFile(file, "utf-8"));

  const links = [
    ...markdown.matchAll(
      /\[[^\]\n]*\]\((?:<(?<angle>[^>]+)>|(?<plain>[^\s)]+))(?:\s+"[^"]*")?\)/gu
    ),
    ...markdown.matchAll(
      /^\s*\[[^\]\n]+\]:\s*(?:<(?<angle>[^>]+)>|(?<plain>[^\s]+))/gmu
    ),
  ];

  const results = await Promise.all(
    links.map(
      async (link) =>
        await checkLink(file, link.groups?.angle ?? link.groups?.plain)
    )
  );

  return results.filter((result) => result !== null);
}

const rootEntries = await readdir(root);

const rootFiles = rootEntries.filter((file) => entryFiles.has(file));

const groups = await Promise.all([
  collectMarkdown(path.join(root, "docs"), true),
  collectMarkdown(path.join(root, "apps"), false),
  collectMarkdown(path.join(root, "packages"), false),
  collectMarkdown(path.join(root, "tools"), false),
]);

const files = [
  ...rootFiles.map((file) => path.join(root, file)),
  ...groups.flat(),
];

const documentResults = await Promise.all(files.map(checkDocument));

const failures = documentResults.flat();

if (failures.length > 0) {
  console.error(failures.join("\n"));
  process.exitCode = 1;
} else {
  console.log(`Checked local Markdown links in ${files.length} documents.`);
}
