import * as BunRuntime from "@effect/platform-bun/BunRuntime";
import * as BunServices from "@effect/platform-bun/BunServices";
import {
  Console,
  DateTime,
  Effect,
  FileSystem,
  Path,
  Schema,
  String,
} from "effect";
import { ChildProcess, ChildProcessSpawner } from "effect/process";

const RootManifest = Schema.Struct({
  catalog: Schema.Struct({
    "better-auth": Schema.String,
  }),
  catalogs: Schema.Struct({
    alchemy: Schema.Struct({
      alchemy: Schema.String,
    }),
    effect: Schema.Struct({
      effect: Schema.String,
    }),
  }),
});

interface SourceMirror {
  readonly owner: string;
  readonly repo: string;
  readonly remote: string;
  readonly ref: string;
}

function stripVersionRangePrefix(version: string): string {
  return version.replace(/^[~^]/u, "");
}

const vendorAgentSources = Effect.fn("vendorAgentSources")(function* () {
  const fileSystem = yield* FileSystem.FileSystem;
  const path = yield* Path.Path;
  const childProcessSpawner = yield* ChildProcessSpawner.ChildProcessSpawner;

  const shouldRefresh = process.argv.slice(2).includes("--refresh");
  const root = yield* path.fromFileUrl(new URL("../..", import.meta.url));
  const prefix = path.join(root, ".agent_sources", "github.com");

  const manifestJson = yield* fileSystem.readFileString(
    path.join(root, "package.json")
  );

  const manifest = yield* Schema.decodeEffect(
    Schema.fromJsonString(RootManifest)
  )(manifestJson);

  const mirrors: ReadonlyArray<SourceMirror> = [
    {
      owner: "Effect-TS",
      repo: "effect",
      remote: "https://github.com/Effect-TS/effect.git",
      ref: `effect@${manifest.catalogs.effect.effect}`,
    },
    {
      owner: "alchemy-run",
      repo: "alchemy",
      remote: "https://github.com/alchemy-run/alchemy.git",
      ref: `v${manifest.catalogs.alchemy.alchemy}`,
    },
    {
      owner: "better-auth",
      repo: "better-auth",
      remote: "https://github.com/better-auth/better-auth.git",
      ref: `v${stripVersionRangePrefix(manifest.catalog["better-auth"])}`,
    },
  ];

  const cloneMirror = Effect.fn("cloneMirror")(function* (
    mirror: SourceMirror
  ) {
    const destination = path.join(prefix, mirror.owner, mirror.repo);

    const hasGitDirectory = yield* fileSystem.exists(
      path.join(destination, ".git")
    );

    if (hasGitDirectory && !shouldRefresh) {
      yield* Console.log(
        `Skipped ${mirror.owner}/${mirror.repo} (${mirror.ref}); pass --refresh to replace.`
      );

      return yield* Effect.void;
    }

    if (yield* fileSystem.exists(destination)) {
      yield* fileSystem.remove(destination, { force: true, recursive: true });
    }

    yield* fileSystem.makeDirectory(path.dirname(destination), {
      recursive: true,
    });

    const cloneExitCode = yield* childProcessSpawner.exitCode(
      ChildProcess.make("git", [
        "clone",
        "--depth",
        "1",
        "--branch",
        mirror.ref,
        mirror.remote,
        destination,
      ])
    );

    if (cloneExitCode !== ChildProcessSpawner.ExitCode(0)) {
      return yield* Effect.die(
        new Error(
          `git clone failed for ${mirror.owner}/${mirror.repo}@${mirror.ref} (exit ${cloneExitCode})`
        )
      );
    }

    const commit = yield* childProcessSpawner
      .string(
        ChildProcess.make("git", ["-C", destination, "rev-parse", "HEAD"])
      )
      .pipe(Effect.map(String.trim));

    const addedAt = DateTime.formatIso(yield* DateTime.now);

    yield* fileSystem.writeFileString(
      path.join(destination, ".agent-source.json"),
      `${JSON.stringify(
        {
          owner: mirror.owner,
          repo: mirror.repo,
          remote: mirror.remote,
          ref: mirror.ref,
          commit,
          addedAt,
        },
        null,
        2
      )}\n`
    );

    yield* Console.log(
      `Cloned ${mirror.owner}/${mirror.repo}@${mirror.ref} (${commit.slice(0, 12)}).`
    );

    return yield* Effect.void;
  });

  yield* Effect.forEach(mirrors, cloneMirror, {
    concurrency: 1,
    discard: true,
  });
});

BunRuntime.runMain(
  vendorAgentSources().pipe(Effect.provide(BunServices.layer))
);
