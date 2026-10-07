import * as stylex from "@stylexjs/stylex";

import type { BaseProps } from "#base-props.ts";

import {
  $color,
  $fontSize,
  $fontWeight,
  $radius,
  $spacing,
} from "../tokens.stylex.ts";

const styles = stylex.create({
  container: {
    borderColor: $color.border,
    borderRadius: $radius.lg,
    borderStyle: "solid",
    borderWidth: 1,
    overflowX: "auto",
    width: "100%",
  },
  table: {
    borderCollapse: "collapse",
    fontSize: $fontSize.sm,
    width: "100%",
  },
  head: {
    borderColor: $color.border,
    borderStyle: "solid",
    borderWidth: 0,
    paddingBlock: $spacing[2],
    paddingInline: $spacing[3],
    color: $color.mutedForeground,
    fontSize: $fontSize.xs,
    fontWeight: $fontWeight.medium,
    textAlign: "start",
    whiteSpace: "nowrap",
    borderBottomWidth: 1,
  },
  row: {
    borderColor: $color.border,
    borderStyle: "solid",
    borderWidth: 0,
    backgroundColor: {
      default: "transparent",
      ":hover": $color.muted,
    },
    borderBottomWidth: {
      default: 1,
      ":last-child": 0,
    },
  },
  cell: {
    paddingBlock: $spacing[2],
    paddingInline: $spacing[3],
    color: $color.foreground,
    verticalAlign: "middle",
  },
});

type TableProps = BaseProps<React.ComponentProps<"table">>;

export function Table({ children, ...props }: TableProps) {
  return (
    <div {...stylex.props(styles.container)}>
      <table {...props} {...stylex.props(styles.table)}>
        {children}
      </table>
    </div>
  );
}

export function TableHeader(props: BaseProps<React.ComponentProps<"thead">>) {
  return <thead {...props} />;
}

export function TableBody(props: BaseProps<React.ComponentProps<"tbody">>) {
  return <tbody {...props} />;
}

export function TableRow(props: BaseProps<React.ComponentProps<"tr">>) {
  return <tr {...props} {...stylex.props(styles.row)} />;
}

export function TableHead(props: BaseProps<React.ComponentProps<"th">>) {
  return <th {...props} {...stylex.props(styles.head)} />;
}

export function TableCell(props: BaseProps<React.ComponentProps<"td">>) {
  return <td {...props} {...stylex.props(styles.cell)} />;
}
