import { CompletedTimeEntry } from "@recount/domain/time-tracking";
import type { WorkspaceId } from "@recount/kernel";
import { WORKSPACE_ID_HEADER } from "@recount/protocol/workspace";
import { Context, Effect, Layer, Schema } from "effect";
import { Reactivity } from "effect/reactivity";

import { timeTrackingReactivityKeys } from "#atoms/reactivity-keys.ts";
import { changedValues } from "#lib/utils/changed-values.ts";
import { AppRpcClient } from "#runtime/rpc-client.ts";

import { timeEntryFieldsSchema } from "./time-entry-editor-state.ts";
import type { TimeEntryWrite } from "./time-entry-editor-state.ts";

export class TimeEntryEditorWriteError extends Schema.TaggedError<TimeEntryEditorWriteError>()(
  "TimeEntryEditorWriteError",
  {}
) {}

export class TimeEntryEditorOperations extends Context.Service<
  TimeEntryEditorOperations,
  {
    readonly write: (
      request: TimeEntryWrite
    ) => Effect.Effect<void, TimeEntryEditorWriteError>;
  }
>()("@recount/app-ui/TimeEntryEditorOperations") {}

/**
 * Use the atom runtime's client and reactivity service, preserving query invalidation.
 * AtomRpc.mutation caches one Atom.fn per RPC tag; another write interrupts its
 * previous call. Independent workers therefore call the client directly rather
 * than sharing that mutation state or introducing separate query registries.
 */
export const timeEntryEditorOperationsLayer = (workspaceId: WorkspaceId) =>
  Layer.effect(
    TimeEntryEditorOperations,
    Effect.gen(function* () {
      const client = yield* AppRpcClient;
      const reactivity = yield* Reactivity.Reactivity;
      const options = { headers: { [WORKSPACE_ID_HEADER]: workspaceId } };

      const write = Effect.fn("TimeEntryEditorOperations.write")(
        function* (request: TimeEntryWrite) {
          const { draft } = request;

          if (request.kind === "delete") {
            yield* client(
              "v1/time-tracking/delete-time-entry",
              { id: draft.id },
              options
            );

            return;
          }

          const values = yield* Schema.decodeEffect(timeEntryFieldsSchema)(
            draft.values
          );

          const saved = draft.entry
            ? yield* client(
                "v1/time-tracking/update-time-entry",
                { id: draft.id, patch: changedValues(draft.entry, values) },
                options
              )
            : yield* client(
                "v1/time-tracking/create-time-entry",
                values,
                options
              );

          yield* Schema.decodeEffect(CompletedTimeEntry)(saved);
        },
        (effect) =>
          reactivity.mutation(timeTrackingReactivityKeys(workspaceId), effect),
        Effect.mapError(() => new TimeEntryEditorWriteError())
      );

      return TimeEntryEditorOperations.of({ write });
    })
  );
