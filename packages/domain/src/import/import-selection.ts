import { ClientId, ExternalClientId, ExternalProjectId } from "@recount/kernel";
import { Schema } from "effect";

export const ClientImport = Schema.TaggedUnion({
  Create: {},
  Link: { clientId: ClientId },
});

export type ClientImport = typeof ClientImport.Type;

export const ImportSelection = Schema.Struct({
  externalProjectIds: Schema.Array(ExternalProjectId),
  clients: Schema.Record(ExternalClientId, ClientImport),
});

export type ImportSelection = typeof ImportSelection.Type;
