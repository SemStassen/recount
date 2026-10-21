import { useRender } from "@base-ui/react/use-render";
import * as stylex from "@stylexjs/stylex";

import type { BaseProps } from "#base-props.ts";

import { focusStyles, textStyles } from "../mixins.stylex.ts";
import {
  $color,
  $duration,
  $easing,
  $fontSize,
  $radius,
  $spacing,
} from "../tokens.stylex.ts";
import { Icons } from "./icons.tsx";

const styles = stylex.create({
  list: {
    margin: 0,
    padding: 0,
    gap: $spacing[1.5],
    listStyle: "none",
    alignItems: "center",
    color: $color.mutedForeground,
    display: "flex",
    fontSize: $fontSize.sm,
    minWidth: 0,
  },
  item: {
    alignItems: "center",
    display: "inline-flex",
    minWidth: 0,
  },
  link: {
    borderRadius: $radius.sm,
    textDecoration: "none",
    color: {
      default: "inherit",
      ":hover": $color.foreground,
    },
    transitionDuration: $duration.fast,
    transitionProperty: "color",
    transitionTimingFunction: $easing.standard,
  },
  page: {
    color: $color.foreground,
  },
  separator: {
    display: "inline-flex",
    flexShrink: 0,
  },
});

type BreadcrumbProps = BaseProps<React.ComponentProps<"nav">>;

export function Breadcrumb(props: BreadcrumbProps) {
  return <nav aria-label="Breadcrumbs" {...props} />;
}

type BreadcrumbListProps = BaseProps<React.ComponentProps<"ol">>;

export function BreadcrumbList(props: BreadcrumbListProps) {
  return <ol {...props} {...stylex.props(styles.list)} />;
}

type BreadcrumbItemProps = BaseProps<React.ComponentProps<"li">>;

export function BreadcrumbItem(props: BreadcrumbItemProps) {
  return <li {...props} {...stylex.props(styles.item)} />;
}

type BreadcrumbLinkProps = BaseProps<useRender.ComponentProps<"a">>;

/** Renders an `<a>`; pass a router link through `render` for client navigation. */
export function BreadcrumbLink({ render, ref, ...props }: BreadcrumbLinkProps) {
  return useRender({
    defaultTagName: "a",
    render,
    ref,
    props: {
      ...props,
      ...stylex.props(styles.link, textStyles.truncate, focusStyles.ring),
    },
  });
}

type BreadcrumbPageProps = BaseProps<React.ComponentProps<"span">>;

export function BreadcrumbPage(props: BreadcrumbPageProps) {
  return (
    <span
      aria-current="page"
      {...props}
      {...stylex.props(styles.page, textStyles.truncate)}
    />
  );
}

type BreadcrumbSeparatorProps = BaseProps<React.ComponentProps<"li">>;

export function BreadcrumbSeparator({
  children,
  ...props
}: BreadcrumbSeparatorProps) {
  return (
    <li
      aria-hidden="true"
      role="presentation"
      {...props}
      {...stylex.props(styles.separator)}
    >
      {children ?? <Icons.ChevronRight />}
    </li>
  );
}
