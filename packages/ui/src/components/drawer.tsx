import { Drawer as DrawerPrimitive } from "@base-ui/react/drawer";
import * as stylex from "@stylexjs/stylex";

import type { BaseProps } from "#base-props.ts";

import {
  $boxShadow,
  $color,
  $duration,
  $easing,
  $zIndex,
} from "../tokens.stylex.ts";

const styles = stylex.create({
  backdrop: {
    inset: "0px",
    backgroundColor: $color.backdrop,
    opacity: {
      default: "calc(1 - var(--drawer-swipe-progress, 0))",
      ":is([data-starting-style], [data-ending-style])": 0,
    },
    position: "fixed",
    transitionDuration: {
      "[data-swiping]": "0ms",
      default: $duration.normal,
    },
    transitionProperty: "opacity",
    transitionTimingFunction: $easing.standard,
    zIndex: $zIndex.overlay,
  },
  viewport: {
    inset: "0px",
    display: "flex",
    position: "fixed",
    zIndex: $zIndex.overlay,
  },
  popup: {
    overscrollBehavior: "contain",
    backgroundColor: $color.background,
    borderInlineEndColor: $color.border,
    borderInlineEndStyle: "solid",
    borderInlineEndWidth: 1,
    boxShadow: $boxShadow.lg,
    color: $color.foreground,
    display: "flex",
    transform: {
      default: "translateX(var(--drawer-swipe-movement-x))",
      ":is([data-starting-style], [data-ending-style])": "translateX(-100%)",
    },
    transitionDuration: $duration.normal,
    transitionProperty: "transform",
    transitionTimingFunction: $easing.standard,
    userSelect: {
      "[data-swiping]": "none",
      default: null,
    },
    maxWidth: "calc(100vw - 48px)",
    overflowY: "auto",
  },
});

type DrawerProps = BaseProps<
  Omit<DrawerPrimitive.Root.Props, "swipeDirection">
>;

/** Slides in from the left edge and swipes back out to the left. */
export function Drawer(props: DrawerProps) {
  return <DrawerPrimitive.Root swipeDirection="left" {...props} />;
}

export const createDrawerHandle = DrawerPrimitive.createHandle;

type DrawerTriggerProps = BaseProps<DrawerPrimitive.Trigger.Props>;

export function DrawerTrigger(props: DrawerTriggerProps) {
  return <DrawerPrimitive.Trigger {...props} />;
}

type DrawerContentProps = BaseProps<DrawerPrimitive.Popup.Props>;

export function DrawerContent(props: DrawerContentProps) {
  return (
    <DrawerPrimitive.Portal>
      <DrawerPrimitive.Backdrop {...stylex.props(styles.backdrop)} />
      <DrawerPrimitive.Viewport {...stylex.props(styles.viewport)}>
        <DrawerPrimitive.Popup {...props} {...stylex.props(styles.popup)} />
      </DrawerPrimitive.Viewport>
    </DrawerPrimitive.Portal>
  );
}
