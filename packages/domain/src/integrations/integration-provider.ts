import { Schema } from "effect";

export const IntegrationProvider = Schema.Literals(["linear", "float"]);

export type IntegrationProvider = typeof IntegrationProvider.Type;

export const ImportSource = IntegrationProvider.pick(["float"]);

export type ImportSource = typeof ImportSource.Type;
