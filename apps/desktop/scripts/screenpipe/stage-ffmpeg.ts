import * as NodeCrypto from "@effect/platform-node/NodeCrypto";
import * as NodeRuntime from "@effect/platform-node/NodeRuntime";
import * as NodeServices from "@effect/platform-node/NodeServices";
import { Effect, FileSystem, Path, Stream } from "effect";
import { Digest } from "effect/crypto";
import { Hex } from "effect/encoding";
import { FetchHttpClient, HttpClient, HttpClientResponse } from "effect/http";
import { ChildProcess } from "effect/process";

// Versioned static builds from the provider that the native engine already uses.
// Pin the archives and the extracted bytes. Do not resolve a moving latest release.
const tools = [
  {
    name: "ffmpeg",
    archiveHash:
      "0d4efcaf6a098430a708e0af694a84792938921fa126162787ae98c6151d7a95",
    binaryHash:
      "77d2c853f431318d55ec02676d9b2f185ebfdddb9f7677a251fbe453affe025a",
  },
  {
    name: "ffprobe",
    archiveHash:
      "b46eb342707ec0d31d3e8337bb56831e59c9e20918f414fd7a9d65a32fcb348f",
    binaryHash:
      "babf170e86bd6b0b2fefee5fa56f57721b0acb98ad2794b095d8030b02857dfe",
  },
];

const licenses = [
  {
    name: "LICENSE.md",
    hash: "2e1d16c72fd74e12063776371da757322f8b77589386532f4fd8634bde7de1af",
  },
  {
    name: "COPYING.GPLv2",
    hash: "8177f97513213526df2cf6184d8ff986c675afb514d4e68a404010521b880643",
  },
];

const hash = Effect.fnUntraced(function* (bytes: Uint8Array) {
  const digest = yield* Digest.Digest;

  return yield* digest
    .digest(Digest.sha256, bytes)
    .pipe(Effect.map(Hex.encode));
});

const download = Effect.fn("download")(function* (
  url: string,
  expectedHash: string
) {
  const response = yield* HttpClient.get(url).pipe(
    Effect.flatMap(HttpClientResponse.filterStatusOk),
    Effect.timeout("2 minutes"),
    Effect.orDie
  );

  const bytes = yield* response.arrayBuffer.pipe(
    Effect.orDie,
    Effect.map((buffer) => new Uint8Array(buffer))
  );

  if ((yield* hash(bytes)) !== expectedHash) {
    return yield* Effect.die(new Error(`Checksum mismatch: ${url}`));
  }

  return bytes;
});

const run = Effect.fn("run")(function* (command: string, args: Array<string>) {
  const child = yield* ChildProcess.make(command, args, {
    stdout: "pipe",
    stderr: "inherit",
  });

  const stdout = yield* child.stdout.pipe(Stream.decodeText(), Stream.mkString);

  const exitCode = yield* child.exitCode;

  if (exitCode !== 0) {
    return yield* Effect.die(
      new Error(`${command} exited with status ${exitCode}.`)
    );
  }

  return stdout;
}, Effect.scoped);

const program = Effect.gen(function* () {
  const fileSystem = yield* FileSystem.FileSystem;
  const path = yield* Path.Path;

  if (process.platform !== "darwin" || process.arch !== "arm64") {
    return yield* Effect.die(
      new Error("FFmpeg staging currently targets Apple Silicon macOS.")
    );
  }

  const resources = path.resolve(
    import.meta.dirname,
    "../../resources/screenpipe"
  );

  const binaries = path.join(resources, "darwin");

  const notices = path.join(resources, "licenses/ffmpeg");

  const matches = Effect.fn("matches")(function* (
    filename: string,
    expectedHash: string
  ) {
    if (!(yield* fileSystem.exists(filename))) {
      return false;
    }

    const contents = yield* fileSystem.readFile(filename);

    return (yield* hash(contents)) === expectedHash;
  });

  yield* fileSystem.makeDirectory(binaries, { recursive: true });

  yield* fileSystem.makeDirectory(notices, { recursive: true });

  const staging = yield* fileSystem.makeTempDirectoryScoped({
    directory: resources,
    prefix: ".ffmpeg-",
  });

  const toolNotices = yield* Effect.forEach(
    tools,
    Effect.fn("stageTool")(function* (tool) {
      const executable = path.join(binaries, tool.name);
      const url = `https://www.osxexperts.net/${tool.name}80arm.zip`;

      if (!(yield* matches(executable, tool.binaryHash))) {
        const archive = path.join(staging, `${tool.name}.zip`);
        const archiveBytes = yield* download(url, tool.archiveHash);
        yield* fileSystem.writeFile(archive, archiveBytes);
        yield* run("/usr/bin/unzip", ["-q", archive, tool.name, "-d", staging]);
        const extracted = path.join(staging, tool.name);

        if (!(yield* matches(extracted, tool.binaryHash))) {
          return yield* Effect.die(
            new Error(`Extracted ${tool.name} checksum mismatch.`)
          );
        }

        yield* fileSystem.chmod(extracted, 0o755);
        yield* fileSystem.rename(extracted, executable);
      }

      const version = yield* run(executable, ["-version"]).pipe(
        Effect.timeout("15 seconds"),
        Effect.orDie
      );

      if (
        !version.startsWith(`${tool.name} version 8.0 `) ||
        version.includes("--enable-nonfree")
      ) {
        return yield* Effect.die(
          new Error(
            `Unexpected ${tool.name} version or nonredistributable configuration.`
          )
        );
      }

      const linked = yield* run("/usr/bin/otool", ["-L", executable]);

      for (const line of linked
        .split("\n")
        .slice(1)
        .filter((entry) => entry.trim() !== "")) {
        if (!/^\s+(?:\/System\/Library\/|\/usr\/lib\/)/u.test(line)) {
          return yield* Effect.die(
            new Error(`${tool.name} has a non-system dependency: ${line}`)
          );
        }
      }

      return [
        `## ${tool.name}`,
        `Download: ${url}`,
        `Archive SHA-256: ${tool.archiveHash}`,
        `Executable SHA-256 (before app signing): ${tool.binaryHash}`,
        "",
        "```text",
        version.trim(),
        "```",
        "",
      ].join("\n");
    }),
    { concurrency: "unbounded" }
  );

  yield* Effect.forEach(
    licenses,
    Effect.fn("stageLicense")(function* (license) {
      const destination = path.join(notices, license.name);

      if (!(yield* matches(destination, license.hash))) {
        const licenseBytes = yield* download(
          `https://raw.githubusercontent.com/FFmpeg/FFmpeg/n8.0/${license.name}`,
          license.hash
        );

        yield* fileSystem.writeFile(destination, licenseBytes);
      }
    }),
    { concurrency: "unbounded", discard: true }
  );

  const provenance = [
    "# FFmpeg and ffprobe 8.0 — Apple Silicon",
    "",
    "Static CLI tools from https://www.osxexperts.net/, used as separate recording engine subprocesses.",
    "The engine discovers this pair beside its executable; no Homebrew dylibs or runtime download is required.",
    "These GPL tools have separate licensing from the MIT Screenpipe fork. See LICENSE.md and COPYING.GPLv2.",
    "FFmpeg source: https://github.com/FFmpeg/FFmpeg/tree/n8.0",
    "Included library source projects and build information: https://www.osxexperts.net/",
    "",
    ...toolNotices,
  ];

  yield* fileSystem.writeFileString(
    path.join(notices, "PROVENANCE.md"),
    `${provenance.join("\n")}\n`
  );

  yield* Effect.log(
    "Staged checksum-verified static FFmpeg/ffprobe 8.0 and notices beside the recording engine."
  );

  return yield* Effect.void;
});

NodeRuntime.runMain(
  program.pipe(
    Effect.scoped,
    Effect.provide([
      NodeServices.layer,
      NodeCrypto.layerDigest,
      FetchHttpClient.layer,
    ])
  )
);
