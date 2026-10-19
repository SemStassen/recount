import { CompletedTimeEntry } from "@recount/domain/time-tracking";
import { TimeEntryId } from "@recount/kernel";
import { DateTime, Duration, Predicate, Result, Schema } from "effect";
import { createCallbackLogic, setup } from "xstate";
import type { SnapshotFrom } from "xstate";

import { changedValues } from "#lib/utils/changed-values.ts";
import { zonedDayBounds } from "#lib/utils/date-time.ts";

import { proposeCalendarInterval } from "../calendar/calendar-interaction.ts";
import type { CalendarPointerSession } from "../calendar/calendar-pointer-session.ts";
import {
  TimeEntryDraft,
  TimeEntryWrite,
  timeEntryFieldsSchema,
  timeEntryPreview,
} from "./time-entry-editor-state.ts";
import { createTimeEntryWriteWorker } from "./time-entry-write-worker.ts";
import type { TimeEntryWriter } from "./time-entry-write-worker.ts";

const Hit = Schema.Struct({
  instant: Schema.DateTimeUtc,
  floor: Schema.DateTimeUtc,
  nearest: Schema.DateTimeUtc,
});

const Intent = Schema.Struct({
  mode: Schema.Literals(["create", "move", "start", "stop"]),
  original: Schema.Struct({
    startedAt: Schema.DateTimeUtc,
    stoppedAt: Schema.DateTimeUtc,
  }),
  anchor: Schema.DateTimeUtc,
  rangeStart: Schema.DateTimeUtc,
  rangeEnd: Schema.DateTimeUtc,
});

// A native DOM resource is private, ephemeral actor input, never persisted state.
const PointerSession = Schema.declare<CalendarPointerSession>(
  (input): input is CalendarPointerSession =>
    Predicate.hasProperty(input, "id") &&
    Predicate.isString(input.id) &&
    Predicate.hasProperty(input, "subscribe") &&
    Predicate.isFunction(input.subscribe) &&
    Predicate.hasProperty(input, "startAutoscroll") &&
    Predicate.isFunction(input.startAutoscroll) &&
    Predicate.hasProperty(input, "cancel") &&
    Predicate.isFunction(input.cancel) &&
    Predicate.hasProperty(input, "stop") &&
    Predicate.isFunction(input.stop)
);

const Gesture = Schema.Struct({
  session: PointerSession,
  proposal: TimeEntryDraft,
  intent: Intent,
});

// Draft, gesture proposal, and accepted submission have independent lifetimes.
// A gesture never edits the draft; its proposal is committed only on release.
const EditorContext = Schema.Struct({
  draft: Schema.NullOr(TimeEntryDraft),
  gesture: Schema.NullOr(Gesture),
  submission: Schema.NullOr(TimeEntryWrite),
  validationError: Schema.NullOr(Schema.String),
  writeError: Schema.NullOr(Schema.String),
});

type EditorContext = typeof EditorContext.Type;

const pointerEvents = createCallbackLogic({
  schemas: { input: Schema.toStandardSchemaV1(PointerSession) },
  run: ({ input, sendBack }) =>
    input.subscribe(sendBack, () => {
      sendBack({ type: "gestureCancelled", gestureId: input.id });
    }),
});

const autoscroll = createCallbackLogic({
  schemas: { input: Schema.toStandardSchemaV1(PointerSession) },
  run: ({ input }) => input.startAutoscroll(),
});

const emptyDraft = {
  draft: null,
  submission: null,
  validationError: null,
  writeError: null,
};

function openDraft(draft: TimeEntryDraft) {
  return { ...emptyDraft, draft };
}

const GesturePress = Schema.Struct({
  session: PointerSession,
  entryId: Schema.NullOr(Schema.String),
  entry: Schema.NullOr(CompletedTimeEntry),
  draftId: TimeEntryId,
  zone: Schema.TimeZone,
  hit: Hit,
  mode: Intent.fields.mode,
  rangeStart: Schema.DateTimeUtc,
  rangeEnd: Schema.DateTimeUtc,
});

export type CalendarGesturePress = typeof GesturePress.Type;

const FieldChange = Schema.Union([
  Schema.Struct({
    field: Schema.Literals(["startedAt", "stoppedAt"]),
    value: Schema.Finite,
  }),
  Schema.Struct({
    field: Schema.Literals(["projectId", "activityId"]),
    value: Schema.NullOr(Schema.String),
  }),
]);

export type TimeEntryFieldChange = typeof FieldChange.Type;

export function createTimeEntryEditorMachine(write: TimeEntryWriter) {
  const writeWorker = createTimeEntryWriteWorker(write);

  return setup({
    schemas: {
      context: Schema.toStandardSchemaV1(EditorContext),
      events: {
        createOpened: Schema.toStandardSchemaV1(
          Schema.Struct({
            id: TimeEntryId,
            day: Schema.DateTimeZoned,
            values: Schema.optional(TimeEntryDraft.fields.values),
          })
        ),
        entryOpened: Schema.toStandardSchemaV1(
          Schema.Struct({
            entry: CompletedTimeEntry,
            zone: Schema.TimeZone,
          })
        ),
        editorClosed: Schema.toStandardSchemaV1(Schema.Struct({})),
        fieldChanged: Schema.toStandardSchemaV1(FieldChange),
        gesturePressed: Schema.toStandardSchemaV1(GesturePress),
        gestureCommitted: Schema.toStandardSchemaV1(
          Schema.Struct({ draft: TimeEntryDraft })
        ),
        dragStarted: Schema.toStandardSchemaV1(
          Schema.Struct({ gestureId: Schema.String })
        ),
        pointerMoved: Schema.toStandardSchemaV1(
          Schema.Struct({ gestureId: Schema.String, hit: Hit })
        ),
        pointerReleased: Schema.toStandardSchemaV1(
          Schema.Struct({
            gestureId: Schema.String,
            hit: Schema.NullOr(Hit),
            isActive: Schema.Boolean,
          })
        ),
        gestureCancelled: Schema.toStandardSchemaV1(
          Schema.Struct({ gestureId: Schema.String })
        ),
        submitClicked: Schema.toStandardSchemaV1(
          Schema.Struct({ requestId: Schema.String })
        ),
        deleteClicked: Schema.toStandardSchemaV1(
          Schema.Struct({ requestId: Schema.String })
        ),
        writeSucceeded: Schema.toStandardSchemaV1(
          Schema.Struct({ requestId: Schema.String })
        ),
        writeFailed: Schema.toStandardSchemaV1(
          Schema.Struct({
            requestId: Schema.String,
            kind: Schema.Literals(["save", "delete"]),
          })
        ),
      },
    },
    actors: { writeWorker, pointerEvents, autoscroll },
    actions: {
      reportWriteFailure: (_args: {
        readonly event: { readonly kind: "save" | "delete" };
      }) => {
        // React supplies the notification action through machine.provide.
      },
    },
  }).createMachine({
    id: "timeEntryEditor",
    type: "parallel",
    context: () => ({ ...emptyDraft, gesture: null }),
    on: {
      // Rejected presses must also release any supplied native handle.
      gesturePressed: ({ event }, enq) => {
        enq(() => {
          event.session.stop();
        });
      },
    },
    states: {
      draft: {
        initial: "closed",
        on: {
          writeSucceeded: ({ context, event, children }, enq) => {
            enq.stop(children[event.requestId]);

            return context.submission?.requestId === event.requestId
              ? { target: ".closed", context: emptyDraft }
              : {};
          },
          writeFailed: (args, enq) => {
            const { context, event, children } = args;
            enq.stop(children[event.requestId]);
            enq(args.actions.reportWriteFailure, args);

            return context.submission?.requestId === event.requestId
              ? {
                  target: ".editing",
                  context: {
                    submission: null,
                    writeError:
                      event.kind === "save"
                        ? "Couldn't save time entry"
                        : "Couldn't delete time entry",
                  },
                }
              : {};
          },
          createOpened: ({ event }) => {
            const { start } = zonedDayBounds(event.day);

            return {
              target: ".editing",
              context: openDraft({
                id: event.id,
                entry: null,
                zone: event.day.zone,
                values: event.values ?? {
                  startedAt: start.epochMilliseconds,
                  stoppedAt: DateTime.addDuration(start, Duration.minutes(15))
                    .epochMilliseconds,
                  projectId: null,
                  activityId: null,
                },
              }),
            };
          },
          entryOpened: ({ context, event }) => {
            if (context.draft?.id === event.entry.id) {
              // Clicking the same saved entry preserves its draft and pending write.
              return {};
            }

            const { entry } = event;

            return {
              target: ".editing",
              context: openDraft({
                id: entry.id,
                entry,
                zone: event.zone,
                values: {
                  startedAt: entry.startedAt.epochMilliseconds,
                  stoppedAt: entry.stoppedAt.epochMilliseconds,
                  projectId: entry.projectId,
                  activityId: entry.activityId,
                },
              }),
            };
          },
          editorClosed: () => ({
            target: ".closed",
            context: emptyDraft,
          }),
          gestureCommitted: ({ event }) => ({
            target: ".editing",
            context: openDraft(event.draft),
          }),
        },
        states: {
          closed: {},
          editing: {
            on: {
              fieldChanged: ({ context, event }) => {
                if (!context.draft || context.gesture) {
                  return {};
                }

                const values = {
                  ...context.draft.values,
                  [event.field]: event.value,
                };

                if (event.field === "startedAt") {
                  values.stoppedAt =
                    event.value +
                    context.draft.values.stoppedAt -
                    context.draft.values.startedAt;
                }

                return {
                  context: {
                    draft: { ...context.draft, values },
                    validationError: null,
                    writeError: null,
                  },
                };
              },
              submitClicked: ({ context, event, actors }, enq) => {
                if (!context.draft || context.gesture) {
                  return {};
                }

                const { draft } = context;

                const decoded = Schema.decodeResult(timeEntryFieldsSchema)(
                  draft.values
                );

                if (Result.isFailure(decoded)) {
                  return {
                    context: {
                      validationError: decoded.failure.message,
                    },
                  };
                }

                if (
                  draft.entry &&
                  Object.keys(changedValues(draft.entry, decoded.success))
                    .length === 0
                ) {
                  return {
                    target: "closed",
                    context: emptyDraft,
                  };
                }

                const submission: TimeEntryWrite = {
                  kind: "save",
                  requestId: event.requestId,
                  draft,
                };

                enq.spawn(actors.writeWorker, {
                  id: event.requestId,
                  input: submission,
                });

                return {
                  target: "saving",
                  context: { submission, writeError: null },
                };
              },
              deleteClicked: ({ context, event, actors }, enq) => {
                if (!context.draft?.entry || context.gesture) {
                  return {};
                }

                const submission: TimeEntryWrite = {
                  kind: "delete",
                  requestId: event.requestId,
                  draft: context.draft,
                };

                enq.spawn(actors.writeWorker, {
                  id: event.requestId,
                  input: submission,
                });

                return {
                  target: "deleting",
                  context: { submission, writeError: null },
                };
              },
            },
          },
          saving: {},
          deleting: {},
        },
      },
      gesture: {
        initial: "idle",
        states: {
          idle: {
            on: {
              gesturePressed: ({ context, event }, enq) => {
                if (context.submission) {
                  enq(() => {
                    event.session.stop();
                  });

                  return {};
                }

                return {
                  target: "tracking",
                  context: {
                    gesture: beginGesture(context.draft, event),
                  },
                };
              },
            },
          },
          tracking: {
            exit: ({ context }, enq) => {
              // Release the session on every exit, including externally supplied handles.
              const session = context.gesture?.session;
              enq(() => session?.stop());
            },
            invoke: {
              src: "pointerEvents",
              input: ({ context }) => gestureSession(context),
            },
            initial: "pressed",
            on: {
              createOpened: { target: "idle", context: { gesture: null } },
              entryOpened: { target: "idle", context: { gesture: null } },
              editorClosed: { target: "idle", context: { gesture: null } },
              gestureCancelled: ({ context, event }) =>
                context.gesture?.session.id === event.gestureId
                  ? { target: "idle", context: { gesture: null } }
                  : {},
              pointerReleased: ({ context, event }, enq) => {
                if (context.gesture?.session.id !== event.gestureId) {
                  return {};
                }

                if (event.isActive && event.hit) {
                  enq.raise({
                    type: "gestureCommitted",
                    draft: propose(context.gesture, event.hit),
                  });
                }

                return { target: "idle", context: { gesture: null } };
              },
            },
            states: {
              pressed: {
                on: {
                  dragStarted: ({ context, event }) =>
                    context.gesture?.session.id === event.gestureId
                      ? { target: "dragging" }
                      : {},
                },
              },
              dragging: {
                invoke: {
                  src: "autoscroll",
                  input: ({ context }) => gestureSession(context),
                },
                on: {
                  pointerMoved: ({ context, event }) =>
                    context.gesture?.session.id === event.gestureId
                      ? {
                          context: {
                            gesture: {
                              ...context.gesture,
                              proposal: propose(context.gesture, event.hit),
                            },
                          },
                        }
                      : {},
                },
              },
            },
          },
        },
      },
    },
  });
}

export type TimeEntryEditorSnapshot = SnapshotFrom<
  ReturnType<typeof createTimeEntryEditorMachine>
>;

export type TimeEntryEditorMessage = Parameters<
  TimeEntryEditorSnapshot["can"]
>[0];

function gestureSession(context: EditorContext): CalendarPointerSession {
  if (!context.gesture) {
    throw new Error("Missing calendar pointer session");
  }

  return context.gesture.session;
}

function beginGesture(
  draft: TimeEntryDraft | null,
  event: CalendarGesturePress
): typeof Gesture.Type {
  const current = draft?.id === event.entryId ? draft : null;

  const original = current
    ? {
        startedAt: DateTime.makeUnsafe(current.values.startedAt),
        stoppedAt: DateTime.makeUnsafe(current.values.stoppedAt),
      }
    : (event.entry ?? {
        startedAt: event.hit.floor,
        stoppedAt: event.hit.floor,
      });

  return {
    session: event.session,
    proposal:
      event.mode !== "create" && current
        ? current
        : {
            id: event.entry?.id ?? event.draftId,
            entry: event.entry,
            zone: event.zone,
            values: {
              startedAt: original.startedAt.epochMilliseconds,
              stoppedAt: original.stoppedAt.epochMilliseconds,
              projectId: event.entry?.projectId ?? null,
              activityId: event.entry?.activityId ?? null,
            },
          },
    intent: {
      mode: event.mode,
      original,
      anchor: event.hit.instant,
      rangeStart: event.rangeStart,
      rangeEnd: event.rangeEnd,
    },
  };
}

function propose(
  gesture: typeof Gesture.Type,
  hit: typeof Hit.Type
): TimeEntryDraft {
  const interval = proposeCalendarInterval(gesture.intent, hit);

  return {
    ...gesture.proposal,
    values: {
      ...gesture.proposal.values,
      startedAt: interval.startedAt.epochMilliseconds,
      stoppedAt: interval.stoppedAt.epochMilliseconds,
    },
  };
}

/** React consumes a view, without interpreting machine states or owning lifecycle policy. */
export function selectTimeEntryEditorView(snapshot: TimeEntryEditorSnapshot) {
  const { draft, gesture, submission, validationError, writeError } =
    snapshot.context;

  const isDragging = snapshot.matches({ gesture: { tracking: "dragging" } });
  const visible = isDragging ? (gesture?.proposal ?? draft) : draft;

  return {
    canGesture: snapshot.matches({ gesture: "idle" }) && submission === null,
    isBusy: snapshot.matches({ gesture: "tracking" }) || submission !== null,
    isSaving: snapshot.matches({ draft: "saving" }),
    isDeleting: snapshot.matches({ draft: "deleting" }),
    selection: draft ? visible : null,
    preview: timeEntryPreview(visible),
    validationError,
    writeError,
  };
}
