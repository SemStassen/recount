import { useEffect, useEffectEvent } from "react";

import type { TimeEntryEditorInterval } from "./time-entry-editor-interval.ts";

interface IntervalForm {
  readonly state: { readonly values: TimeEntryEditorInterval };
  readonly setFieldValue: (
    field: "startedAt" | "stoppedAt",
    value: number
  ) => void;
}

/** Apply calendar edits without echoing them back through form-change listeners. */
export function useTimeEntryFormInterval(
  form: IntervalForm,
  interval: TimeEntryEditorInterval | undefined,
  onSyncingChange: (isSyncing: boolean) => void
) {
  const syncInterval = useEffectEvent((next: TimeEntryEditorInterval) => {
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
