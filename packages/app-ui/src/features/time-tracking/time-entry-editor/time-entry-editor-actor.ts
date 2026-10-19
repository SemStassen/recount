import { createEffectActor } from "@xstate/effect";
import type { EffectActor } from "@xstate/effect";
import { Context, Effect, Layer } from "effect";

import { timeEntryEditorMachine } from "./time-entry-editor-machine.ts";

export class TimeEntryEditorActor extends Context.Service<
  TimeEntryEditorActor,
  EffectActor<typeof timeEntryEditorMachine>
>()("@recount/app-ui/TimeEntryEditorActor") {
  static readonly layer = (onWriteFailure: (kind: "save" | "delete") => void) =>
    Layer.effect(
      TimeEntryEditorActor,
      createEffectActor(
        timeEntryEditorMachine.provide({
          actions: {
            reportWriteFailure: ({ event }) =>
              Effect.sync(() => {
                onWriteFailure(event.kind);
              }),
          },
        })
      )
    );
}
