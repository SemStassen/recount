import { spawn } from "node:child_process";
/* oxlint-disable eslint/no-await-in-loop -- API pagination and deployment propagation retries run sequentially. */
import { once } from "node:events";
import { appendFile } from "node:fs/promises";
import { setTimeout } from "node:timers/promises";

import { Config, Effect, Redacted, Schema } from "effect";

import { previewNumber, previewOrigin, workerNames } from "./environment.ts";
import { canDeployPreview, shouldCleanPreview } from "./lifecycle.ts";

const PullRequest = Schema.Struct({
  state: Schema.Literals(["open", "closed"]),
  head: Schema.Struct({
    sha: Schema.String,
    ref: Schema.String,
    repo: Schema.NullOr(Schema.Struct({ full_name: Schema.String })),
  }),
});

const Outputs = Schema.Struct({
  backendWorker: Schema.Struct({ url: Schema.String }),
  web: Schema.Struct({ url: Schema.String }),
});

const Comments = Schema.Array(
  Schema.Struct({
    id: Schema.Finite,
    body: Schema.String,
    user: Schema.Struct({ login: Schema.String }),
  })
);

const marker = "<!-- recount-preview -->";

const settings = await Effect.runPromise(
  Config.all({
    repository: Config.String("GITHUB_REPOSITORY"),
    token: Config.schema(
      Schema.Redacted(Schema.NonEmptyString),
      "GITHUB_TOKEN"
    ),
    commit: Config.String("DEPLOYMENT_SHA").pipe(Config.withDefault("")),
    output: Config.String("GITHUB_OUTPUT").pipe(Config.withDefault("")),
    summary: Config.String("GITHUB_STEP_SUMMARY").pipe(Config.withDefault("")),
    subdomain: Config.String("CLOUDFLARE_WORKERS_SUBDOMAIN").pipe(
      Config.withDefault("")
    ),
  })
);

const github = async (
  path: string,
  method = "GET",
  body?: { body: string }
) => {
  const options: RequestInit = {
    method,
    headers: {
      Authorization: `Bearer ${Redacted.value(settings.token)}`,
      Accept: "application/vnd.github+json",
      "X-GitHub-Api-Version": "2022-11-28",
      "Content-Type": "application/json",
    },
    signal: AbortSignal.timeout(30_000),
  };

  if (body !== undefined) {
    options.body = JSON.stringify(body);
  }

  const response = await fetch(
    `https://api.github.com/repos/${settings.repository}/${path}`,
    options
  );

  if (response.status !== 404 && !response.ok) {
    throw new Error(`GitHub request failed (${response.status}).`);
  }

  return response;
};

const prState = async (number: number) => {
  const response = await github(`pulls/${number}`);

  return response.status === 404
    ? undefined
    : Schema.decodeUnknownSync(PullRequest)(await response.json());
};

const hasBranch = async (ref: string) => {
  const response = await github(`branches/${encodeURIComponent(ref)}`);

  return response.status !== 404;
};

const alchemy = async (
  args: Array<string>,
  shouldCapture = false
): Promise<string> => {
  const child = spawn(
    process.execPath,
    ["--no-env-file", "x", "--bun", "--no-install", "alchemy", ...args],
    {
      stdio: ["ignore", shouldCapture ? "pipe" : "inherit", "inherit"],
    }
  );

  let output = "";
  child.stdout?.on("data", (data: Buffer) => {
    output += data.toString();
  });

  const [code] = Schema.decodeUnknownSync(
    Schema.Tuple([Schema.NullOr(Schema.Finite), Schema.NullOr(Schema.String)])
  )(await once(child, "close"));

  if (code !== 0) {
    throw new Error(`Alchemy ${args[0]} failed (${code}).`);
  }

  return output;
};

const writeOutput = async (key: string, value: string) => {
  if (settings.output) {
    await appendFile(settings.output, `${key}=${value}\n`);
  }
};

const updateComment = async (number: number, body: string) => {
  let existing: number | undefined;

  for (let page = 1; ; page += 1) {
    const response = await github(
      `issues/${number}/comments?per_page=100&page=${page}`
    );

    const comments = Schema.decodeUnknownSync(Comments)(await response.json());
    existing = comments.find(
      (comment) =>
        comment.user.login === "github-actions[bot]" &&
        comment.body.includes(marker)
    )?.id;

    if (existing !== undefined || comments.length < 100) {
      break;
    }
  }

  await github(
    existing === undefined
      ? `issues/${number}/comments`
      : `issues/comments/${existing}`,
    existing === undefined ? "POST" : "PATCH",
    { body: `${marker}\n${body}` }
  );
};

const smoke = async (api: string, web: string) => {
  // Cloudflare can take a short time to route the new deployment globally.
  for (let attempt = 0; attempt < 12; attempt += 1) {
    try {
      const response = await fetch(`${api}/health`, {
        headers: { Origin: web },
        signal: AbortSignal.timeout(10_000),
      });

      const health = Schema.decodeUnknownSync(
        Schema.Struct({ status: Schema.Literal("ok") })
      )(await response.json());

      const page = await fetch(web, { signal: AbortSignal.timeout(10_000) });

      const html = await page.text();

      if (
        response.ok &&
        health.status === "ok" &&
        response.headers.get("X-Recount-Commit") === settings.commit &&
        response.headers.get("Access-Control-Allow-Origin") === web &&
        page.ok &&
        html.includes(`name="recount-commit" content="${settings.commit}"`)
      ) {
        return;
      }
    } catch {
      // Retry propagation/network failures; response bodies and credentials stay out of logs.
    }

    await setTimeout(5000);
  }

  throw new Error(
    "Deployment failed database, commit, frontend, or CORS smoke checks."
  );
};

const cleanup = async (stage: string) => {
  const number = previewNumber(stage);

  if (number === undefined) {
    throw new Error(
      "Cleanup requires a canonical PR stage; production cannot be destroyed."
    );
  }

  const pr = await prState(number);

  const hasHeadBranch =
    pr?.head.repo?.full_name === settings.repository &&
    (await hasBranch(pr.head.ref));

  if (!shouldCleanPreview(pr, hasHeadBranch)) {
    console.log(`Preserving open preview ${stage}.`);

    return;
  }

  await alchemy(["destroy", "--stage", stage, "--yes"]);

  if (pr) {
    await updateComment(
      number,
      "Preview removed. Its Cloudflare previews, Hyperdrive, and isolated Neon database have been cleaned up."
    );
  }
};

const isCurrentHead = async (number: number | undefined) => {
  if (number === undefined) {
    const response = await github("commits/main");

    const main = Schema.decodeUnknownSync(
      Schema.Struct({ sha: Schema.String })
    )(await response.json());

    if (main.sha !== settings.commit) {
      console.log("Skipping superseded main commit.");

      return false;
    }
  } else {
    const pr = await prState(number);

    const hasHeadBranch =
      pr?.head.repo?.full_name === settings.repository &&
      (await hasBranch(pr.head.ref));

    if (
      !pr ||
      !canDeployPreview(pr, settings.repository, settings.commit, hasHeadBranch)
    ) {
      console.log(`Skipping stale or closed preview pr-${number}.`);

      return false;
    }
  }

  return true;
};

const deploy = async (stage: string) => {
  const number = previewNumber(stage);

  if (stage !== "production" && number === undefined) {
    throw new Error("Unsupported deployment stage.");
  }

  if (!/^[0-9a-f]{40}$/u.test(settings.commit)) {
    throw new Error("DEPLOYMENT_SHA must be the checked-out commit.");
  }

  if (!(await isCurrentHead(number))) {
    return;
  }

  await alchemy(["deploy", "--stage", stage, "--yes"]);

  const output = Schema.decodeUnknownSync(Outputs)(
    JSON.parse(
      await alchemy(
        ["state", "read", `Recount/${stage}/output`, "--backend", "cloudflare"],
        true
      )
    )
  );

  const api = output.backendWorker.url;
  const web = output.web.url;

  const expectedWeb =
    number === undefined
      ? "https://app.recount.dev"
      : previewOrigin(stage, settings.subdomain, workerNames.web);

  const expectedApi =
    number === undefined
      ? "https://client-api.recount.dev"
      : previewOrigin(stage, settings.subdomain, workerNames.api);

  if (web !== expectedWeb || api !== expectedApi) {
    throw new Error("Worker URLs do not match configured deployment origins.");
  }

  if (number !== undefined) {
    const pr = await prState(number);

    const hasHeadBranch =
      pr?.head.repo?.full_name === settings.repository &&
      (await hasBranch(pr.head.ref));

    if (shouldCleanPreview(pr, hasHeadBranch)) {
      await cleanup(stage);

      return;
    }

    if (!pr || pr.head.sha !== settings.commit) {
      console.log("Preview superseded; next queued deployment will update it.");

      return;
    }
  }

  await smoke(api, web);
  await writeOutput("api_url", api);
  await writeOutput("web_url", web);

  if (number !== undefined) {
    await updateComment(
      number,
      `Preview ready for \`${settings.commit}\`.\n\n[Open Recount](${web}) · [API health](${api}/health)`
    );
  }

  if (settings.summary) {
    await appendFile(
      settings.summary,
      `Deployed \`${settings.commit}\`: [Recount](${web}) · [API](${api}/health)\n`
    );
  }
};

const discover = async () => {
  const listing = await alchemy(
    ["state", "list", "Recount", "--backend", "cloudflare"],
    true
  );

  const stages = [];

  for (const path of listing.split(/\r?\n/u)) {
    const stage = /^Recount\/(?<stage>pr-[1-9][0-9]*)\/$/u.exec(path.trim())
      ?.groups?.stage;

    if (stage !== undefined && previewNumber(stage) !== undefined) {
      const number = previewNumber(stage);

      if (number === undefined) {
        continue;
      }

      const pr = await prState(number);

      const hasHeadBranch =
        pr?.head.repo?.full_name === settings.repository &&
        (await hasBranch(pr.head.ref));

      if (shouldCleanPreview(pr, hasHeadBranch)) {
        stages.push(stage);
      }
    }
  }

  await writeOutput("stages", JSON.stringify([...new Set(stages)]));
};

try {
  const [operation, stage] = process.argv.slice(2);

  if (operation === "deploy" && stage !== undefined) {
    await deploy(stage);
  } else if (operation === "cleanup" && stage !== undefined) {
    await cleanup(stage);
  } else if (operation === "discover") {
    await discover();
  } else {
    throw new Error("Use deploy <stage>, cleanup pr-<number>, or discover.");
  }
} catch {
  console.error(
    "Release automation failed. Check the preceding Alchemy output and deployment configuration; response bodies and secrets are not logged."
  );
  process.exitCode = 1;
}
