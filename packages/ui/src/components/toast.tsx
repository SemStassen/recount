import type { ToastObject } from "@base-ui/react/toast";
import { Toast as ToastPrimitive } from "@base-ui/react/toast";

export const ToastProvider = ToastPrimitive.Provider;

export const ToastPortal = ToastPrimitive.Portal;

export const ToastViewport = ToastPrimitive.Viewport;

export interface ToastProps {
  toast: ToastObject<object>;
}
export function Toast({ toast }: ToastProps) {
  return (
    <ToastPrimitive.Root toast={toast}>
      <ToastPrimitive.Content>
        <ToastPrimitive.Title></ToastPrimitive.Title>
        <ToastPrimitive.Description />
        <ToastPrimitive.Action />
        <ToastPrimitive.Close />
      </ToastPrimitive.Content>
    </ToastPrimitive.Root>
  );
}
