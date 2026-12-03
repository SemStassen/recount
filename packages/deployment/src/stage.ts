export const productionStage = "prod";

/** Pull request previews deploy as `pr-<number>` stages. */
export const isPreviewStage = (stage: string) => /^pr-[1-9]\d*$/u.test(stage);

export const previewDatabaseName = (previewStage: string) =>
  previewStage.replaceAll("-", "_");

export const isPreviewDatabaseName = (name: string) =>
  /^pr_[1-9]\d*$/u.test(name);
