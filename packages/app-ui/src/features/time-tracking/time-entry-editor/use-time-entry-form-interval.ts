import { useEffect, useEffectEvent } from "react";

export interface TimeEntryFormInterval {
  readonly startedAt: number;
  readonly stoppedAt: number;
}

interface IntervalForm {
  readonly state: { readonly values: TimeEntryFormInterval };
  readonly setFieldValue: (
    field: "startedAt" | "stoppedAt",
    value: number
  ) => void;
}

/** Apply calendar edits without echoing them back through form-change listeners. */
export function useTimeEntryFormInterval(
  form: IntervalForm,
  interval: TimeEntryFormInterval | undefined,
  onSyncingChange: (isSyncing: boolean) => void
) {
  const syncInterval = useEffectEvent((next: TimeEntryFormInterval) => {
    onSyncingChange(true);

    try {
      if (form.state.values.startedAt !== next.startedAt) {
        // The start field listener also updates its duration baseline.
        form.setFieldValue("startedAt", next.startedAt);
      }

      if (form.state.values.stoppedAt !== next.stoppedAt) {
        form.setFieldValue("stoppedAt", next.stoppedAt);
      }
    } finally {
      onSyncingChange(false);
    }
  });

  useEffect(() => {
    if (interval) {
      syncInterval(interval);
    }
  }, [interval]);
}
