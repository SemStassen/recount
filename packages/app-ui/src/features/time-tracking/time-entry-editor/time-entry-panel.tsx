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

import { TimeEntryFormFields } from "./time-entry-form-fields.tsx";
import type { TimeEntryEditor } from "./use-time-entry-editor.ts";

interface TimeEntryPanelProps {
  readonly editor: TimeEntryEditor;
}

export function TimeEntryPanel({ editor }: TimeEntryPanelProps) {
  const { selection } = editor;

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
            <MenuItem onClick={editor.handleClose}>
              <Icons.Close />
              Close
            </MenuItem>
            {selection.entry && (
              <MenuItem
                disabled={editor.isBusy}
                onClick={() => {
                  editor.handleDelete();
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
          editor.handleSubmit();
        }}
      >
        <TimeEntryFormFields
          values={selection.values}
          zone={selection.zone}
          isDisabled={editor.isBusy}
          onChange={editor.handleFieldChange}
        />
        {editor.isDeleting ? <output>Deleting time entry…</output> : null}
        {editor.validationError === null ? null : (
          <p role="alert">{editor.validationError}</p>
        )}
        {editor.writeError === null ? null : (
          <p role="alert">{editor.writeError}</p>
        )}
        <Button
          type="submit"
          disabled={editor.isBusy}
          aria-busy={editor.isSaving}
        >
          {editor.isSaving ? "Saving…" : submitLabel}
        </Button>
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
