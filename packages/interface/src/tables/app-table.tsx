import { Button } from "@recount/ui/button";
import { Icons } from "@recount/ui/icons";
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@recount/ui/table";
import {
  createSortedRowModel,
  createTableHook,
  createTableHookContexts,
  rowSortingFeature,
  sortFn_text,
  tableFeatures,
} from "@tanstack/react-table";

// Keep the feature graph stable and limited to the app's current table needs.
export const appTableFeatures = tableFeatures({
  rowSortingFeature,
  sortedRowModel: createSortedRowModel(),
  sortFns: { text: sortFn_text },
});

const { tableContext, useTableContext } =
  createTableHookContexts<typeof appTableFeatures>();

interface TableContentProps {
  label: string;
}

function TableContent({ label }: TableContentProps) {
  const table = useTableContext();

  return (
    <table.Subscribe source={table.atoms.sorting}>
      {(sorting) => (
        <Table aria-label={label}>
          <TableHeader>
            {table.getHeaderGroups().map((group) => (
              <TableRow key={group.id}>
                {group.headers.map((header) => {
                  const sort = sorting.find(
                    (entry) => entry.id === header.column.id
                  );

                  const direction =
                    sort?.desc === true ? "descending" : "ascending";

                  const SortIcon =
                    direction === "descending"
                      ? Icons.ArrowDown
                      : Icons.ArrowUp;

                  return (
                    <TableHead
                      key={header.id}
                      colSpan={header.colSpan}
                      scope={header.subHeaders.length > 0 ? "colgroup" : "col"}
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
                    </TableHead>
                  );
                })}
              </TableRow>
            ))}
          </TableHeader>
          <TableBody>
            {table.getRowModel().rows.map((row) => (
              <TableRow key={row.id}>
                {row.getAllCells().map((cell) => (
                  <TableCell key={cell.id}>
                    <table.FlexRender cell={cell} />
                  </TableCell>
                ))}
              </TableRow>
            ))}
          </TableBody>
        </Table>
      )}
    </table.Subscribe>
  );
}

// Consumers can use Content or compose their own markup from the headless API.
// Sorting stays in TanStack Store; remote data remains owned by query atoms.
export const { useAppTable, createAppColumnHelper } = createTableHook({
  features: appTableFeatures,
  tableContext,
  enableMultiSort: false,
  tableComponents: { Content: TableContent },
});
