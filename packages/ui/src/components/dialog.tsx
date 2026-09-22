import { Dialog as DialogPrimitive } from "@base-ui/react/dialog";
import * as stylex from "@stylexjs/stylex";

import type { BaseProps } from "#/base-props.ts";

import {
  boxShadowVars,
  colorVars,
  fontSizeVars,
  fontWeightVars,
  radiusVars,
  spacingVars,
  zIndexVars,
} from "../tokens.stylex.ts";
import { Button } from "./button.tsx";
import { Icons } from "./icons.tsx";

const styles = stylex.create({
  backdrop: {
    inset: "0px",
    backdropFilter: "blur(1px)",
    backgroundColor: "rgb(7 11 18 / 0.4)",
    isolation: "isolate",
    position: "fixed",
    zIndex: zIndexVars.popover,
  },
  popup: {
    borderColor: colorVars.border,
    borderRadius: radiusVars.lg,
    borderStyle: "solid",
    borderWidth: 1,
    backgroundColor: colorVars.popover,
    boxShadow: boxShadowVars.lg,
    color: colorVars.popoverForeground,
    display: "flex",
    flexDirection: "column",
    position: "fixed",
    translate: "-50% -50%",
    zIndex: zIndexVars.popover,
    left: "50%",
    maxHeight: "calc(100vh - 32px)",
    maxWidth: "min(480px, calc(100vw - 32px))",
    minWidth: 320,
    top: "50%",
  },
  title: {
    margin: 0,
    fontSize: fontSizeVars.md,
    fontWeight: fontWeightVars.semibold,
    lineHeight: 1.4,
  },
  description: {
    color: colorVars.mutedForeground,
    fontSize: fontSizeVars.sm,
  },
  header: {
    paddingBlock: spacingVars[3],
    paddingInline: spacingVars[4],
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
    paddingBlock: spacingVars[2],
    paddingInline: spacingVars[4],
    display: "flex",
    flexDirection: "column",
    flexGrow: 1,
    overflowY: "auto",
  },
  footer: {
    gap: spacingVars[2],
    paddingBlock: spacingVars[3],
    paddingInline: spacingVars[4],
    alignItems: "center",
    display: "flex",
    flexShrink: 0,
    justifyContent: "flex-end",
  },
});

export const DialogCreateHandle = DialogPrimitive.createHandle;

type DialogProps<Payload> = BaseProps<DialogPrimitive.Root.Props<Payload>> & {
  children?: DialogPrimitive.Root.Props<Payload>["children"];
};

export function Dialog<Payload>(props: DialogProps<Payload>) {
  return <DialogPrimitive.Root {...props} />;
}

interface DialogTriggerProps extends BaseProps<DialogPrimitive.Trigger.Props> {
  children?: React.ReactNode;
}

export function DialogTrigger(props: DialogTriggerProps) {
  return <DialogPrimitive.Trigger {...props} />;
}

interface DialogCloseProps extends BaseProps<DialogPrimitive.Close.Props> {
  children?: React.ReactNode;
}

export function DialogClose(props: DialogCloseProps) {
  return <DialogPrimitive.Close {...props} />;
}

interface DialogTitleProps extends BaseProps<DialogPrimitive.Title.Props> {
  children?: React.ReactNode;
}

export function DialogTitle(props: DialogTitleProps) {
  return <DialogPrimitive.Title {...props} {...stylex.props(styles.title)} />;
}

interface DialogDescriptionProps extends BaseProps<DialogPrimitive.Description.Props> {
  children?: React.ReactNode;
}

export function DialogDescription(props: DialogDescriptionProps) {
  return (
    <DialogPrimitive.Description
      {...props}
      {...stylex.props(styles.description)}
    />
  );
}

interface DialogContentProps {
  children?: React.ReactNode;
}

export function DialogContent({ children }: DialogContentProps) {
  return (
    <DialogPrimitive.Portal>
      <DialogPrimitive.Backdrop {...stylex.props(styles.backdrop)} />
      <DialogPrimitive.Popup {...stylex.props(styles.popup)}>
        {children}
      </DialogPrimitive.Popup>
    </DialogPrimitive.Portal>
  );
}

interface DialogHeaderProps extends BaseProps<React.ComponentProps<"div">> {
  children?: React.ReactNode;
}

export function DialogHeader({ children, ...props }: DialogHeaderProps) {
  return (
    <div {...props} {...stylex.props(styles.header)}>
      <div {...stylex.props(styles.headerContainer)}>{children}</div>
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

interface DialogBodyProps extends BaseProps<React.ComponentProps<"div">> {
  children?: React.ReactNode;
}

export function DialogBody(props: DialogBodyProps) {
  return <div {...props} {...stylex.props(styles.body)} />;
}

interface DialogFooterProps extends BaseProps<React.ComponentProps<"div">> {
  children?: React.ReactNode;
}

export function DialogFooter(props: DialogFooterProps) {
  return <div {...props} {...stylex.props(styles.footer)} />;
}

export { Dialog as DialogPrimitive } from "@base-ui/react/dialog";
