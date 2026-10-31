import { createHash } from "node:crypto";

import { productionReleasesDomain } from "@recount/deployment/domains";
import {
  protocolRevision,
  releasedProtocolRevision,
} from "@recount/protocol/rpc/v1/compatibility";
import * as Alchemy from "alchemy";
import * as Cloudflare from "alchemy/Cloudflare";
import { Effect, FileSystem, Option, Path, Schema } from "effect";

// Publishes the macOS build that `vp run @recount/desktop#package:macos` left
// in apps/desktop/dist/package. Deploying is releasing: the upload reruns only
// when the version or the artifacts change.
//
// Keys:
// - `mac`: the latest DMG, so `releases.recount.dev/mac` is the public
//   download link.
// - `mac/Recount-<version>-arm64.zip`: immutable, what installed apps download.
// - `mac/releases.json`: the Squirrel.Mac feed, written last so it never points
//   at a zip that is not uploaded yet.

const macDirectory = "mac";

export default Alchemy.Stack(
  "RecountDesktopReleases",
  {
    providers: Cloudflare.providers(),
    state: Cloudflare.state(),
  },
  Effect.gen(function* () {
    // A released revision cannot change in a breaking way, so the build must say it is released.
    if (!Option.contains(releasedProtocolRevision, protocolRevision)) {
      return yield* Effect.die(
        new Error(
          `Set releasedProtocolRevision to Option.some("${protocolRevision}") in packages/protocol before you release this build.`
        )
      );
    }

    const fileSystem = yield* FileSystem.FileSystem;
    const path = yield* Path.Path;
    const desktop = path.resolve(import.meta.dirname, "../apps/desktop");

    const { version } = yield* fileSystem
      .readFileString(path.join(desktop, "package.json"))
      .pipe(
        Effect.flatMap(
          Schema.decodeEffect(
            Schema.fromJsonString(Schema.Struct({ version: Schema.String }))
          )
        )
      );

    const artifact = Effect.fn(function* (extension: "dmg" | "zip") {
      const artifactPath = path.join(
        desktop,
        `dist/package/Recount-${version}-arm64.${extension}`
      );

      return {
        path: artifactPath,
        sha256: createHash("sha256")
          .update(yield* fileSystem.readFile(artifactPath))
          .digest("hex"),
      };
    });

    const bucket = yield* Cloudflare.R2.Bucket("desktop-releases", {
      domains: [{ name: productionReleasesDomain }],
    });

    const PublishRelease = Alchemy.Action(
      "PublishDesktopRelease",
      Effect.gen(function* () {
        const releases = yield* Cloudflare.R2.WriteBucket(bucket);

        return Effect.fn(function* (release: {
          readonly version: string;
          readonly zip: { readonly path: string; readonly sha256: string };
          readonly dmg: { readonly path: string; readonly sha256: string };
        }) {
          const zipKey = `${macDirectory}/Recount-${release.version}-arm64.zip`;

          yield* releases.put(
            zipKey,
            yield* fileSystem.readFile(release.zip.path),
            {
              httpMetadata: {
                contentType: "application/zip",
                cacheControl: "public, max-age=31536000, immutable",
              },
            }
          );

          yield* releases.put(
            macDirectory,
            yield* fileSystem.readFile(release.dmg.path),
            {
              httpMetadata: {
                contentType: "application/x-apple-diskimage",
                contentDisposition: `attachment; filename="Recount-${release.version}.dmg"`,
                cacheControl: "no-cache",
              },
            }
          );

          // Squirrel.Mac's JSON feed: it installs `currentRelease` whenever that
          // differs from the running version.
          yield* releases.put(
            `${macDirectory}/releases.json`,
            JSON.stringify({
              currentRelease: release.version,
              releases: [
                {
                  version: release.version,
                  updateTo: {
                    version: release.version,
                    name: `Recount ${release.version}`,
                    notes: "",
                    pub_date: new Date().toISOString(),
                    url: `https://${productionReleasesDomain}/${zipKey}`,
                  },
                },
              ],
            }),
            {
              httpMetadata: {
                contentType: "application/json",
                cacheControl: "no-cache",
              },
            }
          );
        });
      }).pipe(Effect.provide(Cloudflare.R2.WriteBucketLocal))
    );

    yield* PublishRelease({
      version,
      zip: yield* artifact("zip"),
      dmg: yield* artifact("dmg"),
    });

    return {
      download: `https://${productionReleasesDomain}/${macDirectory}`,
    };
  }).pipe(Effect.orDie)
);
