import { Dialog as DialogPrimitive } from "@base-ui/react/dialog";
import * as stylex from "@stylexjs/stylex";
import { HotkeysProvider } from "@tanstack/react-hotkeys";
import { useId } from "react";

import type { BaseProps } from "#base-props.ts";

import {
  $boxShadow,
  $color,
  $fontSize,
  $fontWeight,
  $radius,
  $spacing,
  $zIndex,
} from "../tokens.stylex.ts";
import { Button } from "./button.tsx";
import { Icons } from "./icons.tsx";

export { Dialog as DialogPrimitive } from "@base-ui/react/dialog";

export const dialogStyles = stylex.create({
  backdrop: {
    inset: "0px",
    backdropFilter: "blur(1px)",
    backgroundColor: $color.backdrop,
    position: "fixed",
    zIndex: $zIndex.overlay,
  },
  popup: {
    borderColor: $color.border,
    borderRadius: $radius.lg,
    borderStyle: "solid",
    borderWidth: 1,
    backgroundColor: $color.popover,
    boxShadow: $boxShadow.lg,
    color: $color.popoverForeground,
    display: "flex",
    flexDirection: "column",
    position: "fixed",
    translate: "-50% -50%",
    zIndex: $zIndex.overlay,
    left: "50%",
    maxHeight: "calc(100vh - 32px)",
    top: "50%",
    width: "min(512px, calc(100vw - 32px))",
  },
  title: {
    fontSize: $fontSize.md,
    fontWeight: $fontWeight.semibold,
  },
  description: {
    color: $color.mutedForeground,
    fontSize: $fontSize.sm,
  },
  header: {
    paddingBlock: $spacing[3],
    paddingInline: $spacing[4],
    alignItems: "center",
    display: "flex",
    flexShrink: 0,
  },
  headerContainer: {
    alignItems: "center",
    display: "flex",
    flexGrow: 1,
  },
  body: {
    paddingBlock: $spacing[2],
    paddingInline: $spacing[4],
    display: "flex",
    flexDirection: "column",
    flexGrow: 1,
    overflowY: "auto",
  },
  footer: {
    gap: $spacing[2],
    paddingBlock: $spacing[3],
    paddingInline: $spacing[4],
    alignItems: "center",
    display: "flex",
    flexShrink: 0,
    justifyContent: "flex-end",
  },
});

export const createDialogHandle = DialogPrimitive.createHandle;

type DialogProps<Payload> = BaseProps<DialogPrimitive.Root.Props<Payload>>;

export function Dialog<Payload>(props: DialogProps<Payload>) {
  return <DialogPrimitive.Root {...props} />;
}

type DialogTriggerProps = BaseProps<DialogPrimitive.Trigger.Props>;

export function DialogTrigger(props: DialogTriggerProps) {
  return <DialogPrimitive.Trigger {...props} />;
}

type DialogCloseProps = BaseProps<DialogPrimitive.Close.Props>;

export function DialogClose(props: DialogCloseProps) {
  return <DialogPrimitive.Close {...props} />;
}

type DialogTitleProps = BaseProps<DialogPrimitive.Title.Props>;

export function DialogTitle(props: DialogTitleProps) {
  return (
    <DialogPrimitive.Title {...props} {...stylex.props(dialogStyles.title)} />
  );
}

type DialogDescriptionProps = BaseProps<DialogPrimitive.Description.Props>;

export function DialogDescription(props: DialogDescriptionProps) {
  return (
    <DialogPrimitive.Description
      {...props}
      {...stylex.props(dialogStyles.description)}
    />
  );
}

interface DialogContentProps {
  children?: React.ReactNode;
}

export function DialogContent({ children }: DialogContentProps) {
  const scope = useId();

  return (
    <DialogPrimitive.Portal>
      <DialogPrimitive.Backdrop {...stylex.props(dialogStyles.backdrop)} />
      <DialogPrimitive.Popup {...stylex.props(dialogStyles.popup)}>
        <HotkeysProvider scope={scope} exclusive>
          {children}
        </HotkeysProvider>
      </DialogPrimitive.Popup>
    </DialogPrimitive.Portal>
  );
}

type DialogHeaderProps = BaseProps<React.ComponentProps<"div">>;

export function DialogHeader({ children, ...props }: DialogHeaderProps) {
  return (
    <div {...props} {...stylex.props(dialogStyles.header)}>
      <div {...stylex.props(dialogStyles.headerContainer)}>{children}</div>
      <DialogClose
        aria-label="Close dialog"
        render={
          <Button variant="ghost" size="icon-sm">
            <Icons.Close />
          </Button>
        }
      />
    </div>
  );
}

type DialogBodyProps = BaseProps<React.ComponentProps<"div">>;

export function DialogBody(props: DialogBodyProps) {
  return <div {...props} {...stylex.props(dialogStyles.body)} />;
}

type DialogFooterProps = BaseProps<React.ComponentProps<"div">>;

export function DialogFooter(props: DialogFooterProps) {
  return <div {...props} {...stylex.props(dialogStyles.footer)} />;
}
