import type { ImportSource } from "@recount/domain/integrations";

export const importSourceDisplay = {
  float: { label: "Float", description: "Import projects and clients." },
  early: {
    label: "Early",
    description: "Import Early activities as projects.",
  },
} satisfies Record<ImportSource, { label: string; description: string }>;
