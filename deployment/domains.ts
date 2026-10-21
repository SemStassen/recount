import { isPreviewStage, productionStage } from "./stage.ts";

const zoneDomain = "recount.dev";

export const productionWebDomain = "app.recount.dev";

export const productionApiDomain = "client-api.recount.dev";

export const productionEmailDomain = zoneDomain;

// Previews stay one level under recount.dev so the web app and API share a
// site for auth cookies and fit the zone's wildcard certificate.
const previewDomain = (stage: string, service: string) =>
  `${stage}-${service}.${zoneDomain}`;

export const webDomainForStage = (stage: string) => {
  if (stage === productionStage) {
    return productionWebDomain;
  }

  return isPreviewStage(stage) ? previewDomain(stage, "app") : undefined;
};

export const apiDomainForStage = (stage: string) => {
  if (stage === productionStage) {
    return productionApiDomain;
  }

  return isPreviewStage(stage) ? previewDomain(stage, "api") : undefined;
};
