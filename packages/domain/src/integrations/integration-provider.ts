import { Schema } from "effect";

export const IntegrationProvider = Schema.Literals([
  "linear",
  "float",
  "early",
  "toggl",
  "harvest",
]);

export type IntegrationProvider = typeof IntegrationProvider.Type;

export const ImportSource = IntegrationProvider.pick([
  "float",
  "early",
  "toggl",
  "harvest",
]);

export type ImportSource = typeof ImportSource.Type;
