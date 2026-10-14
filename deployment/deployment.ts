export const productionWebDomain = "app.recount.dev";

export const productionClientApiDomain = "client-api.recount.dev";

export const validateDeploymentStage = (
  alchemyStage: string,
  isLocalDevelopment: boolean
) => {
  if (
    (isLocalDevelopment && alchemyStage === "production") ||
    (!isLocalDevelopment && alchemyStage !== "production")
  ) {
    throw new Error(
      "Remote deployment requires the production stage; dev must use a separate local stage."
    );
  }
};
