import {
  ArchiveActivityCommand,
  UnarchiveActivityCommand,
  CreateActivityCommand,
  DeleteActivityCommand,
  UpdateActivityCommand,
  ActivityCommandHandlers,
  ActivityName,
  ActivityPatch,
} from "@recount/modules/activity";
import { ActivityRpcs } from "@recount/protocol/rpc/v1";
import { ActivityNotFoundError } from "@recount/protocol/rpc/v1/errors";
import { ActivityQueries } from "@recount/runtime-server/modules/activity";
import { Effect, Schema, SchemaIssue } from "effect";
import { HttpApiError } from "effect/unstable/httpapi";

import { withWorkspaceExecution } from "./with-workspace-execution.ts";

export const ActivitiesRpcHandlersLayer = ActivityRpcs.toLayer({
  "v1/activity/create": withWorkspaceExecution(
    Effect.fn("Rpc.Activity.create")(
      function* (payload) {
        const commandHandlers = yield* ActivityCommandHandlers;

        const command = yield* CreateActivityCommand.makeEffect({
          ...payload,
          name: yield* Schema.decodeEffect(ActivityName)(payload.name),
        });

        return yield* commandHandlers.create(command);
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
        const commandHandlers = yield* ActivityCommandHandlers;

        const command = yield* UpdateActivityCommand.makeEffect({
          ...payload,
          patch: yield* Schema.decodeEffect(ActivityPatch)(payload.patch),
        });

        return yield* commandHandlers.update(command);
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
        const commandHandlers = yield* ActivityCommandHandlers;
        const command = yield* ArchiveActivityCommand.makeEffect(payload);

        return yield* commandHandlers.archive(command);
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
        const commandHandlers = yield* ActivityCommandHandlers;
        const command = yield* UnarchiveActivityCommand.makeEffect(payload);

        return yield* commandHandlers.unarchive(command);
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
        const commandHandlers = yield* ActivityCommandHandlers;
        const command = yield* DeleteActivityCommand.makeEffect(payload);

        return yield* commandHandlers.delete(command);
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
        const queries = yield* ActivityQueries;

        return yield* queries.get(payload.id);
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
        const queries = yield* ActivityQueries;

        return yield* queries.list();
      },
      Effect.catchTags({
        "repository/Unexpected": () =>
          Effect.fail(new HttpApiError.InternalServerError()),
      })
    )
  ),
});
