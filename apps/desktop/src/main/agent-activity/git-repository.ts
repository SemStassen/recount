import { Effect, FileSystem, Path } from "effect";

import { opaqueIdentifier } from "./parsed-event.ts";

export interface ResolvedGitRepository {
  readonly repoKey: string;
  readonly name: string;
}

const gitDirPattern = /^gitdir:\s*(?<gitDir>.+)$/mu;
const worktreeHashSuffixPattern = /-[0-9a-f]{12,32}$/iu;

function normalizePath(path: Path.Path, raw: string): string {
  const resolved = path.resolve(raw);

  return resolved.length > 1 && resolved.endsWith(path.sep)
    ? resolved.slice(0, -1)
    : resolved;
}

function cwdCacheKey(normalizedPath: string): string {
  return opaqueIdentifier("cwd-cache", normalizedPath);
}

function repoNameFromRoot(path: Path.Path, normalizedRoot: string): string {
  const baseName = path.basename(normalizedRoot);

  if (baseName.length === 0) {
    return "Workspace";
  }

  if (baseName.endsWith(".git") && baseName.length > 4) {
    return baseName.slice(0, -4);
  }

  return baseName;
}

function fallbackRepositoryName(
  path: Path.Path,
  normalizedCwd: string
): string {
  const segments = normalizedCwd
    .split(path.sep)
    .filter((part) => part.length > 0);

  const worktreesIndex = segments.lastIndexOf("worktrees");

  if (worktreesIndex !== -1) {
    const parentSegment = segments[worktreesIndex - 1];

    if (parentSegment === ".claude" && worktreesIndex >= 2) {
      return segments[worktreesIndex - 2] ?? "Workspace";
    }

    if (parentSegment === ".codex" && worktreesIndex + 2 < segments.length) {
      return segments[worktreesIndex + 2] ?? "Workspace";
    }

    if (parentSegment === ".t3" && worktreesIndex + 2 < segments.length) {
      return segments[worktreesIndex + 1] ?? "Workspace";
    }

    return "Workspace";
  }

  const base = path.basename(normalizedCwd);
  const cleaned = base.replace(worktreeHashSuffixPattern, "");

  if (cleaned.length > 0) {
    return cleaned;
  }

  return base.length > 0 ? base : "Workspace";
}

function findCachedRepository(
  path: Path.Path,
  normalizedCwd: string,
  cwdCache: Readonly<Record<string, ResolvedGitRepository>>,
  stopBeforeAncestor?: string
): ResolvedGitRepository | undefined {
  let current = normalizedCwd;

  while (true) {
    if (stopBeforeAncestor !== undefined && current === stopBeforeAncestor) {
      return undefined;
    }

    const hit = cwdCache[cwdCacheKey(current)];

    if (hit !== undefined) {
      return hit;
    }

    const parent = path.dirname(current);

    if (parent === current) {
      return undefined;
    }

    current = parent;
  }
}

const resolveRealPath = Effect.fnUntraced(function* (
  fileSystem: FileSystem.FileSystem,
  target: string
) {
  return yield* fileSystem
    .realPath(target)
    .pipe(Effect.orElseSucceed(() => target));
});

const repoRootFromCommonGitDir = Effect.fnUntraced(function* (
  fileSystem: FileSystem.FileSystem,
  path: Path.Path,
  commonGitDir: string
) {
  const realCommonDir = yield* resolveRealPath(fileSystem, commonGitDir);

  if (path.basename(realCommonDir) === ".git") {
    return yield* resolveRealPath(fileSystem, path.dirname(realCommonDir));
  }

  return realCommonDir;
});

const resolveGitCommonRoot = Effect.fnUntraced(function* (
  fileSystem: FileSystem.FileSystem,
  path: Path.Path,
  gitEntryPath: string,
  directory: string
) {
  const stat = yield* fileSystem
    .stat(gitEntryPath)
    .pipe(Effect.orElseSucceed(() => null));

  if (stat === null) {
    return null;
  }

  const realDirectory = yield* resolveRealPath(fileSystem, directory);

  if (stat.type === "Directory") {
    return realDirectory;
  }

  if (stat.type !== "File") {
    return null;
  }

  const pointerContent = yield* fileSystem
    .readFileString(gitEntryPath)
    .pipe(Effect.orElseSucceed(() => ""));

  const gitDirMatch = gitDirPattern.exec(pointerContent)?.groups?.gitDir;

  if (gitDirMatch === undefined) {
    return null;
  }

  const gitDir = path.resolve(realDirectory, gitDirMatch.trim());
  const commonDirFile = path.join(gitDir, "commondir");

  const commonDirContent = yield* fileSystem
    .readFileString(commonDirFile)
    .pipe(Effect.orElseSucceed(() => null));

  if (commonDirContent !== null && commonDirContent.trim().length > 0) {
    const commonGitDir = path.resolve(gitDir, commonDirContent.trim());

    return yield* repoRootFromCommonGitDir(fileSystem, path, commonGitDir);
  }

  // Fallback for linked worktrees without a commondir file: <main>/.git/worktrees/<name>.
  const parentOfGitDir = path.dirname(gitDir);

  if (path.basename(parentOfGitDir) === "worktrees") {
    return yield* repoRootFromCommonGitDir(
      fileSystem,
      path,
      path.dirname(parentOfGitDir)
    );
  }

  return null;
});

const findFirstExistingAncestor = Effect.fnUntraced(function* (
  fileSystem: FileSystem.FileSystem,
  path: Path.Path,
  start: string
) {
  let current = start;

  while (true) {
    const exists = yield* fileSystem
      .exists(current)
      .pipe(Effect.orElseSucceed(() => false));

    if (exists) {
      return current;
    }

    const parent = path.dirname(current);

    if (parent === current) {
      return null;
    }

    current = parent;
  }
});

export const resolveGitRepository = Effect.fnUntraced(function* (
  cwd: string,
  cwdCache: Readonly<Record<string, ResolvedGitRepository>>
) {
  const fileSystem = yield* FileSystem.FileSystem;
  const path = yield* Path.Path;
  const normalizedCwd = normalizePath(path, cwd);

  const existingAncestor = yield* findFirstExistingAncestor(
    fileSystem,
    path,
    normalizedCwd
  );

  if (existingAncestor !== normalizedCwd) {
    const deletedCheckoutHit = findCachedRepository(
      path,
      normalizedCwd,
      cwdCache,
      existingAncestor ?? undefined
    );

    if (deletedCheckoutHit !== undefined) {
      return {
        cwdHashKey: cwdCacheKey(normalizedCwd),
        repository: deletedCheckoutHit,
        discoveredOnDisk: false,
      };
    }
  }

  if (existingAncestor !== null) {
    let current = existingAncestor;

    while (true) {
      const commonRoot = yield* resolveGitCommonRoot(
        fileSystem,
        path,
        path.join(current, ".git"),
        current
      );

      if (commonRoot !== null) {
        const normalizedRoot = normalizePath(path, commonRoot);

        return {
          cwdHashKey: cwdCacheKey(normalizedCwd),
          repository: {
            repoKey: opaqueIdentifier("git-repo", normalizedRoot),
            name: repoNameFromRoot(path, normalizedRoot),
          },
          discoveredOnDisk: existingAncestor === normalizedCwd,
        };
      }

      const parent = path.dirname(current);

      if (parent === current) {
        break;
      }

      current = parent;
    }
  }

  const cached = findCachedRepository(path, normalizedCwd, cwdCache);

  if (cached !== undefined) {
    return {
      cwdHashKey: cwdCacheKey(normalizedCwd),
      repository: cached,
      discoveredOnDisk: false,
    };
  }

  const fallbackName = fallbackRepositoryName(path, normalizedCwd);

  return {
    cwdHashKey: cwdCacheKey(normalizedCwd),
    repository: {
      repoKey: opaqueIdentifier("cwd-fallback", normalizedCwd),
      name: fallbackName,
    },
    discoveredOnDisk: false,
  };
});
