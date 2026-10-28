import type { ImportSource } from "@recount/domain/integrations";

export const importSources = {
  float: { label: "Float", description: "Import projects and clients." },
} satisfies Record<ImportSource, { label: string; description: string }>;
