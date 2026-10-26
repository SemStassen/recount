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
export const PreviewComment = Effect.fn(function* ({
  landingUrl,
  webUrl,
  apiUrl,
}: PreviewUrls) {
  const github = yield* GitHub.GitHubEnv;

  if (github?.pr === undefined) {
    return;
  }

  yield* GitHub.Comment("preview-comment", {
    owner: github.owner,
    repository: github.repository,
    issueNumber: github.pr,
    body: Output.interpolate`
      ### Preview

      | | |
      | --- | --- |
      | Landing page | ${landingUrl} |
      | Web app | ${webUrl} |
      | Client API | ${apiUrl} |

      Deployed from ${github.sha.slice(0, 7)} with its own empty database; this pull request's migrations apply to that database only.
    `,
  });
}, Effect.orDie);
