import { Schema } from "effect";

export const IntegrationProvider = Schema.Literals(["linear"]);

export type IntegrationProvider = typeof IntegrationProvider.Type;
