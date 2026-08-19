import { readdir, rm } from "node:fs/promises";
import path from "node:path";
import { fileURLToPath } from "node:url";

const rootDirectory = fileURLToPath(new URL("../..", import.meta.url));

const removableDirectories = new Set([
  ".cache",
  ".tanstack",
  ".turbo",
  ".vite",
  ".vite-plus",
  "coverage",
  "dist",
  "dist-ssr",
  "node_modules",
]);

const skippedDirectories = new Set([".git"]);

const removableFileSuffixes = new Set([".log", ".tsbuildinfo"]);

const shouldRemoveDirectory = (name: string) => removableDirectories.has(name);

const shouldSkipDirectory = (name: string) => skippedDirectories.has(name);

const shouldRemoveFile = (name: string) => {
  for (const suffix of removableFileSuffixes) {
    if (name.endsWith(suffix)) {
      return true;
    }
  }

  return false;
};

const removePath = async (targetPath: string) => {
  await rm(targetPath, { force: true, recursive: true });

  console.log(`Removed ${path.relative(rootDirectory, targetPath)}`);
};

const cleanDirectory = async (directory: string) => {
  const entries = await readdir(directory, { withFileTypes: true });

  await Promise.all(
    entries.map(async (entry) => {
      const entryPath = path.join(directory, entry.name);

      if (entry.isDirectory()) {
        if (shouldSkipDirectory(entry.name)) {
          return;
        }

        if (shouldRemoveDirectory(entry.name)) {
          await removePath(entryPath);

          return;
        }

        await cleanDirectory(entryPath);

        return;
      }

      if (entry.isFile() && shouldRemoveFile(entry.name)) {
        await removePath(entryPath);
      }
    }),
  );
};

await cleanDirectory(rootDirectory);
