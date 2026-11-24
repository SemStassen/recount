import { ActivityId } from "@recount/kernel";
import { createFileRoute, notFound } from "@tanstack/react-router";
import { Effect, Option, Schema } from "effect";
import { AtomRegistry } from "effect/reactivity";

import { getActivityQuery } from "#atoms/activity.ts";
import { appAtomRegistry } from "#atoms/app-atom-registry.ts";
import { ActivityDetailPage } from "#features/activity/activity-detail-page.tsx";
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
  loader: async ({ context: { workspaceId }, params }) => {
    const activity = await appRuntime.runPromise(
      AtomRegistry.getResult(
        appAtomRegistry,
        getActivityQuery(workspaceId, { activityId: params.activityId })
      ).pipe(
        Effect.catchTag("activity/ActivityNotFoundError", () =>
          Effect.succeed(null)
        )
      )
    );

    if (activity === null) {
      throw notFound();
    }

    return { activity };
  },
  component: ActivityDetailPage,
});
