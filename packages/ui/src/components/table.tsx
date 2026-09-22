import * as stylex from "@stylexjs/stylex";

import type { BaseProps } from "#/base-props.ts";

import {
  colorVars,
  fontSizeVars,
  fontWeightVars,
  radiusVars,
  spacingVars,
} from "../tokens.stylex.ts";

const styles = stylex.create({
  container: {
    borderColor: colorVars.border,
    borderRadius: radiusVars.lg,
    borderStyle: "solid",
    borderWidth: 1,
    overflowX: "auto",
    width: "100%",
  },
  table: {
    borderCollapse: "collapse",
    fontSize: fontSizeVars.sm,
    width: "100%",
  },
  head: {
    borderColor: colorVars.border,
    borderStyle: "solid",
    borderWidth: 0,
    paddingBlock: spacingVars[2],
    paddingInline: spacingVars[3],
    color: colorVars.mutedForeground,
    fontSize: fontSizeVars.xs,
    fontWeight: fontWeightVars.medium,
    textAlign: "start",
    whiteSpace: "nowrap",
    borderBottomWidth: 1,
  },
  row: {
    borderColor: colorVars.border,
    borderStyle: "solid",
    borderWidth: 0,
    backgroundColor: {
      default: "transparent",
      ":hover": colorVars.muted,
    },
    borderBottomWidth: {
      default: 1,
      ":last-child": 0,
    },
  },
  cell: {
    paddingBlock: spacingVars[2],
    paddingInline: spacingVars[3],
    color: colorVars.foreground,
    verticalAlign: "middle",
  },
});

type TableProps = BaseProps<React.ComponentProps<"table">> & {
  children?: React.ReactNode;
};

export function Table({ children, ...props }: TableProps) {
  return (
    <div {...stylex.props(styles.container)}>
      <table {...props} {...stylex.props(styles.table)}>
        {children}
      </table>
    </div>
  );
}

export function TableHeader(
  props: BaseProps<React.ComponentProps<"thead">> & {
    children?: React.ReactNode;
  }
) {
  return <thead {...props} />;
}

export function TableBody(
  props: BaseProps<React.ComponentProps<"tbody">> & {
    children?: React.ReactNode;
  }
) {
  return <tbody {...props} />;
}

export function TableRow(
  props: BaseProps<React.ComponentProps<"tr">> & { children?: React.ReactNode }
) {
  return <tr {...props} {...stylex.props(styles.row)} />;
}

export function TableHead(
  props: BaseProps<React.ComponentProps<"th">> & { children?: React.ReactNode }
) {
  return <th {...props} {...stylex.props(styles.head)} />;
}

export function TableCell(
  props: BaseProps<React.ComponentProps<"td">> & { children?: React.ReactNode }
) {
  return <td {...props} {...stylex.props(styles.cell)} />;
}
