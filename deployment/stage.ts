export const productionStage = "prod";

/** Pull request previews deploy as `pr-<number>` stages. */
export const isPreviewStage = (stage: string) => /^pr-[1-9]\d*$/u.test(stage);
