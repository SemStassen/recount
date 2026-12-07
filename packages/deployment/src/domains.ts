import { isPreviewStage, productionStage } from "./stage.ts";

const zone = "recount.dev";

const productionLandingDomain = zone;

export const productionWebDomain = `app.${zone}`;

export const productionApiDomain = `client-api.${zone}`;

const productionMcpDomain = `mcp.${zone}`;

export const productionEmailDomain = zone;

export const productionUploadsDomain = `uploads.${zone}`;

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

export const mcpDomainForStage = (stage: string) => {
  if (stage === productionStage) {
    return productionMcpDomain;
  }

  return isPreviewStage(stage) ? previewDomain(stage, "mcp") : undefined;
};

export const landingDomainForStage = (stage: string) => {
  if (stage === productionStage) {
    return productionLandingDomain;
  }

  return isPreviewStage(stage) ? previewDomain(stage, "landing") : undefined;
};

export const uploadsDomainForStage = (stage: string) => {
  if (stage === productionStage) {
    return productionUploadsDomain;
  }

  return isPreviewStage(stage) ? previewDomain(stage, "uploads") : undefined;
};

/** A local bucket has no domain, so local development serves uploads from the API at this path. */
export const localUploadsPath = "/uploads";
