import * as GitHub from "alchemy/GitHub";
import * as Output from "alchemy/Output";
import { Effect } from "effect";

interface PreviewUrls {
  readonly landingUrl: Output.Output<string | undefined>;
  readonly webUrl: Output.Output<string | undefined>;
  readonly apiUrl: Output.Output<string | undefined>;
}

/**
 * Posts preview links on the pull request when its preview deploys from
 * GitHub Actions. The fixed logical ID keeps one comment for each pull
 * request. Each push edits that comment.
 */
export const previewComment = Effect.fn(function* ({
  landingUrl,
  webUrl,
  apiUrl,
}: PreviewUrls) {
  const gitHubEnv = yield* GitHub.GitHubEnv;

  if (gitHubEnv?.pr === undefined) {
    return;
  }

  yield* GitHub.Comment("preview-comment", {
    owner: gitHubEnv.owner,
    repository: gitHubEnv.repository,
    issueNumber: gitHubEnv.pr,
    body: Output.interpolate`
      ### Preview

      | | |
      | --- | --- |
      | Landing page | ${landingUrl} |
      | Web app | ${webUrl} |
      | Client API | ${apiUrl} |

      Deployed from ${gitHubEnv.sha.slice(0, 7)} with its own empty database; this pull request's migrations apply to that database only.
    `,
  });
}, Effect.orDie);
