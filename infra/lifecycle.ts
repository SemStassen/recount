export interface PullRequestState {
  state: "open" | "closed";
  head: { sha: string; ref: string; repo: { full_name: string } | null };
}

export const canDeployPreview = (
  pr: PullRequestState,
  repository: string,
  commit: string,
  hasBranch: boolean
) =>
  pr.state === "open" &&
  pr.head.repo?.full_name === repository &&
  pr.head.sha === commit &&
  hasBranch;

export const shouldCleanPreview = (
  pr: PullRequestState | undefined,
  hasBranch: boolean
) => pr === undefined || pr.state === "closed" || !hasBranch;
