import { Schema } from "effect";

export const IntegrationProvider = Schema.Literals([
  "linear",
  "float",
  "harvest",
]);

export type IntegrationProvider = typeof IntegrationProvider.Type;

export const ImportSource = IntegrationProvider.pick(["float", "harvest"]);

export type ImportSource = typeof ImportSource.Type;
