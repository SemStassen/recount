import * as Alchemy from "alchemy";
import * as GitHub from "alchemy/GitHub";
import * as Output from "alchemy/Output";
import { Config, Effect } from "effect";

import { previewPullRequestNumber } from "./stage.ts";

const repository = { owner: "SemStassen", repository: "recount" };

interface PreviewUrls {
  readonly webUrl: Output.Output<string | undefined>;
  readonly apiUrl: Output.Output<string | undefined>;
}

/**
 * Posts preview links on the pull request when its preview deploys from
 * GitHub Actions. The fixed logical ID keeps one comment per pull request,
 * edited on every push.
 */
export const PreviewComment = Effect.fn(function* ({
  webUrl,
  apiUrl,
}: PreviewUrls) {
  const stack = yield* Alchemy.Stack;
  const pullRequest = previewPullRequestNumber(stack.stage);

  const isGitHubActions = yield* Config.Boolean("GITHUB_ACTIONS").pipe(
    Config.withDefault(false)
  );

  if (pullRequest === undefined || !isGitHubActions) {
    return;
  }

  const commit = yield* Config.String("PREVIEW_COMMIT_SHA");

  yield* GitHub.Comment("preview-comment", {
    ...repository,
    issueNumber: pullRequest,
    body: Output.interpolate`
      ### Preview

      | | |
      | --- | --- |
      | Web app | ${webUrl} |
      | Client API | ${apiUrl} |

      Deployed from ${commit.slice(0, 7)} with its own empty database; this pull request's migrations apply to that database only.
    `,
  });
}, Effect.orDie);
