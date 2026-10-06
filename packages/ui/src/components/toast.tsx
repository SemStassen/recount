import { Toast as ToastPrimitive } from "@base-ui/react/toast";
import type { ToastManagerAddOptions, ToastObject } from "@base-ui/react/toast";
import * as stylex from "@stylexjs/stylex";
import type { ReactNode } from "react";

import type { BaseProps, StyleXProps } from "#base-props.ts";

import { motionStyles } from "../styles.stylex.ts";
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
import { Spinner } from "./spinner.tsx";

const styles = stylex.create({
  viewport: {
    position: "fixed",
    zIndex: zIndexVars.toast,
    bottom: "max(16px, env(safe-area-inset-bottom))",
    right: "max(16px, env(safe-area-inset-right))",
    width: "min(360px, calc(100vw - 32px))",
  },
  root: {
    borderColor: colorVars.border,
    borderRadius: radiusVars.lg,
    borderStyle: "solid",
    borderWidth: 1,
    backgroundColor: colorVars.popover,
    boxShadow: boxShadowVars.md,
    boxSizing: "border-box",
    color: colorVars.popoverForeground,
    cursor: "default",
    opacity: {
      default: 1,
      ":is([data-ending-style])": 0,
      ":is([data-limited])": 0,
    },
    outlineColor: colorVars.ring,
    outlineOffset: 2,
    outlineStyle: "solid",
    outlineWidth: {
      default: 0,
      ":focus-visible": 2,
    },
    position: "absolute",
    transform: {
      default:
        "translateX(var(--toast-swipe-movement-x)) translateY(calc(var(--toast-swipe-movement-y) - var(--toast-index) * 12px - (1 - max(0, 1 - var(--toast-index) * 0.1)) * var(--toast-frontmost-height, var(--toast-height)))) scale(calc(max(0, 1 - var(--toast-index) * 0.1)))",
      ":is([data-ending-style])": "translateY(calc(100% + 32px))",
      ":is([data-ending-style][data-swipe-direction='down'])":
        "translateY(calc(var(--toast-swipe-movement-y) + 100% + 32px))",
      ":is([data-ending-style][data-swipe-direction='left'])":
        "translateX(calc(var(--toast-swipe-movement-x) - 100% - 32px)) translateY(calc(var(--toast-swipe-movement-y) - var(--toast-offset-y) - var(--toast-index) * 12px))",
      ":is([data-ending-style][data-swipe-direction='right'])":
        "translateX(calc(var(--toast-swipe-movement-x) + 100% + 32px)) translateY(calc(var(--toast-swipe-movement-y) - var(--toast-offset-y) - var(--toast-index) * 12px))",
      ":is([data-ending-style][data-swipe-direction='up'])":
        "translateY(calc(var(--toast-swipe-movement-y) - var(--toast-offset-y) - var(--toast-index) * 12px - 100% - 32px))",
      ":is([data-expanded]:not([data-starting-style]):not([data-ending-style]))":
        "translateX(var(--toast-swipe-movement-x)) translateY(calc(var(--toast-swipe-movement-y) - var(--toast-offset-y) - var(--toast-index) * 12px))",
      ":is([data-starting-style])": "translateY(calc(100% + 32px))",
    },
    transformOrigin: "bottom center",
    transitionDuration: "250ms",
    transitionProperty: "transform, opacity, height",
    transitionTimingFunction: "cubic-bezier(0.22, 1, 0.36, 1)",
    userSelect: "none",
    zIndex: "calc(1000 - var(--toast-index))",
    bottom: 0,
    height: {
      default: "var(--toast-frontmost-height, var(--toast-height))",
      ":is([data-expanded])": "var(--toast-height)",
    },
    right: 0,
    width: "100%",
    // Keep the expanded stack hovered while crossing the gaps between toasts.
    "::after": {
      content: "''",
      position: "absolute",
      height: 13,
      left: 0,
      top: "100%",
      width: "100%",
    },
  },
  content: {
    padding: spacingVars[3],
    gap: spacingVars[2],
    overflow: "hidden",
    alignItems: "flex-start",
    display: "flex",
    opacity: {
      default: 1,
      ":is([data-behind])": 0,
      ":is([data-behind][data-expanded])": 1,
    },
    transitionDuration: "150ms",
    transitionProperty: "opacity",
  },
  text: {
    flex: 1,
    gap: spacingVars[1],
    display: "flex",
    flexDirection: "column",
    overflowWrap: "anywhere",
    minWidth: 0,
  },
  statusIcon: {
    alignItems: "center",
    display: "flex",
    flexShrink: 0,
    height: 21,
  },
  title: {
    margin: 0,
    fontSize: fontSizeVars.sm,
    fontWeight: fontWeightVars.semibold,
    lineHeight: 1.5,
  },
  description: {
    margin: 0,
    color: colorVars.mutedForeground,
    fontSize: fontSizeVars.sm,
    lineHeight: 1.5,
  },
  action: {
    alignSelf: "flex-start",
    marginTop: spacingVars[2],
  },
});

interface ToastOptions extends Omit<
  ToastManagerAddOptions<object>,
  "transitionStatus"
> {
  type: "success" | "error" | "loading";
  title: NonNullable<ReactNode>;
}

type ToastUpdates = Partial<Omit<ToastOptions, "id">>;

type ToastMessage = Omit<ToastOptions, "id" | "type"> & { type?: never };

interface AppToast extends ToastObject<object> {
  title: ToastOptions["title"];
  type: ToastOptions["type"];
}

function isAppToast(toast: ToastObject<object>): toast is AppToast {
  return (
    toast.title != null &&
    (toast.type === "success" ||
      toast.type === "error" ||
      toast.type === "loading")
  );
}

export function useToastManager() {
  const manager = ToastPrimitive.useToastManager<object>();

  return {
    ...manager,
    toasts: manager.toasts.filter(isAppToast),
    add(options: ToastOptions) {
      return manager.add(options);
    },
    update(
      id: string,
      options: ToastUpdates | ((toast: ToastObject<object>) => ToastUpdates)
    ) {
      manager.update(id, options);
    },
    async promise<Value>(
      value: Promise<Value>,
      options: {
        loading: ToastMessage;
        success: ToastMessage | ((value: Value) => ToastMessage);
        // oxlint-disable-next-line anti-slop/no-unknown-parameters -- Promise rejections can contain any value; callers must narrow them.
        error: ToastMessage | ((error: unknown) => ToastMessage);
      }
    ) {
      return await manager.promise(value, options);
    },
  };
}

export type ToastProviderProps = BaseProps<ToastPrimitive.Provider.Props>;

export function ToastProvider(props: ToastProviderProps) {
  return <ToastPrimitive.Provider {...props} />;
}

export type ToastPortalProps = BaseProps<ToastPrimitive.Portal.Props>;

export function ToastPortal(props: ToastPortalProps) {
  return <ToastPrimitive.Portal {...props} />;
}

export type ToastViewportProps = BaseProps<ToastPrimitive.Viewport.Props> &
  StyleXProps;

export function ToastViewport({ xstyle, ...props }: ToastViewportProps) {
  return (
    <ToastPrimitive.Viewport
      {...props}
      {...stylex.props(styles.viewport, xstyle)}
    />
  );
}

export type ToastProps = BaseProps<ToastPrimitive.Root.Props> & StyleXProps;

export function Toast({ xstyle, ...props }: ToastProps) {
  return (
    <ToastPrimitive.Root
      {...props}
      {...stylex.props(styles.root, motionStyles.reducedMotion, xstyle)}
    />
  );
}

export type ToastContentProps = BaseProps<ToastPrimitive.Content.Props> &
  StyleXProps;

export function ToastContent({ xstyle, ...props }: ToastContentProps) {
  return (
    <ToastPrimitive.Content
      {...props}
      {...stylex.props(styles.content, motionStyles.reducedMotion, xstyle)}
    />
  );
}

export type ToastTitleProps = BaseProps<ToastPrimitive.Title.Props> &
  StyleXProps;

export function ToastTitle({ xstyle, ...props }: ToastTitleProps) {
  return (
    <ToastPrimitive.Title {...props} {...stylex.props(styles.title, xstyle)} />
  );
}

export type ToastDescriptionProps =
  BaseProps<ToastPrimitive.Description.Props> & StyleXProps;

export function ToastDescription({ xstyle, ...props }: ToastDescriptionProps) {
  return (
    <ToastPrimitive.Description
      {...props}
      {...stylex.props(styles.description, xstyle)}
    />
  );
}

export type ToastActionProps = BaseProps<ToastPrimitive.Action.Props>;

export function ToastAction(props: ToastActionProps) {
  return (
    <ToastPrimitive.Action
      render={<Button variant="secondary" size="sm" />}
      {...props}
    />
  );
}

export type ToastCloseProps = BaseProps<ToastPrimitive.Close.Props>;

export function ToastClose(props: ToastCloseProps) {
  return (
    <ToastPrimitive.Close
      aria-label="Dismiss notification"
      render={<Button variant="ghost" size="icon-sm" />}
      {...props}
    />
  );
}

export type ToasterProps = Omit<ToastViewportProps, "children"> & {
  portalProps?: ToastPortalProps;
};

const toastIcons = {
  success: <Icons.Check />,
  error: <Icons.Close />,
  loading: <Spinner size="sm" />,
};

/** Mount inside ToastProvider; use the individual parts for custom rendering. */
export function Toaster({ portalProps, ...props }: ToasterProps) {
  const { toasts } = useToastManager();

  return (
    <ToastPortal {...portalProps}>
      <ToastViewport {...props}>
        {toasts.map((toast) => (
          <Toast key={toast.id} toast={toast}>
            <ToastContent>
              <div {...stylex.props(styles.statusIcon)}>
                {toastIcons[toast.type]}
              </div>
              <div {...stylex.props(styles.text)}>
                <ToastTitle />
                {toast.description == null ? null : <ToastDescription />}
                {toast.actionProps ? (
                  <div {...stylex.props(styles.action)}>
                    <ToastAction />
                  </div>
                ) : null}
              </div>
              <ToastClose>
                <Icons.Close />
              </ToastClose>
            </ToastContent>
          </Toast>
        ))}
      </ToastViewport>
    </ToastPortal>
  );
}

export { Toast as ToastPrimitive } from "@base-ui/react/toast";
