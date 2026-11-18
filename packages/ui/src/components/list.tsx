import { useRender } from "@base-ui/react/use-render";
import * as stylex from "@stylexjs/stylex";
import { useId } from "react";

import type { BaseProps, StyleXProps } from "#base-props.ts";

import {
  $color,
  $fontSize,
  $fontWeight,
  $radius,
  $spacing,
} from "../tokens.stylex.ts";

const styles = stylex.create({
  list: {
    borderColor: $color.border,
    borderRadius: $radius.lg,
    borderStyle: "solid",
    borderWidth: 1,
    display: "grid",
    fontSize: $fontSize.sm,
    overflowX: "auto",
    width: "100%",
  },
  columns: (columns: string) => ({ gridTemplateColumns: columns }),
  subgrid: {
    display: "grid",
    gridColumnEnd: -1,
    gridColumnStart: 1,
    gridTemplateColumns: "subgrid",
  },
  header: {
    borderBottomColor: $color.border,
    borderBottomStyle: "solid",
    borderBottomWidth: 1,
  },
  row: {
    textDecoration: "none",
    alignItems: "center",
    color: "inherit",
    outlineColor: $color.ring,
    outlineOffset: -2,
    outlineStyle: "solid",
    outlineWidth: { default: 0, ":focus-visible": 2 },
    borderBottomColor: $color.border,
    borderBottomStyle: "solid",
    borderBottomWidth: { default: 1, ":last-child": 0 },
  },
  bodyRow: {
    backgroundColor: {
      default: "transparent",
      ":hover": $color.muted,
    },
  },
  cell: {
    paddingBlock: $spacing[2],
    paddingInline: $spacing[3],
    color: $color.foreground,
    minWidth: 0,
  },
  head: {
    color: $color.mutedForeground,
    fontSize: $fontSize.xs,
    fontWeight: $fontWeight.medium,
    textAlign: "start",
    whiteSpace: "nowrap",
  },
  group: {
    borderBottomColor: $color.border,
    borderBottomStyle: "solid",
    borderBottomWidth: { default: 1, ":last-child": 0 },
  },
  groupLabel: {
    backgroundColor: $color.muted,
    fontWeight: $fontWeight.medium,
  },
  span: (colSpan: number) => ({ gridColumnEnd: `span ${colSpan}` }),
});

type ListProps = BaseProps<React.ComponentProps<"div">> &
  StyleXProps & {
    /** CSS grid tracks shared by every row, e.g. "minmax(0, 1fr) auto". */
    columns?: string;
  };

/** A tabular list made of divs. Subgrids keep headers and cells aligned. */
export function List({ columns, xstyle, ...props }: ListProps) {
  return (
    <div
      // oxlint-disable-next-line jsx-a11y/prefer-tag-over-role -- Preserve table semantics with CSS grid layout.
      role="table"
      {...props}
      {...stylex.props(
        styles.list,
        columns != null && styles.columns(columns),
        xstyle
      )}
    />
  );
}

type ListHeaderProps = BaseProps<React.ComponentProps<"div">> & StyleXProps;

export function ListHeader({ xstyle, ...props }: ListHeaderProps) {
  return (
    <div
      // oxlint-disable-next-line jsx-a11y/prefer-tag-over-role -- Preserve table semantics with CSS grid layout.
      role="rowgroup"
      {...props}
      {...stylex.props(styles.subgrid, styles.header, xstyle)}
    />
  );
}

type ListBodyProps = BaseProps<React.ComponentProps<"div">> & StyleXProps;

export function ListBody({ xstyle, ...props }: ListBodyProps) {
  return (
    // oxlint-disable-next-line jsx-a11y/prefer-tag-over-role -- Preserve table semantics with CSS grid layout.
    <div role="rowgroup" {...props} {...stylex.props(styles.subgrid, xstyle)} />
  );
}

type ListRowProps = BaseProps<useRender.ComponentProps<"div">> &
  StyleXProps & {
    variant?: "body" | "header";
  };

export function ListRow({
  variant = "body",
  render,
  ref,
  xstyle,
  ...props
}: ListRowProps) {
  return useRender({
    defaultTagName: "div",
    render,
    ref,
    props: {
      role: "row",
      ...props,
      ...stylex.props(
        styles.subgrid,
        styles.row,
        variant === "body" && styles.bodyRow,
        xstyle
      ),
    },
  });
}

type ListCellProps = BaseProps<React.ComponentProps<"div">> &
  StyleXProps & {
    colSpan?: number;
  };

export function ListCell({ colSpan = 1, xstyle, ...props }: ListCellProps) {
  return (
    <div
      // oxlint-disable-next-line jsx-a11y/prefer-tag-over-role -- Preserve table semantics with CSS grid layout.
      role="cell"
      aria-colspan={colSpan > 1 ? colSpan : undefined}
      {...props}
      {...stylex.props(styles.cell, styles.span(colSpan), xstyle)}
    />
  );
}

type ListGroupProps = ListBodyProps & {
  label: string;
  colSpan: number;
};

export function ListGroup({
  label,
  colSpan,
  children,
  xstyle,
  ...props
}: ListGroupProps) {
  const labelId = useId();

  return (
    <ListBody
      aria-labelledby={labelId}
      {...props}
      xstyle={[styles.group, xstyle]}
    >
      <ListRow variant="header">
        <ListCell id={labelId} colSpan={colSpan} xstyle={styles.groupLabel}>
          {label}
        </ListCell>
      </ListRow>
      {children}
    </ListBody>
  );
}

type ListHeadProps = BaseProps<React.ComponentProps<"div">> &
  StyleXProps & {
    colSpan?: number;
  };

export function ListHead({ colSpan = 1, xstyle, ...props }: ListHeadProps) {
  return (
    <div
      // oxlint-disable-next-line jsx-a11y/prefer-tag-over-role -- Preserve table semantics with CSS grid layout.
      role="columnheader"
      aria-colspan={colSpan > 1 ? colSpan : undefined}
      {...props}
      {...stylex.props(styles.cell, styles.head, styles.span(colSpan), xstyle)}
    />
  );
}
