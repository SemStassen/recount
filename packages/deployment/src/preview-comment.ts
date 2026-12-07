import * as GitHub from "@alchemy.run/github";
import * as Output from "alchemy/Output";
import { Effect } from "effect";

import { previewAccess } from "./preview-access.ts";

interface PreviewUrls {
  readonly landingUrl: Output.Output<string | undefined>;
  readonly webUrl: Output.Output<string | undefined>;
  readonly clientApiUrl: Output.Output<string | undefined>;
  readonly mcpUrl: Output.Output<string | undefined>;
}

/**
 * Posts preview links on the pull request when its preview deploys from
 * GitHub Actions. The fixed logical ID keeps one comment for each pull
 * request. Each push edits that comment.
 *
 * Alchemy cannot roll back a deploy. If one resource fails, the other
 * resources stay deployed. Alchemy creates the comment only after all
 * resources that the comment reads. The web app link reads the Access
 * application, so the comment waits for Access. If the deploy fails, the
 * previous comment stays.
 */
export const previewComment = Effect.fn(function* ({
  landingUrl,
  webUrl,
  clientApiUrl,
  mcpUrl,
}: PreviewUrls) {
  const gitHubEnv = yield* GitHub.GitHubEnv;

  if (gitHubEnv?.pr === undefined) {
    return;
  }

  const access = yield* previewAccess;

  yield* GitHub.Comment("preview-comment", {
    owner: gitHubEnv.owner,
    repository: gitHubEnv.repository,
    issueNumber: gitHubEnv.pr,
    body: Output.interpolate`
      ### Preview

      | | |
      | --- | --- |
      | Landing page | ${landingUrl} |
      | Web app | ${Output.all(webUrl, access.applicationId).pipe(Output.map(([url]) => url))} |
      | Client API | ${clientApiUrl} |
      | MCP server | ${mcpUrl}/mcp |

      Deployed from ${gitHubEnv.sha.slice(0, 7)} with its own empty database; this pull request's migrations apply to that database only.
    `,
  });
}, Effect.orDie);
