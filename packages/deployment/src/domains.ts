import { isPreviewStage, productionStage } from "./stage.ts";

const zone = "recount.dev";

const productionLandingDomain = zone;

export const productionWebDomain = `app.${zone}`;

export const productionApiDomain = `client-api.${zone}`;

export const productionEmailDomain = zone;

export const productionFilesDomain = `files.${zone}`;

// Previews stay one level under recount.dev so the web app and API share a
// site for auth cookies and fit the zone's wildcard certificate.
const previewDomain = (stage: string, service: string) =>
  `${stage}-${service}.${zone}`;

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

export const landingDomainForStage = (stage: string) => {
  if (stage === productionStage) {
    return productionLandingDomain;
  }

  return isPreviewStage(stage) ? previewDomain(stage, "landing") : undefined;
};

export const filesDomainForStage = (stage: string) => {
  if (stage === productionStage) {
    return productionFilesDomain;
  }

  return isPreviewStage(stage) ? previewDomain(stage, "files") : undefined;
};

/** A local bucket has no domain, so local development serves Files from the API at this path. */
export const localFilesPath = "/files";
