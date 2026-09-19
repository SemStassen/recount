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
} from "./../tokens.stylex.ts";
import { Button } from "./button.tsx";
import { Icons } from "./icons.tsx";

const styles = stylex.create({
  backdrop: {
    position: "fixed",
    inset: "0px",
    isolation: "isolate",
    zIndex: zIndexVars.popover,
    backgroundColor: `color-mix(in srgb, black 10%, transparent)`,
  },
  popup: {
    position: "fixed",
    top: "50%",
    left: "50%",
    translate: "-50% -50%",
    zIndex: zIndexVars.popover,
    backgroundColor: colorVars.background,
    borderRadius: radiusVars.xl,
    boxShadow: boxShadowVars.lg,
    borderStyle: "solid",
    borderWidth: "0.5px",
    borderColor: colorVars.border,
  },
  title: {
    fontSize: fontSizeVars.md,
    fontWeight: fontWeightVars.medium,
  },
  header: {
    display: "flex",
    flexShrink: 0,
    padding: spacingVars[3],
  },
  headerContainer: {
    display: "flex",
    alignItems: "center",
    flexGrow: 1,
  },
  body: {
    display: "flex",
    flexDirection: "column",
    flexGrow: 1,
    paddingBlock: spacingVars[1],
    paddingInline: spacingVars[3],
    overflowY: "auto",
  },
  footer: {
    display: "flex",
    flexShrink: 0,
    padding: spacingVars[3],
    gap: spacingVars[3],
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
  return <DialogPrimitive.Description {...props} />;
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

export { Combobox as ComboboxPrimitive } from "@base-ui/react/combobox";
