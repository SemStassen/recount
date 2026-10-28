import { IntegrationProvider } from "@recount/domain/integrations";

export const ImportSource = IntegrationProvider.pick(["float"]);

export type ImportSource = typeof ImportSource.Type;

export const importSources = {
  float: { label: "Float", description: "Import projects and clients." },
} satisfies Record<ImportSource, { label: string; description: string }>;
