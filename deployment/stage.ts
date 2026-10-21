export const productionStage = "prod";

const previewStagePattern = /^pr-(?<pullRequest>[1-9]\d*)$/u;

/** Pull request previews deploy as `pr-<number>` stages. */
export const isPreviewStage = (stage: string) =>
  previewStagePattern.test(stage);

export const previewPullRequestNumber = (stage: string) => {
  const pullRequest = previewStagePattern.exec(stage)?.groups?.pullRequest;

  return pullRequest === undefined ? undefined : Number(pullRequest);
};
