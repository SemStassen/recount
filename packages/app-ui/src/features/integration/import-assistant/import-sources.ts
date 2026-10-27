import { Schema } from "effect";

export const ImportSource = Schema.Literals(["float"]);

export type ImportSource = typeof ImportSource.Type;

export const importSources = {
  float: { label: "Float", description: "Import projects and clients." },
} satisfies Record<ImportSource, { label: string; description: string }>;
