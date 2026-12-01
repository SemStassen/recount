import { Autocomplete as AutocompletePrimitive } from "@base-ui/react/autocomplete";
import { Dialog as DialogPrimitive } from "@base-ui/react/dialog";
import * as stylex from "@stylexjs/stylex";

import type { BaseProps } from "#base-props.ts";

import {
  $boxShadow,
  $color,
  $controlHeight,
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
  pageBadge: {
    borderRadius: $radius.sm,
    borderWidth: 0,
    gap: $spacing[1],
    paddingBlock: $spacing[1],
    paddingInline: $spacing[2],
    alignItems: "center",
    backgroundColor: {
      default: $color.muted,
      ":hover": $color.accent,
    },
    color: $color.foreground,
    cursor: "pointer",
    display: "inline-flex",
    flexShrink: 0,
    fontSize: $fontSize.xs,
    fontWeight: $fontWeight.medium,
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
  shortcutSeparator: {
    color: $color.mutedForeground,
    fontSize: $fontSize.xs,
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
  readonly label: string;
  readonly items: Groups;
};

export function CommandMenuContent<Groups extends CommandMenuGroups>({
  label,
  ...props
}: CommandMenuContentProps<Groups>) {
  return (
    <DialogPrimitive.Portal>
      <DialogPrimitive.Backdrop {...stylex.props(styles.backdrop)} />
      <DialogPrimitive.Popup aria-label={label} {...stylex.props(styles.popup)}>
        <AutocompletePrimitive.Root
          open={true}
          inline={true}
          autoHighlight="always"
          keepHighlight={true}
          {...props}
        />
      </DialogPrimitive.Popup>
    </DialogPrimitive.Portal>
  );
}

type CommandMenuInputProps = BaseProps<AutocompletePrimitive.Input.Props>;

export function CommandMenuInput({
  children,
  ...props
}: CommandMenuInputProps) {
  return (
    <AutocompletePrimitive.InputGroup {...stylex.props(styles.search)}>
      <span {...stylex.props(styles.searchIcon)}>
        <Icons.Search />
      </span>
      {children}
      <AutocompletePrimitive.Input render={<InputGroupInput />} {...props} />
    </AutocompletePrimitive.InputGroup>
  );
}

type CommandMenuPageBadgeProps = BaseProps<
  Omit<React.ComponentProps<"button">, "type">
>;

export function CommandMenuPageBadge({
  children,
  onMouseDown,
  ...props
}: CommandMenuPageBadgeProps) {
  return (
    <button
      type="button"
      onMouseDown={(event) => {
        event.preventDefault();
        onMouseDown?.(event);
      }}
      {...props}
      {...stylex.props(styles.pageBadge)}
    >
      <Icons.ArrowLeft aria-hidden="true" />
      {children}
    </button>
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

export function CommandMenuItemIcon(props: CommandMenuItemIconProps) {
  return <span {...props} {...stylex.props(styles.itemIcon)} />;
}

type CommandMenuItemLabelProps = BaseProps<React.ComponentProps<"span">>;

export function CommandMenuItemLabel(props: CommandMenuItemLabelProps) {
  return <span {...props} {...stylex.props(styles.itemLabel)} />;
}

type CommandMenuItemDetailProps = BaseProps<React.ComponentProps<"span">>;

export function CommandMenuItemDetail(props: CommandMenuItemDetailProps) {
  return <span {...props} {...stylex.props(styles.itemDetail)} />;
}

type CommandMenuShortcutProps = BaseProps<React.ComponentProps<"span">>;

export function CommandMenuShortcut(props: CommandMenuShortcutProps) {
  return <span {...props} {...stylex.props(styles.shortcut)} />;
}

type CommandMenuShortcutSeparatorProps = BaseProps<
  React.ComponentProps<"span">
>;

export function CommandMenuShortcutSeparator(
  props: CommandMenuShortcutSeparatorProps
) {
  return (
    <span
      aria-hidden={true}
      {...props}
      {...stylex.props(styles.shortcutSeparator)}
    />
  );
}
