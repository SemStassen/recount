import { Schema } from "effect";
import { createAsyncLogic, setup } from "xstate";

import { TimeEntryWrite } from "./time-entry-editor-state.ts";

export type TimeEntryWriter = (
  request: TimeEntryWrite,
  signal: AbortSignal
) => Promise<void>;

export function createTimeEntryWriteWorker(write: TimeEntryWriter) {
  const writeEntry = createAsyncLogic({
    schemas: { input: Schema.toStandardSchemaV1(TimeEntryWrite) },
    run: async ({ input, signal }) => {
      await write(input, signal);
    },
  });

  return setup({
    schemas: {
      input: Schema.toStandardSchemaV1(TimeEntryWrite),
      context: Schema.toStandardSchemaV1(TimeEntryWrite),
    },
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
}
