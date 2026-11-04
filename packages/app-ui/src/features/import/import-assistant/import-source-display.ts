import type { ImportSource } from "@recount/domain/integrations";

export const importSourceDisplay = {
  float: { label: "Float", description: "Import projects and clients." },
  early: {
    label: "Early",
    description: "Import Early activities as projects.",
  },
  toggl: { label: "Toggl", description: "Import projects and clients." },
  harvest: { label: "Harvest", description: "Import projects and clients." },
} satisfies Record<ImportSource, { label: string; description: string }>;
