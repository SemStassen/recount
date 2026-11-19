import { AlertDialog as AlertDialogPrimitive } from "@base-ui/react/alert-dialog";

import type { BaseProps } from "#base-props.ts";

export const createAlertDialogHandle = AlertDialogPrimitive.createHandle;

type AlertDialogProps<Payload> = BaseProps<
  AlertDialogPrimitive.Root.Props<Payload>
>;

/**
 * A dialog that needs an answer: a click outside does not close it. Its parts are the Dialog
 * parts, so compose it with `DialogContent`, `DialogTitle`, `DialogDescription` and the rest.
 */
export function AlertDialog<Payload>(props: AlertDialogProps<Payload>) {
  return <AlertDialogPrimitive.Root {...props} />;
}
