import { execFileSync } from "node:child_process";
import { createHash } from "node:crypto";
import {
  chmod,
  mkdir,
  mkdtemp,
  readFile,
  rename,
  rm,
  writeFile,
} from "node:fs/promises";
import path from "node:path";

if (process.platform !== "darwin" || process.arch !== "arm64") {
  throw new Error("FFmpeg staging currently targets Apple Silicon macOS.");
}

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

const resources = path.resolve(
  import.meta.dirname,
  "../../resources/screenpipe"
);

const binaries = path.join(resources, "darwin");

const notices = path.join(resources, "licenses/ffmpeg");

const hash = (bytes: Uint8Array) =>
  createHash("sha256").update(bytes).digest("hex");

async function download(
  url: string,
  expectedHash: string
): Promise<Uint8Array> {
  const response = await fetch(url, { signal: AbortSignal.timeout(120_000) });

  if (!response.ok) {
    throw new Error(`Download failed (${response.status}): ${url}`);
  }

  const bytes = new Uint8Array(await response.arrayBuffer());

  if (hash(bytes) !== expectedHash) {
    throw new Error(`Checksum mismatch: ${url}`);
  }

  return bytes;
}

async function matches(
  filename: string,
  expectedHash: string
): Promise<boolean> {
  try {
    return hash(await readFile(filename)) === expectedHash;
  } catch (error) {
    if (error instanceof Error && "code" in error && error.code === "ENOENT") {
      return false;
    }

    throw error;
  }
}

await mkdir(binaries, { recursive: true });

await mkdir(notices, { recursive: true });

const staging = await mkdtemp(path.join(resources, ".ffmpeg-"));

try {
  const provenance: Array<string> = [
    "# FFmpeg and ffprobe 8.0 — Apple Silicon",
    "",
    "Static CLI tools from https://www.osxexperts.net/, used as separate recording engine subprocesses.",
    "The engine discovers this pair beside its executable; no Homebrew dylibs or runtime download is required.",
    "These GPL tools have separate licensing from the MIT Screenpipe fork. See LICENSE.md and COPYING.GPLv2.",
    "FFmpeg source: https://github.com/FFmpeg/FFmpeg/tree/n8.0",
    "Included library source projects and build information: https://www.osxexperts.net/",
    "",
  ];

  const toolNotices = await Promise.all(
    tools.map(async (tool) => {
      const executable = path.join(binaries, tool.name);
      const url = `https://www.osxexperts.net/${tool.name}80arm.zip`;

      if (!(await matches(executable, tool.binaryHash))) {
        const archive = path.join(staging, `${tool.name}.zip`);
        await writeFile(archive, await download(url, tool.archiveHash));
        execFileSync("/usr/bin/unzip", [
          "-q",
          archive,
          tool.name,
          "-d",
          staging,
        ]);
        const extracted = path.join(staging, tool.name);

        if (!(await matches(extracted, tool.binaryHash))) {
          throw new Error(`Extracted ${tool.name} checksum mismatch.`);
        }

        await chmod(extracted, 0o755);
        await rename(extracted, executable);
      }

      const version = execFileSync(executable, ["-version"], {
        encoding: "utf-8",
        timeout: 15_000,
      });

      if (
        !version.startsWith(`${tool.name} version 8.0 `) ||
        version.includes("--enable-nonfree")
      ) {
        throw new Error(
          `Unexpected ${tool.name} version or nonredistributable configuration.`
        );
      }

      const linked = execFileSync("/usr/bin/otool", ["-L", executable], {
        encoding: "utf-8",
      });

      for (const line of linked
        .split("\n")
        .slice(1)
        .filter((entry) => entry.trim() !== "")) {
        if (!/^\s+(?:\/System\/Library\/|\/usr\/lib\/)/u.test(line)) {
          throw new Error(`${tool.name} has a non-system dependency: ${line}`);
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
    })
  );

  provenance.push(...toolNotices);

  await Promise.all(
    licenses.map(async (license) => {
      const destination = path.join(notices, license.name);

      if (!(await matches(destination, license.hash))) {
        await writeFile(
          destination,
          await download(
            `https://raw.githubusercontent.com/FFmpeg/FFmpeg/n8.0/${license.name}`,
            license.hash
          )
        );
      }
    })
  );

  await writeFile(
    path.join(notices, "PROVENANCE.md"),
    `${provenance.join("\n")}\n`
  );
} finally {
  await rm(staging, { recursive: true, force: true });
}

process.stdout.write(
  "Staged checksum-verified static FFmpeg/ffprobe 8.0 and notices beside the recording engine.\n"
);
