import type { ToastObject } from "@base-ui/react/toast";
import { Toast as ToastPrimitive } from "@base-ui/react/toast";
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

const styles = stylex.create({
  viewport: {
    gap: spacingVars[2],
    display: "flex",
    flexDirection: "column",
    position: "fixed",
    zIndex: zIndexVars.toast,
    bottom: spacingVars[4],
    right: spacingVars[4],
    width: "min(380px, calc(100vw - 32px))",
  },
  root: {
    padding: spacingVars[3],
    borderColor: colorVars.border,
    borderRadius: radiusVars.lg,
    borderStyle: "solid",
    borderWidth: 1,
    backgroundColor: colorVars.popover,
    boxShadow: boxShadowVars.md,
    color: colorVars.popoverForeground,
  },
  content: {
    gap: spacingVars[1],
    display: "grid",
  },
  title: {
    fontSize: fontSizeVars.sm,
    fontWeight: fontWeightVars.semibold,
  },
  description: {
    color: colorVars.mutedForeground,
    fontSize: fontSizeVars.sm,
  },
});

interface ToastProviderProps extends BaseProps<ToastPrimitive.Provider.Props> {
  children?: React.ReactNode;
}

export function ToastProvider(props: ToastProviderProps) {
  return <ToastPrimitive.Provider {...props} />;
}

interface ToastPortalProps extends BaseProps<ToastPrimitive.Portal.Props> {
  children?: React.ReactNode;
}

export function ToastPortal(props: ToastPortalProps) {
  return <ToastPrimitive.Portal {...props} />;
}

export function ToastViewport(props: BaseProps<ToastPrimitive.Viewport.Props>) {
  return (
    <ToastPrimitive.Viewport {...props} {...stylex.props(styles.viewport)} />
  );
}

export interface ToastProps {
  toast: ToastObject<object>;
}

export function Toast({ toast }: ToastProps) {
  return (
    <ToastPrimitive.Root toast={toast} {...stylex.props(styles.root)}>
      <ToastPrimitive.Content {...stylex.props(styles.content)}>
        <ToastPrimitive.Title {...stylex.props(styles.title)} />
        <ToastPrimitive.Description {...stylex.props(styles.description)} />
        <ToastPrimitive.Action />
        <ToastPrimitive.Close />
      </ToastPrimitive.Content>
    </ToastPrimitive.Root>
  );
}
