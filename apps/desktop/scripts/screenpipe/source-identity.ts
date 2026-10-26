import { createHash } from "node:crypto";
import { readdir, readFile } from "node:fs/promises";
import path from "node:path";

const generatedDirectories = new Set([
  ".git",
  "target",
  "node_modules",
  ".next",
  ".build",
  "coverage",
]);

/** Hashes source bytes, also of changed and new files, independently of Git history. */
export async function sourceIdentity(directory: string): Promise<string> {
  const hash = createHash("sha256");

  async function visit(relativeDirectory: string): Promise<void> {
    const entries = await readdir(path.join(directory, relativeDirectory), {
      withFileTypes: true,
    });

    entries.sort((left, right) => left.name.localeCompare(right.name, "en"));

    for (const entry of entries) {
      const { name } = entry;
      const relativePath = path.posix.join(relativeDirectory, name);

      if (entry.isDirectory()) {
        if (!generatedDirectories.has(name)) {
          // oxlint-disable-next-line eslint/no-await-in-loop -- Sequential traversal bounds memory and preserves hash order.
          await visit(relativePath);
        }
      } else if (entry.isFile()) {
        // oxlint-disable-next-line eslint/no-await-in-loop -- Read one file at a time to bound open descriptors and memory.
        const bytes = await readFile(path.join(directory, relativePath));
        hash.update(JSON.stringify([relativePath, bytes.length]));
        hash.update(bytes);
      } else {
        throw new Error(`Unsupported native source entry: ${relativePath}`);
      }
    }
  }

  await visit("");

  return hash.digest("hex");
}
