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
import { Menu, MenuContent, MenuTrigger } from "@recount/ui/menu";
import { $controlHeight, $spacing } from "@recount/ui/tokens.stylex";
import * as stylex from "@stylexjs/stylex";
import {
  columnFilteringFeature,
  createExpandedRowModel,
  createFilteredRowModel,
  createSortedRowModel,
  createTableHook,
  createTableHookContexts,
  filterFn_includesString,
  globalFilteringFeature,
  rowExpandingFeature,
  rowSortingFeature,
  sortFn_text,
  sortFn_basic,
  tableFeatures,
} from "@tanstack/react-table";
import type { Row, RowData } from "@tanstack/react-table";
import { useId } from "react";

// Keep the feature graph stable and limited to the app's current table needs.
const appTableFeatures = tableFeatures({
  columnFilteringFeature,
  globalFilteringFeature,
  filteredRowModel: createFilteredRowModel(),
  rowExpandingFeature,
  expandedRowModel: createExpandedRowModel(),
  filterFns: { includesString: filterFn_includesString },
  rowSortingFeature,
  sortedRowModel: createSortedRowModel(),
  sortFns: { text: sortFn_text, boolean: sortFn_basic, number: sortFn_basic },
});

const { tableContext, cellContext, useTableContext, useCellContext } =
  createTableHookContexts<typeof appTableFeatures>();

type TableContentProps = React.ComponentProps<typeof List> & {
  label: string;
};

/** Layout container for explicitly composed table parts. By default the columns share the width and the last one, usually actions, fits its content. */
function TableContent({
  label,
  columns,
  children,
  ...props
}: TableContentProps) {
  const table = useTableContext();

  return (
    <List
      aria-label={label}
      columns={
        columns ?? `repeat(${table.getAllLeafColumns().length - 1}, 1fr) auto`
      }
      {...props}
    >
      {children}
    </List>
  );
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

type TableBodyProps = Omit<
  React.ComponentProps<typeof ListBody>,
  "children"
> & {
  /** Called again when sorting, filtering or expansion changes; read the current row model here. */
  children: () => React.ReactNode;
};

function TableBody({ children, ...props }: TableBodyProps) {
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
      {() => <ListBody {...props}>{children()}</ListBody>}
    </table.Subscribe>
  );
}

type TableGroupProps = Omit<
  React.ComponentProps<typeof ListGroup>,
  "children" | "colSpan"
> & {
  /** Called again when sorting, filtering or expansion changes; read the current row model here. */
  children: () => ReadonlyArray<React.ReactElement>;
};

function TableGroup({ children, ...props }: TableGroupProps) {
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
        const content = children();

        if (content.length === 0) {
          return null;
        }

        return (
          <ListGroup colSpan={table.getAllLeafColumns().length} {...props}>
            {content}
          </ListGroup>
        );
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

interface ExpandableCellProps {
  children: React.ReactNode;
}

/** Indents a cell by its row's depth and toggles the row's sub-rows; the content names the toggle. */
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
    </span>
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

// Headers assemble from column definitions; rows render their cells.
// Table state stays in TanStack Store; remote data remains owned by query atoms.
const appTableHook = createTableHook({
  features: appTableFeatures,
  tableContext,
  cellContext,
  enableMultiSort: false,
  tableComponents: {
    Content: TableContent,
    Header: TableHeader,
    Body: TableBody,
    Group: TableGroup,
    Row: TableRow,
  },
  cellComponents: { MenuCell, ExpandableCell },
});

export const { useAppTable, createAppColumnHelper } = appTableHook;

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
  expanderSpace: {
    flexShrink: 0,
    width: $controlHeight.sm,
  },
});
