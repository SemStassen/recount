import { useState } from "react";

export function usePendingRows<RowId extends string>() {
  const [pendingRows, setPendingRows] = useState<ReadonlySet<RowId>>(
    () => new Set()
  );

  async function runForRow(
    rowId: RowId,
    write: (rowId: RowId) => Promise<void>
  ) {
    setPendingRows((rows) => new Set(rows).add(rowId));

    try {
      await write(rowId);
    } finally {
      setPendingRows((rows) => {
        const remaining = new Set(rows);
        remaining.delete(rowId);

        return remaining;
      });
    }
  }

  return {
    isRowPending: (rowId: RowId) => pendingRows.has(rowId),
    runForRow,
  };
}
