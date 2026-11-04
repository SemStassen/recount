import { ActivityId } from "@recount/kernel";
import { createFileRoute, notFound, redirect } from "@tanstack/react-router";
import { Effect, Option, Schema } from "effect";
import { AtomRegistry } from "effect/reactivity";

import { getActivityQuery } from "#atoms/activities.ts";
import { appAtomRegistry } from "#atoms/registry.ts";
import { ActivityDetailPage } from "#features/activities/activity-detail-page.tsx";
import { hasWorkspacePermission } from "#lib/workspace-permission.ts";
import { appRuntime } from "#runtime/runtime.ts";

export const Route = createFileRoute(
  "/_authenticated/_profileComplete/_workspace/$workspaceSlug/_app/activities/$activityId/"
)({
  params: {
    parse: (params) =>
      Schema.decodeOption(Schema.Struct({ activityId: ActivityId }))(
        params
      ).pipe(Option.getOrThrowWith(() => notFound())),
  },
  beforeLoad: async ({ context: { workspaceId }, params }) => {
    const isAllowed = await hasWorkspacePermission(
      workspaceId,
      "manageCatalog"
    );

    if (!isAllowed) {
      /* oxlint-disable-next-line typescript/only-throw-error -- TanStack Router redirects are intentionally thrown. */
      throw redirect({
        to: "/$workspaceSlug/activities",
        params,
        replace: true,
      });
    }
  },
  loader: async ({ context: { workspaceId }, params }) => {
    const activity = await appRuntime.runPromise(
      AtomRegistry.getResult(
        appAtomRegistry,
        getActivityQuery(workspaceId, { id: params.activityId })
      ).pipe(
        Effect.catchTag("rpc/v1/ActivityNotFoundError", () =>
          Effect.succeed(null)
        )
      )
    );

    if (activity === null) {
      /* oxlint-disable-next-line typescript/only-throw-error -- TanStack Router notFound is intentionally thrown. */
      throw notFound();
    }

    return { activity };
  },
  component: ActivityDetailPage,
});
