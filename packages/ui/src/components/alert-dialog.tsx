import { AlertDialog as AlertDialogPrimitive } from "@base-ui/react/alert-dialog";
import * as stylex from "@stylexjs/stylex";

import type { BasePropsWithChildren } from "#/base-props.ts";

import {
  boxShadowVars,
  colorVars,
  fontSizeVars,
  fontWeightVars,
  radiusVars,
  spacingVars,
  zIndexVars,
} from "../tokens.stylex.ts";

const styles = stylex.create({
  backdrop: {
    inset: 0,
    backdropFilter: "blur(1px)",
    backgroundColor: "rgb(7 11 18 / 0.4)",
    position: "fixed",
    zIndex: zIndexVars.popover,
  },
  popup: {
    padding: spacingVars[4],
    borderColor: colorVars.border,
    borderRadius: radiusVars.lg,
    borderStyle: "solid",
    borderWidth: 1,
    backgroundColor: colorVars.popover,
    boxShadow: boxShadowVars.lg,
    color: colorVars.popoverForeground,
    position: "fixed",
    translate: "-50% -50%",
    zIndex: zIndexVars.popover,
    left: "50%",
    maxWidth: "min(420px, calc(100vw - 32px))",
    top: "50%",
    width: "100%",
  },
  title: {
    margin: 0,
    fontSize: fontSizeVars.md,
    fontWeight: fontWeightVars.semibold,
  },
  description: {
    marginBlock: spacingVars[2],
    color: colorVars.mutedForeground,
    fontSize: fontSizeVars.sm,
    lineHeight: 1.5,
  },
});

export function AlertDialog(
  props: BasePropsWithChildren<AlertDialogPrimitive.Root.Props>
) {
  return <AlertDialogPrimitive.Root {...props} />;
}

export function AlertDialogTrigger(
  props: BasePropsWithChildren<AlertDialogPrimitive.Trigger.Props>
) {
  return <AlertDialogPrimitive.Trigger {...props} />;
}

export function AlertDialogClose(
  props: BasePropsWithChildren<AlertDialogPrimitive.Close.Props>
) {
  return <AlertDialogPrimitive.Close {...props} />;
}

export function AlertDialogTitle(
  props: BasePropsWithChildren<AlertDialogPrimitive.Title.Props>
) {
  return (
    <AlertDialogPrimitive.Title {...props} {...stylex.props(styles.title)} />
  );
}

export function AlertDialogDescription(
  props: BasePropsWithChildren<AlertDialogPrimitive.Description.Props>
) {
  return (
    <AlertDialogPrimitive.Description
      {...props}
      {...stylex.props(styles.description)}
    />
  );
}

export function AlertDialogContent({
  children,
}: {
  children?: React.ReactNode;
}) {
  return (
    <AlertDialogPrimitive.Portal>
      <AlertDialogPrimitive.Backdrop {...stylex.props(styles.backdrop)} />
      <AlertDialogPrimitive.Popup {...stylex.props(styles.popup)}>
        {children}
      </AlertDialogPrimitive.Popup>
    </AlertDialogPrimitive.Portal>
  );
}

export { AlertDialog as AlertDialogPrimitive } from "@base-ui/react/alert-dialog";
