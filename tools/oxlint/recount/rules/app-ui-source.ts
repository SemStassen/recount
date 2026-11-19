import { owner } from "./import-ownership.ts";

/** The app-ui path under src/, or undefined for any other file. */
export function appUiSourceFile(filename: string): string | undefined {
  const source = owner(filename);

  if (source?.name !== "app-ui" || !source.file.startsWith("src/")) {
    return undefined;
  }

  return source.file;
}
