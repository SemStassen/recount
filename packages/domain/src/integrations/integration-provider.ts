import { Schema } from "effect";

export const IntegrationProvider = Schema.Literals([
  "linear",
  "float",
  "early",
]);

export type IntegrationProvider = typeof IntegrationProvider.Type;

export const ImportSource = IntegrationProvider.pick(["float", "early"]);

export type ImportSource = typeof ImportSource.Type;
