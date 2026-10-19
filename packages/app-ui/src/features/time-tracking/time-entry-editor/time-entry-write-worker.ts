import { createEffectLogic, setupEffect } from "@xstate/effect";
import { Effect } from "effect";

import { TimeEntryEditorOperations } from "./time-entry-editor-operations.ts";
import { TimeEntryWrite } from "./time-entry-editor-state.ts";

const writeEntry = createEffectLogic({
  schemas: { input: TimeEntryWrite },
  effect: ({ input }) =>
    Effect.gen(function* () {
      const operations = yield* TimeEntryEditorOperations;
      yield* operations.write(input);
    }),
});

export const writeWorker = setupEffect({
  schemas: { input: TimeEntryWrite, context: TimeEntryWrite },
  actors: { writeEntry },
}).createMachine({
  context: ({ input }) => input,
  initial: "writing",
  states: {
    writing: {
      invoke: {
        src: "writeEntry",
        input: ({ context }) => context,
        onDone: ({ context, parent }, enq) => {
          enq.sendTo(parent, {
            type: "writeSucceeded",
            requestId: context.requestId,
          });

          return { target: "finished" };
        },
        onError: ({ context, parent }, enq) => {
          enq.sendTo(parent, {
            type: "writeFailed",
            requestId: context.requestId,
            kind: context.kind,
          });

          return { target: "finished" };
        },
      },
    },
    finished: { type: "final" },
  },
});
