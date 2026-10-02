import type { FileSystem } from "effect";
import { Effect, Schema } from "effect";

/** Shared discovery contract written by the tracker and read anew for each call. */
export const TrackerDescriptor = Schema.Struct({
  version: Schema.Literal(1),
  host: Schema.Literal("127.0.0.1"),
  port: Schema.Number,
  token: Schema.String,
  pid: Schema.Number,
});

export type TrackerDescriptor = typeof TrackerDescriptor.Type;

export const readDescriptor = (
  fileSystem: FileSystem.FileSystem,
  descriptorPath: string
) =>
  fileSystem
    .readFileString(descriptorPath)
    .pipe(
      Effect.flatMap(
        Schema.decodeUnknownEffect(Schema.fromJsonString(TrackerDescriptor))
      )
    );
