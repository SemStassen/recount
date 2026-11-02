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
import { AnimatePresence, motion } from "motion/react";

import { TimeEntryFormFields } from "./time-entry-form-fields.tsx";
import type { TimeEntryEditor } from "./use-time-entry-editor.ts";

interface TimeEntryPanelProps {
  readonly editor: TimeEntryEditor;
}

/** The open draft's fields. The panel is the only editor caller that edits the form directly. */
export function TimeEntryPanel({ editor }: TimeEntryPanelProps) {
  const { form, selection } = editor;

  const submitLabel =
    selection?.entry == null ? "Create time entry" : "Update time entry";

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
                {selection.entry == null
                  ? "New time entry"
                  : "Update time entry"}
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
                  <MenuItem onClick={editor.handleClose}>
                    <Icons.Close />
                    Close
                  </MenuItem>
                  {selection.entry && (
                    <MenuItem
                      onClick={() => {
                        void editor.handleDelete();
                      }}
                    >
                      <Icons.Delete /> Delete
                    </MenuItem>
                  )}
                  {selection.suggestion && (
                    <MenuItem
                      onClick={() => {
                        void editor.handleDismissSuggestion();
                      }}
                    >
                      <Icons.Close /> Dismiss suggestion
                    </MenuItem>
                  )}
                </MenuContent>
              </Menu>
            </div>
            <Form
              onSubmit={(event) => {
                event.preventDefault();
                void editor.handleSave();
              }}
            >
              <TimeEntryFormFields form={form} zone={selection.zone} />
              <form.Subscribe selector={(state) => state.isSubmitting}>
                {(isSubmitting) => (
                  <Button type="submit" disabled={isSubmitting}>
                    {isSubmitting ? "Saving…" : submitLabel}
                  </Button>
                )}
              </form.Subscribe>
            </Form>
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
