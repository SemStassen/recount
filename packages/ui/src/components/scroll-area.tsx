import { ScrollArea as ScrollAreaPrimitive } from "@base-ui/react/scroll-area";
import * as stylex from "@stylexjs/stylex";

import type { BaseProps, BasePropsWithChildren } from "#/base-props.ts";

import { colorVars, radiusVars } from "../tokens.stylex.ts";

const styles = stylex.create({
  root: {
    overflow: "hidden",
    position: "relative",
  },
  viewport: {
    height: "100%",
    width: "100%",
  },
  scrollbar: {
    padding: 2,
    display: "flex",
    touchAction: "none",
    userSelect: "none",
    width: 10,
  },
  thumb: {
    borderRadius: radiusVars.full,
    flex: 1,
    backgroundColor: colorVars.borderStrong,
  },
  corner: {
    backgroundColor: colorVars.muted,
  },
});

export function ScrollArea(
  props: BasePropsWithChildren<ScrollAreaPrimitive.Root.Props>
) {
  return <ScrollAreaPrimitive.Root {...props} {...stylex.props(styles.root)} />;
}

export function ScrollAreaViewport(
  props: BasePropsWithChildren<ScrollAreaPrimitive.Viewport.Props>
) {
  return (
    <ScrollAreaPrimitive.Viewport
      {...props}
      {...stylex.props(styles.viewport)}
    />
  );
}

export function ScrollAreaContent(
  props: BasePropsWithChildren<ScrollAreaPrimitive.Content.Props>
) {
  return <ScrollAreaPrimitive.Content {...props} />;
}

export function ScrollAreaScrollbar(
  props: BasePropsWithChildren<ScrollAreaPrimitive.Scrollbar.Props>
) {
  return (
    <ScrollAreaPrimitive.Scrollbar
      {...props}
      {...stylex.props(styles.scrollbar)}
    />
  );
}

export function ScrollAreaThumb(
  props: BaseProps<ScrollAreaPrimitive.Thumb.Props>
) {
  return (
    <ScrollAreaPrimitive.Thumb {...props} {...stylex.props(styles.thumb)} />
  );
}

export function ScrollAreaCorner(
  props: BaseProps<ScrollAreaPrimitive.Corner.Props>
) {
  return (
    <ScrollAreaPrimitive.Corner {...props} {...stylex.props(styles.corner)} />
  );
}

export { ScrollArea as ScrollAreaPrimitive } from "@base-ui/react/scroll-area";
