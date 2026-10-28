import { Schema } from "effect";

export const CreateUploadCommand = Schema.Struct({
  contentType: Schema.Literals(["image/png", "image/webp"]),
});

export type CreateUploadCommand = typeof CreateUploadCommand.Type;
