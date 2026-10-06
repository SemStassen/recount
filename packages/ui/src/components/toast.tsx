import { Toast as ToastPrimitive } from "@base-ui/react/toast";
import type { ToastManagerAddOptions, ToastObject } from "@base-ui/react/toast";
import * as stylex from "@stylexjs/stylex";
import type { ReactNode } from "react";

import type { BaseProps, StyleXProps } from "#base-props.ts";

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
    gap: spacingVars[2],
    display: "flex",
    flexDirection: "column-reverse",
    position: "fixed",
    zIndex: zIndexVars.toast,
    bottom: spacingVars[4],
    right: spacingVars[4],
    width: "min(360px, calc(100vw - 32px))",
  },
  root: {
    borderColor: colorVars.border,
    borderRadius: radiusVars.lg,
    borderStyle: "solid",
    borderWidth: 1,
    backgroundColor: colorVars.popover,
    boxShadow: boxShadowVars.md,
    color: colorVars.popoverForeground,
    display: {
      default: "block",
      ":is([data-limited], [data-ending-style])": "none",
    },
  },
  content: {
    padding: spacingVars[3],
    gap: spacingVars[2],
    alignItems: "flex-start",
    display: "flex",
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
    flexShrink: 0,
  },
  title: {
    margin: 0,
    fontSize: fontSizeVars.sm,
    fontWeight: fontWeightVars.semibold,
  },
  description: {
    margin: 0,
    color: colorVars.mutedForeground,
    fontSize: fontSizeVars.sm,
  },
  action: {
    alignSelf: "flex-start",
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
      swipeDirection={[]}
      {...props}
      {...stylex.props(styles.root, xstyle)}
    />
  );
}

export type ToastContentProps = BaseProps<ToastPrimitive.Content.Props> &
  StyleXProps;

export function ToastContent({ xstyle, ...props }: ToastContentProps) {
  return (
    <ToastPrimitive.Content
      {...props}
      {...stylex.props(styles.content, xstyle)}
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
