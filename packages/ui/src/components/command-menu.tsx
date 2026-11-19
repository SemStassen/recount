import { Autocomplete as AutocompletePrimitive } from "@base-ui/react/autocomplete";
import { Dialog as DialogPrimitive } from "@base-ui/react/dialog";
import * as stylex from "@stylexjs/stylex";
import { Fragment } from "react";

import type { BaseProps } from "#base-props.ts";

import {
  $boxShadow,
  $color,
  $controlHeight,
  $fontFamily,
  $fontSize,
  $fontWeight,
  $radius,
  $spacing,
  $zIndex,
} from "../tokens.stylex.ts";
import { Icons } from "./icons.tsx";
import { InputGroupInput } from "./input-group.tsx";

const styles = stylex.create({
  backdrop: {
    inset: "0px",
    backgroundColor: $color.backdrop,
    position: "fixed",
    zIndex: $zIndex.overlay,
  },
  popup: {
    borderColor: $color.border,
    borderRadius: $radius.lg,
    borderStyle: "solid",
    borderWidth: 1,
    overflow: "hidden",
    backgroundColor: $color.popover,
    boxShadow: $boxShadow.lg,
    color: $color.popoverForeground,
    display: "flex",
    flexDirection: "column",
    position: "fixed",
    translate: "-50% 0",
    zIndex: $zIndex.overlay,
    left: "50%",
    maxHeight: "min(480px, calc(100dvh - 32px))",
    top: "min(15dvh, 120px)",
    width: "min(600px, calc(100vw - 32px))",
  },
  search: {
    gap: $spacing[2],
    paddingInline: $spacing[3],
    alignItems: "center",
    color: $color.foreground,
    display: "flex",
    flexShrink: 0,
    fontSize: $fontSize.md,
    borderBottomColor: $color.border,
    borderBottomStyle: "solid",
    borderBottomWidth: 1,
    height: $controlHeight.xl,
  },
  searchIcon: {
    color: $color.mutedForeground,
    display: "flex",
  },
  list: {
    padding: $spacing[1],
    scrollPaddingBlock: $spacing[1],
    minHeight: 0,
    overflowY: "auto",
  },
  groupLabel: {
    paddingBlock: $spacing[1.5],
    paddingInline: $spacing[2],
    color: $color.mutedForeground,
    fontSize: $fontSize.xs,
    fontWeight: $fontWeight.medium,
  },
  item: {
    borderRadius: $radius.md,
    gap: $spacing[2],
    paddingInline: $spacing[2],
    alignItems: "center",
    backgroundColor: {
      "[data-highlighted]": $color.accent,
      default: "transparent",
    },
    cursor: "default",
    display: "flex",
    fontSize: $fontSize.sm,
    minHeight: $controlHeight.md,
  },
  itemIcon: {
    alignItems: "center",
    color: $color.mutedForeground,
    display: "flex",
    flexShrink: 0,
    justifyContent: "center",
    width: 20,
  },
  itemLabel: {
    overflow: "hidden",
    flexGrow: 1,
    textOverflow: "ellipsis",
    whiteSpace: "nowrap",
  },
  itemDetail: {
    color: $color.mutedForeground,
    flexShrink: 0,
    fontSize: $fontSize.xs,
  },
  shortcut: {
    gap: $spacing[1],
    alignItems: "center",
    display: "flex",
    flexShrink: 0,
  },
  shortcutThen: {
    color: $color.mutedForeground,
    fontSize: $fontSize.xs,
  },
  key: {
    borderColor: $color.border,
    borderRadius: $radius.sm,
    borderStyle: "solid",
    borderWidth: 1,
    paddingInline: $spacing[1],
    alignItems: "center",
    color: $color.mutedForeground,
    display: "inline-flex",
    fontFamily: $fontFamily.monospace,
    fontSize: $fontSize.xs,
    justifyContent: "center",
    height: 20,
    minWidth: 20,
  },
  empty: {
    padding: $spacing[4],
    color: $color.mutedForeground,
    fontSize: $fontSize.sm,
  },
});

type CommandMenuProps = BaseProps<DialogPrimitive.Root.Props>;

export function CommandMenu(props: CommandMenuProps) {
  return <DialogPrimitive.Root {...props} />;
}

type CommandMenuGroups = ReadonlyArray<{
  readonly items: ReadonlyArray<unknown>;
}>;

type CommandMenuContentProps<Groups extends CommandMenuGroups> = BaseProps<
  Omit<
    AutocompletePrimitive.Root.Props<Groups[number]["items"][number]>,
    "items"
  >
> & {
  /** The dialog's accessible name. */
  readonly label: string;
  /** Items come in groups, each rendered with `CommandMenuGroup`. */
  readonly items: Groups;
};

/**
 * The dialog popup with its search list. The list is always open and inline, and the first
 * match stays highlighted, so Enter runs it.
 */
export function CommandMenuContent<Groups extends CommandMenuGroups>({
  label,
  ...props
}: CommandMenuContentProps<Groups>) {
  return (
    <DialogPrimitive.Portal>
      <DialogPrimitive.Backdrop {...stylex.props(styles.backdrop)} />
      <DialogPrimitive.Popup aria-label={label} {...stylex.props(styles.popup)}>
        <AutocompletePrimitive.Root
          open
          inline
          autoHighlight="always"
          keepHighlight
          {...props}
        />
      </DialogPrimitive.Popup>
    </DialogPrimitive.Portal>
  );
}

type CommandMenuInputProps = BaseProps<
  Omit<AutocompletePrimitive.Input.Props, "children">
>;

export function CommandMenuInput(props: CommandMenuInputProps) {
  return (
    <AutocompletePrimitive.InputGroup {...stylex.props(styles.search)}>
      <span {...stylex.props(styles.searchIcon)}>
        <Icons.Search />
      </span>
      <AutocompletePrimitive.Input render={<InputGroupInput />} {...props} />
    </AutocompletePrimitive.InputGroup>
  );
}

type CommandMenuEmptyProps = BaseProps<AutocompletePrimitive.Empty.Props>;

export function CommandMenuEmpty({
  children,
  ...props
}: CommandMenuEmptyProps) {
  return (
    <AutocompletePrimitive.Empty {...props}>
      <div {...stylex.props(styles.empty)}>{children}</div>
    </AutocompletePrimitive.Empty>
  );
}

type CommandMenuListProps = BaseProps<AutocompletePrimitive.List.Props>;

export function CommandMenuList(props: CommandMenuListProps) {
  return (
    <AutocompletePrimitive.List {...props} {...stylex.props(styles.list)} />
  );
}

type CommandMenuGroupProps = BaseProps<AutocompletePrimitive.Group.Props>;

export function CommandMenuGroup(props: CommandMenuGroupProps) {
  return <AutocompletePrimitive.Group {...props} />;
}

type CommandMenuGroupLabelProps =
  BaseProps<AutocompletePrimitive.GroupLabel.Props>;

export function CommandMenuGroupLabel(props: CommandMenuGroupLabelProps) {
  return (
    <AutocompletePrimitive.GroupLabel
      {...props}
      {...stylex.props(styles.groupLabel)}
    />
  );
}

export const CommandMenuCollection = AutocompletePrimitive.Collection;

type CommandMenuItemProps = BaseProps<AutocompletePrimitive.Item.Props>;

export function CommandMenuItem(props: CommandMenuItemProps) {
  return (
    <AutocompletePrimitive.Item {...props} {...stylex.props(styles.item)} />
  );
}

type CommandMenuItemIconProps = BaseProps<React.ComponentProps<"span">>;

/** Gives every item's icon the same width, so labels line up. */
export function CommandMenuItemIcon(props: CommandMenuItemIconProps) {
  return <span {...props} {...stylex.props(styles.itemIcon)} />;
}

type CommandMenuItemLabelProps = BaseProps<React.ComponentProps<"span">>;

export function CommandMenuItemLabel(props: CommandMenuItemLabelProps) {
  return <span {...props} {...stylex.props(styles.itemLabel)} />;
}

type CommandMenuItemDetailProps = BaseProps<React.ComponentProps<"span">>;

/** Muted text after the label, such as a state. */
export function CommandMenuItemDetail(props: CommandMenuItemDetailProps) {
  return <span {...props} {...stylex.props(styles.itemDetail)} />;
}

interface CommandMenuShortcutProps {
  /** The keys of each step, as `formatForDisplay(hotkey, { parts: true })` returns them for a sequence. */
  readonly steps: ReadonlyArray<ReadonlyArray<string>>;
  readonly label: string;
}

/** A shortcut's keys. Steps of a sequence, such as G then P, are pressed one after another. */
export function CommandMenuShortcut({
  steps,
  label,
}: CommandMenuShortcutProps) {
  return (
    <span aria-label={label} {...stylex.props(styles.shortcut)}>
      {steps.map((keys, step) => (
        // oxlint-disable-next-line react/no-array-index-key -- A shortcut's steps are fixed and can repeat, such as G then G; position is their identity.
        <Fragment key={step}>
          {step > 0 && (
            <span aria-hidden {...stylex.props(styles.shortcutThen)}>
              then
            </span>
          )}
          {keys.map((key) => (
            <kbd key={key} aria-hidden {...stylex.props(styles.key)}>
              {key}
            </kbd>
          ))}
        </Fragment>
      ))}
    </span>
  );
}
