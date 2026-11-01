import type { SyncCommand } from "@recount/domain/sync";
import { useToastManager } from "@recount/ui/toast";
import { Equal, Exit, Option, Predicate, Schema } from "effect";
import { useEffect, useEffectEvent, useRef } from "react";

import { useAppForm } from "#components/app-form.tsx";
import { failureMessage } from "#lib/failure-message.ts";
import type {
  FailureMessages,
  PartialFailureMessages,
} from "#lib/failure-message.ts";
import { changedValues } from "#lib/utils/changed-values.ts";
import type { PushCommandFailure } from "#sync/command-outbox.ts";
import { usePushCommand } from "#sync/use-push-command.ts";

interface UseCommitFormOptions<
  T extends object,
  E extends object,
  Command extends SyncCommand,
  M extends PartialFailureMessages<PushCommandFailure<Command>>,
> {
  readonly formId: string;
  /** The editable fields. Each field commits on its own, as a Patch with only that field. */
  readonly schema: Schema.Codec<T, E>;
  /** The committed values. A field that the user does not edit follows them. */
  readonly value: T;
  readonly toCommand: (patch: Partial<T>) => Command;
  /** For a value that a query refresh does not reach, such as route context. */
  readonly onCommitted?: () => void;
  readonly failureTitle: string;
  readonly failureMessages: FailureMessages<PushCommandFailure<Command>, M>;
}

/**
 * A form without a save button. A field commits its owner's Command when it loses focus, when the
 * user presses Enter, or when the form unmounts. A choice control commits when the user chooses.
 * Escape puts back the committed value. An invalid value stays in the field with its error, and a
 * failed commit keeps the edit, so the user can correct it.
 */
export function useCommitForm<
  T extends object,
  E extends object,
  Command extends SyncCommand,
  const M extends PartialFailureMessages<PushCommandFailure<Command>>,
>({
  formId,
  schema,
  value,
  toCommand,
  onCommitted,
  failureTitle,
  failureMessages,
}: UseCommitFormOptions<T, E, Command, M>) {
  const toastManager = useToastManager();
  const pushCommand = usePushCommand();

  const committed = Schema.encodeSync(schema)(value);

  // The last value that each field pushed, so a blur without a new edit does not push it again.
  const pending = useRef(new Map<string, unknown>());

  const isFieldName = (name: string): name is keyof T & keyof E & string =>
    Object.hasOwn(committed, name);

  const commitField = async (name: keyof T & keyof E & string) => {
    const draft = form.state.values[name];

    if (Equal.equals(pending.current.get(name), draft)) {
      return;
    }

    // The other fields keep their committed values, so only this field's draft is validated.
    const decoded = Option.getOrUndefined(
      Schema.decodeUnknownOption(schema)({ ...committed, [name]: draft })
    );

    if (decoded === undefined) {
      return;
    }

    const patch = changedValues(value, decoded);

    if (Object.keys(patch).length === 0) {
      return;
    }

    pending.current.set(name, draft);

    const exit = await pushCommand(toCommand(patch));

    if (Exit.isSuccess(exit)) {
      onCommitted?.();

      return;
    }

    pending.current.delete(name);

    toastManager.add({
      type: "error",
      title: failureTitle,
      description: failureMessage(exit.cause, failureMessages),
    });
  };

  const form = useAppForm({
    formId,
    defaultValues: committed,
    validators: {
      onBlur: Schema.toStandardSchemaV1(schema),
    },
    listeners: {
      onBlur: ({ fieldApi }) => {
        const name: unknown = fieldApi.name;

        if (Predicate.isString(name) && isFieldName(name)) {
          void commitField(name);
        }
      },
    },
  });

  // A field without an edit follows the committed value, also after another device changed it.
  // A field with an edit keeps it: the user's commit is the later write.
  const previous = useRef(committed);

  useEffect(() => {
    for (const name of Object.keys(committed)) {
      if (!isFieldName(name)) {
        continue;
      }

      const draft = form.state.values[name];

      if (
        !Equal.equals(committed[name], previous.current[name]) &&
        Equal.equals(draft, previous.current[name])
      ) {
        // The form's default values are the committed values.
        form.resetField(name);
      }

      if (Equal.equals(form.state.values[name], committed[name])) {
        pending.current.delete(name);
      }
    }

    previous.current = committed;
  });

  // Leaving the page does not blur the focused field, so its edit commits here.
  const commitAll = useEffectEvent(() => {
    for (const name of Object.keys(committed)) {
      if (isFieldName(name)) {
        void commitField(name);
      }
    }
  });

  useEffect(
    () => () => {
      commitAll();
    },
    []
  );

  return form;
}
