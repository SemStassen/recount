import type { ToastObject } from "@base-ui/react/toast";
import { Toast as ToastPrimitive } from "@base-ui/react/toast";

import type { BaseProps } from "#/base-props.ts";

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
  return <ToastPrimitive.Viewport {...props} />;
}

export interface ToastProps {
  toast: ToastObject<object>;
}

export function Toast({ toast }: ToastProps) {
  return (
    <ToastPrimitive.Root toast={toast}>
      <ToastPrimitive.Content>
        <ToastPrimitive.Title />
        <ToastPrimitive.Description />
        <ToastPrimitive.Action />
        <ToastPrimitive.Close />
      </ToastPrimitive.Content>
    </ToastPrimitive.Root>
  );
}
