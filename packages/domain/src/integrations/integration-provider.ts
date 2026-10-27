import { Schema } from "effect";

export const IntegrationProvider = Schema.Literals(["linear", "float"]);

export type IntegrationProvider = typeof IntegrationProvider.Type;
