import {
  ArchiveActivityCommand,
  UnarchiveActivityCommand,
  CreateActivityCommand,
  DeleteActivityCommand,
  UpdateActivityCommand,
  Activity,
  ActivityOperations,
  ActivityName,
  ActivityPatch,
} from "@recount/modules/activity";
import { ActivityRpcs } from "@recount/protocol/rpc/v1";
import { ActivityNotFoundError } from "@recount/protocol/rpc/v1/errors";
import { ActivityQueries } from "@recount/runtime-server/modules/activity";
import { Effect, Schema, SchemaIssue } from "effect";
import { HttpApiError } from "effect/http-api";

import { withWorkspaceExecution } from "./with-workspace-execution.ts";

export const ActivitiesRpcHandlersLayer = ActivityRpcs.toLayer({
  "v1/activity/create": withWorkspaceExecution(
    Effect.fn("Rpc.Activity.create")(
      function* (payload) {
        const activityOperations = yield* ActivityOperations;

        const command = yield* CreateActivityCommand.makeEffect({
          ...payload,
          name: yield* Schema.decodeEffect(ActivityName)(payload.name),
        });

        return yield* activityOperations.create(Activity.make(command));
      },
      Effect.catchIf(SchemaIssue.isIssue, () =>
        Effect.fail(new HttpApiError.BadRequest())
      ),
      Effect.catchTags({
        SchemaError: () => Effect.fail(new HttpApiError.BadRequest()),
        "transaction/TransactionError": () =>
          Effect.fail(new HttpApiError.InternalServerError()),
        "repository/Unexpected": () =>
          Effect.fail(new HttpApiError.InternalServerError()),
      })
    )
  ),
  "v1/activity/update": withWorkspaceExecution(
    Effect.fn("Rpc.Activity.update")(
      function* (payload) {
        const activityOperations = yield* ActivityOperations;

        const command = yield* UpdateActivityCommand.makeEffect({
          ...payload,
          patch: yield* Schema.decodeEffect(ActivityPatch)(payload.patch),
        });

        return yield* activityOperations.update(command.id, command.patch);
      },
      Effect.catchIf(SchemaIssue.isIssue, () =>
        Effect.fail(new HttpApiError.BadRequest())
      ),
      Effect.catchTags({
        SchemaError: () => Effect.fail(new HttpApiError.BadRequest()),
        "activity/ActivityNotFoundError": () =>
          Effect.fail(new ActivityNotFoundError()),
        "transaction/TransactionError": () =>
          Effect.fail(new HttpApiError.InternalServerError()),
        "repository/Unexpected": () =>
          Effect.fail(new HttpApiError.InternalServerError()),
      })
    )
  ),
  "v1/activity/archive": withWorkspaceExecution(
    Effect.fn("Rpc.Activity.archive")(
      function* (payload) {
        const activityOperations = yield* ActivityOperations;
        const command = yield* ArchiveActivityCommand.makeEffect(payload);

        return yield* activityOperations.archive(command.id);
      },
      Effect.catchIf(SchemaIssue.isIssue, () =>
        Effect.fail(new HttpApiError.BadRequest())
      ),
      Effect.catchTags({
        "activity/ActivityNotFoundError": () =>
          Effect.fail(new ActivityNotFoundError()),
        "transaction/TransactionError": () =>
          Effect.fail(new HttpApiError.InternalServerError()),
        "repository/Unexpected": () =>
          Effect.fail(new HttpApiError.InternalServerError()),
      })
    )
  ),
  "v1/activity/unarchive": withWorkspaceExecution(
    Effect.fn("Rpc.Activity.unarchive")(
      function* (payload) {
        const activityOperations = yield* ActivityOperations;
        const command = yield* UnarchiveActivityCommand.makeEffect(payload);

        return yield* activityOperations.unarchive(command.id);
      },
      Effect.catchIf(SchemaIssue.isIssue, () =>
        Effect.fail(new HttpApiError.BadRequest())
      ),
      Effect.catchTags({
        "activity/ActivityNotFoundError": () =>
          Effect.fail(new ActivityNotFoundError()),
        "transaction/TransactionError": () =>
          Effect.fail(new HttpApiError.InternalServerError()),
        "repository/Unexpected": () =>
          Effect.fail(new HttpApiError.InternalServerError()),
      })
    )
  ),
  "v1/activity/delete": withWorkspaceExecution(
    Effect.fn("Rpc.Activity.delete")(
      function* (payload) {
        const activityOperations = yield* ActivityOperations;
        const command = yield* DeleteActivityCommand.makeEffect(payload);

        return yield* activityOperations.delete(command.id);
      },
      Effect.catchIf(SchemaIssue.isIssue, () =>
        Effect.fail(new HttpApiError.BadRequest())
      ),
      Effect.catchTags({
        "activity/ActivityNotFoundError": () =>
          Effect.fail(new ActivityNotFoundError()),
        "transaction/TransactionError": () =>
          Effect.fail(new HttpApiError.InternalServerError()),
        "repository/Unexpected": () =>
          Effect.fail(new HttpApiError.InternalServerError()),
      })
    )
  ),
  "v1/activity/get": withWorkspaceExecution(
    Effect.fn("Rpc.Activity.get")(
      function* (payload) {
        const activityQueries = yield* ActivityQueries;

        return yield* activityQueries.getById(payload.id);
      },
      Effect.catchTags({
        "activity/ActivityNotFoundError": () =>
          Effect.fail(new ActivityNotFoundError()),
        "repository/Unexpected": () =>
          Effect.fail(new HttpApiError.InternalServerError()),
      })
    )
  ),
  "v1/activity/list": withWorkspaceExecution(
    Effect.fn("Rpc.Activity.list")(
      function* () {
        const activityQueries = yield* ActivityQueries;

        return yield* activityQueries.list;
      },
      Effect.catchTags({
        "repository/Unexpected": () =>
          Effect.fail(new HttpApiError.InternalServerError()),
      })
    )
  ),
});
