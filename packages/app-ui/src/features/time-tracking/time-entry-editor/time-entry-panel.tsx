import { Button } from "@recount/ui/button";
import { Form } from "@recount/ui/form";
import { Icons } from "@recount/ui/icons";
import { Menu, MenuContent, MenuItem, MenuTrigger } from "@recount/ui/menu";
import { motionTransitions } from "@recount/ui/motion";
import {
  $color,
  $fontSize,
  $fontWeight,
  $spacing,
} from "@recount/ui/tokens.stylex";
import * as stylex from "@stylexjs/stylex";
import { DateTime } from "effect";
import { AnimatePresence, motion } from "motion/react";

import { TimeEntryFormFields } from "./time-entry-form-fields.tsx";
import { TimeEntryHistory } from "./time-entry-history.tsx";
import type { TimeEntryEditor } from "./use-time-entry-editor.ts";

interface TimeEntryPanelProps {
  readonly form: TimeEntryEditor["form"];
  readonly selection: TimeEntryEditor["selection"];
  readonly onClose: () => void;
  readonly onDelete: () => Promise<void>;
}

export function TimeEntryPanel({
  form,
  selection,
  onClose,
  onDelete,
}: TimeEntryPanelProps) {
  const submitLabel = selection?.entry
    ? "Update time entry"
    : "Create time entry";

  return (
    <AnimatePresence initial={false}>
      {selection && (
        <motion.div
          key="time-entry-panel"
          initial={{ width: 0 }}
          animate={{ width: "auto" }}
          exit={{ width: 0 }}
          transition={motionTransitions.standard}
          {...stylex.props(styles.shell)}
        >
          <div {...stylex.props(styles.root)}>
            <div {...stylex.props(styles.header)}>
              <h2 {...stylex.props(styles.heading)}>
                {selection.entry ? "Update time entry" : "New time entry"}
              </h2>
              <Menu>
                <MenuTrigger
                  render={
                    <Button variant="ghost">
                      <Icons.DotsVertical />
                    </Button>
                  }
                />
                <MenuContent>
                  <MenuItem onClick={onClose}>
                    <Icons.Close />
                    Close
                  </MenuItem>
                  {selection.entry && (
                    <MenuItem
                      onClick={() => {
                        void onDelete();
                      }}
                    >
                      <Icons.Delete /> Delete
                    </MenuItem>
                  )}
                </MenuContent>
              </Menu>
            </div>
            <Form
              onSubmit={(event) => {
                event.preventDefault();
                void form.handleSubmit();
              }}
            >
              <form.Subscribe selector={(state) => state.values.startedAt}>
                {(startedAt) => (
                  <TimeEntryFormFields
                    form={form}
                    selectedDayZoned={DateTime.setZone(
                      DateTime.makeUnsafe(startedAt),
                      selection.zone
                    )}
                  />
                )}
              </form.Subscribe>
              <form.Subscribe selector={(state) => state.isSubmitting}>
                {(isSubmitting) => (
                  <Button type="submit" disabled={isSubmitting}>
                    {isSubmitting ? "Saving…" : submitLabel}
                  </Button>
                )}
              </form.Subscribe>
            </Form>
            {selection.entry && (
              <TimeEntryHistory
                timeEntryId={selection.entry.id}
                zone={selection.zone}
              />
            )}
          </div>
        </motion.div>
      )}
    </AnimatePresence>
  );
}

const styles = stylex.create({
  shell: {
    overflow: "hidden",
    display: "flex",
    flexShrink: 0,
  },
  root: {
    padding: $spacing[4],
    borderInlineStartColor: $color.border,
    borderInlineStartStyle: "solid",
    borderInlineStartWidth: 1,
    flexShrink: 0,
    overflowY: "auto",
    width: 360,
  },
  header: {
    display: "flex",
    justifyContent: "space-between",
  },
  heading: {
    fontSize: $fontSize.xl,
    fontWeight: $fontWeight.medium,
  },
});
