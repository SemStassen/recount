import { Dialog as DialogPrimitive } from "@base-ui/react/dialog";
import * as stylex from "@stylexjs/stylex";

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

export const Dialog = DialogPrimitive.Root;

export const DialogTrigger = DialogPrimitive.Trigger;

export const DialogClose = DialogPrimitive.Close;

export function DialogTitle(props: DialogPrimitive.Title.Props) {
  return <DialogPrimitive.Title {...props} {...stylex.props(styles.title)} />;
}

export function DialogDescription(props: DialogPrimitive.Description.Props) {
  return <DialogPrimitive.Description {...props} />;
}

export function DialogContent({ children }: React.PropsWithChildren) {
  return (
    <DialogPrimitive.Portal>
      <DialogPrimitive.Backdrop {...stylex.props(styles.backdrop)} />
      <DialogPrimitive.Popup {...stylex.props(styles.popup)}>
        {children}
      </DialogPrimitive.Popup>
    </DialogPrimitive.Portal>
  );
}

export function DialogHeader({
  children,
  ...props
}: React.ComponentProps<"div">) {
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

export function DialogBody(props: React.ComponentProps<"div">) {
  return <div {...props} {...stylex.props(styles.body)} />;
}

export function DialogFooter(props: React.ComponentProps<"div">) {
  return <div {...props} {...stylex.props(styles.footer)} />;
}

export { Combobox as ComboboxPrimitive } from "@base-ui/react/combobox";
