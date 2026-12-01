import {
  ClientId,
  ExternalClientId,
  ExternalProjectId,
  ProjectId,
} from "@recount/kernel";
import { Schema } from "effect";

export const ImportPreview = Schema.Struct({
  clients: Schema.Array(
    Schema.Struct({
      externalId: ExternalClientId,
      name: Schema.String,
      clientId: Schema.NullOr(ClientId),
    })
  ),
  projects: Schema.Array(
    Schema.Struct({
      externalId: ExternalProjectId,
      name: Schema.String,
      externalClientId: Schema.NullOr(ExternalClientId),
      projectId: Schema.NullOr(ProjectId),
    })
  ),
}).annotate({ identifier: "ImportPreview" });

export type ImportPreview = typeof ImportPreview.Type;
