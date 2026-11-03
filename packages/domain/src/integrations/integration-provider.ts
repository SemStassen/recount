import { Schema } from "effect";

export const IntegrationProvider = Schema.Literals([
  "linear",
  "float",
  "early",
  "toggl",
]);

export type IntegrationProvider = typeof IntegrationProvider.Type;

export const ImportSource = IntegrationProvider.pick([
  "float",
  "early",
  "toggl",
]);

export type ImportSource = typeof ImportSource.Type;
