import { AlertDialog as AlertDialogPrimitive } from "@base-ui/react/alert-dialog";
import * as stylex from "@stylexjs/stylex";
import { HotkeysProvider } from "@tanstack/react-hotkeys";
import { useId } from "react";

import type { BaseProps } from "#base-props.ts";

import { dialogStyles } from "./dialog.tsx";

type AlertDialogProps = BaseProps<AlertDialogPrimitive.Root.Props>;

export function AlertDialog(props: AlertDialogProps) {
  return <AlertDialogPrimitive.Root {...props} />;
}

type AlertDialogCloseProps = BaseProps<AlertDialogPrimitive.Close.Props>;

export function AlertDialogClose(props: AlertDialogCloseProps) {
  return <AlertDialogPrimitive.Close {...props} />;
}

type AlertDialogTitleProps = BaseProps<AlertDialogPrimitive.Title.Props>;

export function AlertDialogTitle(props: AlertDialogTitleProps) {
  return (
    <AlertDialogPrimitive.Title
      {...props}
      {...stylex.props(dialogStyles.title)}
    />
  );
}

type AlertDialogDescriptionProps =
  BaseProps<AlertDialogPrimitive.Description.Props>;

export function AlertDialogDescription(props: AlertDialogDescriptionProps) {
  return (
    <AlertDialogPrimitive.Description
      {...props}
      {...stylex.props(dialogStyles.description)}
    />
  );
}

interface AlertDialogContentProps {
  children?: React.ReactNode;
}

export function AlertDialogContent({ children }: AlertDialogContentProps) {
  const scope = useId();

  return (
    <AlertDialogPrimitive.Portal>
      <AlertDialogPrimitive.Backdrop {...stylex.props(dialogStyles.backdrop)} />
      <AlertDialogPrimitive.Popup {...stylex.props(dialogStyles.popup)}>
        <HotkeysProvider scope={scope} exclusive>
          {children}
        </HotkeysProvider>
      </AlertDialogPrimitive.Popup>
    </AlertDialogPrimitive.Portal>
  );
}

type AlertDialogHeaderProps = BaseProps<React.ComponentProps<"div">>;

export function AlertDialogHeader(props: AlertDialogHeaderProps) {
  return <div {...props} {...stylex.props(dialogStyles.header)} />;
}

type AlertDialogBodyProps = BaseProps<React.ComponentProps<"div">>;

export function AlertDialogBody(props: AlertDialogBodyProps) {
  return <div {...props} {...stylex.props(dialogStyles.body)} />;
}

type AlertDialogFooterProps = BaseProps<React.ComponentProps<"div">>;

export function AlertDialogFooter(props: AlertDialogFooterProps) {
  return <div {...props} {...stylex.props(dialogStyles.footer)} />;
}
