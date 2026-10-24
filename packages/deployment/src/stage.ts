export const productionStage = "prod";

/** Pull request previews deploy as `pr-<number>` stages. */
export const isPreviewStage = (stage: string) => /^pr-[1-9]\d*$/u.test(stage);

/** Each preview stage owns the logical database `pr_<number>`. */
export const previewDatabaseName = (previewStage: string) =>
  previewStage.replaceAll("-", "_");

export const isPreviewDatabaseName = (name: string) =>
  /^pr_[1-9]\d*$/u.test(name);
