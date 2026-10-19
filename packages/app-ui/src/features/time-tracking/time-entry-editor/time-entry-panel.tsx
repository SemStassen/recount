import { Button } from "@recount/ui/button";
import { Form } from "@recount/ui/form";
import { Icons } from "@recount/ui/icons";
import { Menu, MenuContent, MenuItem, MenuTrigger } from "@recount/ui/menu";
import {
  $color,
  $fontSize,
  $fontWeight,
  $spacing,
} from "@recount/ui/tokens.stylex";
import * as stylex from "@stylexjs/stylex";
import { DateTime } from "effect";

import { TimeEntryFormFields } from "./time-entry-form-fields.tsx";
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
  if (!selection) {
    return null;
  }

  const submitLabel = selection.entry
    ? "Update time entry"
    : "Create time entry";

  return (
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
    </div>
  );
}

const styles = stylex.create({
  root: {
    padding: $spacing[4],
    flexShrink: 0,
    borderLeftColor: $color.border,
    borderLeftStyle: "solid",
    borderLeftWidth: 1,
    overflowY: "auto",
    width: "360px",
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
