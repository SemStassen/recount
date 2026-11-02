import * as GitHub from "alchemy/GitHub";
import * as Output from "alchemy/Output";
import { Effect } from "effect";

import { previewAccess } from "./preview-access.ts";

interface PreviewUrls {
  readonly landingUrl: Output.Output<string | undefined>;
  readonly webUrl: Output.Output<string | undefined>;
  readonly apiUrl: Output.Output<string | undefined>;
}

/**
 * Posts preview links on the pull request when its preview deploys from
 * GitHub Actions. The fixed logical ID keeps one comment for each pull
 * request. Each push edits that comment.
 *
 * Alchemy has no rollback: a failed resource leaves the others deployed.
 * Alchemy posts the comment only after every resource it reads deployed, so
 * the web app link also waits for Access to protect it. A failed deploy keeps
 * the previous comment.
 */
export const previewComment = Effect.fn(function* ({
  landingUrl,
  webUrl,
  apiUrl,
}: PreviewUrls) {
  const github = yield* GitHub.GitHubEnv;

  if (github?.pr === undefined) {
    return;
  }

  const access = yield* previewAccess;

  yield* GitHub.Comment("preview-comment", {
    owner: github.owner,
    repository: github.repository,
    issueNumber: github.pr,
    body: Output.interpolate`
      ### Preview

      | | |
      | --- | --- |
      | Landing page | ${landingUrl} |
      | Web app | ${Output.all(webUrl, access.applicationId).pipe(Output.map(([url]) => url))} |
      | Client API | ${apiUrl} |

      Deployed from ${github.sha.slice(0, 7)} with its own empty database; this pull request's migrations apply to that database only.
    `,
  });
}, Effect.orDie);
