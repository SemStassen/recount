import { Button } from "@recount/ui/button";
import { Icons } from "@recount/ui/icons";
import {
  List,
  ListBody,
  ListCell,
  ListGroup,
  ListHead,
  ListHeader,
  ListRow,
} from "@recount/ui/list";
import { Menu, MenuContent, MenuItem, MenuTrigger } from "@recount/ui/menu";
import { $color, $controlHeight, $spacing } from "@recount/ui/tokens.stylex";
import * as stylex from "@stylexjs/stylex";
import {
  columnFilteringFeature,
  columnGroupingFeature,
  createExpandedRowModel,
  createFilteredRowModel,
  createGroupedRowModel,
  createSortedRowModel,
  createTableHook,
  createTableHookContexts,
  filterFn_includesString,
  globalFilteringFeature,
  rowAggregationFeature,
  rowExpandingFeature,
  rowSortingFeature,
  sortFn_text,
  sortFn_basic,
  tableFeatures,
} from "@tanstack/react-table";
import type { Row, RowData } from "@tanstack/react-table";
import { useId } from "react";

import { useActionContext } from "#hooks/use-action-context.ts";
import { bindAction } from "#lib/action.ts";
import type { Action } from "#lib/action.ts";

import { startAction } from "./confirm-action-dialog.tsx";

const appTableFeatures = tableFeatures({
  columnFilteringFeature,
  globalFilteringFeature,
  filteredRowModel: createFilteredRowModel(),
  rowExpandingFeature,
  expandedRowModel: createExpandedRowModel(),
  filterFns: { includesString: filterFn_includesString },
  columnGroupingFeature,
  groupedRowModel: createGroupedRowModel(),
  rowAggregationFeature,
  rowSortingFeature,
  sortedRowModel: createSortedRowModel(),
  sortFns: { text: sortFn_text, boolean: sortFn_basic, number: sortFn_basic },
});

const { tableContext, cellContext, useTableContext, useCellContext } =
  createTableHookContexts<typeof appTableFeatures>();

const appTableHook = createTableHook({
  features: appTableFeatures,
  tableContext,
  cellContext,
  enableMultiSort: false,
  tableComponents: {
    Content: TableContent,
    Header: TableHeader,
    Body: TableBody,
    Row: TableRow,
  },
  cellComponents: { MenuCell, ActionMenuCell, ExpandableCell },
});

export const { useAppTable, createAppColumnHelper } = appTableHook;

type TableContentProps = React.ComponentProps<typeof List> & {
  label: string;
  columns: string;
};

function TableContent({ label, ...props }: TableContentProps) {
  return <List aria-label={label} {...props} />;
}

type TableHeaderProps = Omit<
  React.ComponentProps<typeof ListHeader>,
  "children"
>;

function TableHeader(props: TableHeaderProps) {
  const table = useTableContext();

  return (
    <table.Subscribe source={table.atoms.sorting}>
      {(sorting) => (
        <ListHeader {...props}>
          {table.getHeaderGroups().map((group) => (
            <ListRow key={group.id} variant="header">
              {group.headers.map((header) => {
                const sort = sorting.find(
                  (entry) => entry.id === header.column.id
                );

                const direction =
                  sort?.desc === true ? "descending" : "ascending";

                const SortIcon =
                  direction === "descending" ? Icons.ArrowDown : Icons.ArrowUp;

                return (
                  <ListHead
                    key={header.id}
                    colSpan={header.colSpan}
                    aria-sort={sort ? direction : undefined}
                  >
                    {!header.isPlaceholder &&
                      (header.column.getCanSort() ? (
                        <Button
                          type="button"
                          variant="ghost"
                          size="sm"
                          onClick={header.column.getToggleSortingHandler()}
                        >
                          <table.FlexRender header={header} />
                          {sort != null && <SortIcon aria-hidden="true" />}
                        </Button>
                      ) : (
                        <table.FlexRender header={header} />
                      ))}
                  </ListHead>
                );
              })}
            </ListRow>
          ))}
        </ListHeader>
      )}
    </table.Subscribe>
  );
}

type TableBodyProps<TData extends RowData, Group extends string> = Omit<
  React.ComponentProps<typeof ListBody>,
  "children"
> & {
  /** Called again when sorting, filtering or expansion changes; return the current row model here. */
  rows: () => ReadonlyArray<Row<typeof appTableFeatures, TData>>;
  children: (row: Row<typeof appTableFeatures, TData>) => React.ReactElement;
} & (
    | { groups?: undefined; groupBy?: undefined }
    | {
        /** Group order. The first group is the default: group labels show only when a row falls outside it. */
        groups: readonly [Group, ...Array<Group>];
        groupBy: (data: TData) => NoInfer<Group>;
      }
  );

function TableBody<TData extends RowData, const Group extends string>({
  rows,
  children,
  groups,
  groupBy,
  ...props
}: TableBodyProps<TData, Group>) {
  const table = useTableContext();

  return (
    <table.Subscribe
      selector={(state) => {
        const globalFilter: unknown = state.globalFilter;

        return {
          sorting: state.sorting,
          columnFilters: state.columnFilters,
          globalFilter,
          expanded: state.expanded,
        };
      }}
    >
      {() => {
        const currentRows = rows();

        if (
          groups === undefined ||
          currentRows.every((row) => groupBy(row.original) === groups[0])
        ) {
          return <ListBody {...props}>{currentRows.map(children)}</ListBody>;
        }

        return groups.map((group) => {
          const groupRows = currentRows.filter(
            (row) => groupBy(row.original) === group
          );

          return groupRows.length === 0 ? null : (
            <ListGroup
              key={group}
              label={group}
              colSpan={table.getAllLeafColumns().length}
              {...props}
            >
              {groupRows.map(children)}
            </ListGroup>
          );
        });
      }}
    </table.Subscribe>
  );
}

type TableRowProps<TData extends RowData> = Omit<
  React.ComponentProps<typeof ListRow>,
  "children" | "variant"
> & {
  row: Row<typeof appTableFeatures, TData>;
};

function TableRow<TData extends RowData>({
  row,
  ...props
}: TableRowProps<TData>) {
  const table = appTableHook.useTableContext<TData>();

  return (
    <ListRow {...props}>
      {row.getAllCells().map((cell) => (
        <table.AppCell key={cell.id} cell={cell}>
          {(appCell) => (
            <ListCell>
              <appCell.FlexRender />
            </ListCell>
          )}
        </table.AppCell>
      ))}
    </ListRow>
  );
}

const stopRowClick = (event: React.MouseEvent) => {
  event.preventDefault();
  event.stopPropagation();
};

interface MenuCellProps {
  label: string;
  children: React.ReactNode;
}

function MenuCell({ label, children }: MenuCellProps) {
  return (
    <Menu>
      <MenuTrigger
        render={
          <Button
            type="button"
            variant="ghost"
            size="sm"
            aria-label={label}
            onClick={stopRowClick}
          >
            <Icons.DotsVertical aria-hidden="true" />
          </Button>
        }
      />
      <MenuContent align="end" onClick={stopRowClick}>
        {children}
      </MenuContent>
    </Menu>
  );
}

interface ActionMenuCellProps<Subject> {
  label: string;
  actions: ReadonlyArray<Action<Subject>>;
  subject: Subject;
}

/** The row's actions. Renders nothing when none is available, so a role without them sees no menu. */
function ActionMenuCell<Subject>({
  label,
  actions,
  subject,
}: ActionMenuCellProps<Subject>) {
  const context = useActionContext();

  const availableActions = actions.filter((action) =>
    action.isAvailable(subject, context)
  );

  if (availableActions.length === 0) {
    return null;
  }

  return (
    <MenuCell label={label}>
      {availableActions.map((action) => (
        <MenuItem
          key={action.label}
          onClick={() => {
            void startAction(bindAction(action, subject), context);
          }}
        >
          {action.label}
        </MenuItem>
      ))}
    </MenuCell>
  );
}

interface ExpandableCellProps {
  children: React.ReactNode;
}

const styles = stylex.create({
  expandable: (depth: number) => ({
    gap: $spacing[2],
    alignItems: "center",
    display: "flex",
    paddingInlineStart: `calc(${depth} * ${$spacing[6]})`,
  }),
  expandableContent: {
    gap: $spacing[2],
    alignItems: "center",
    display: "flex",
  },
  groupCount: {
    color: $color.mutedForeground,
  },
  expanderSpace: {
    flexShrink: 0,
    width: $controlHeight.sm,
  },
});

function ExpandableCell({ children }: ExpandableCellProps) {
  const table = useTableContext();
  const { row } = useCellContext();
  const contentId = useId();

  return (
    <span {...stylex.props(styles.expandable(row.depth))}>
      {row.getCanExpand() ? (
        // Rows keep their identity across expansion, so memoized cells don't re-render; subscribe here.
        <table.Subscribe source={table.atoms.expanded}>
          {() => (
            <Button
              aria-labelledby={contentId}
              aria-expanded={row.getIsExpanded()}
              size="icon-sm"
              variant="ghost"
              onClick={row.getToggleExpandedHandler()}
            >
              {row.getIsExpanded() ? (
                <Icons.ChevronDown />
              ) : (
                <Icons.ChevronRight />
              )}
            </Button>
          )}
        </table.Subscribe>
      ) : (
        <span {...stylex.props(styles.expanderSpace)} />
      )}
      <span id={contentId} {...stylex.props(styles.expandableContent)}>
        {children}
      </span>
      {row.getIsGrouped() && (
        <span aria-hidden="true" {...stylex.props(styles.groupCount)}>
          {row.getLeafRows().length}
        </span>
      )}
    </span>
  );
}
