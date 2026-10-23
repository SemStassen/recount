import type { InferInsertModel } from "drizzle-orm";
import type { PgTable } from "drizzle-orm/pg-core";

/** A row that exists before a test acts. */
export interface Given {
  readonly table: PgTable;
  readonly row: object;
}

/** Declare a row of `table`; entity fixtures wrap this with their own mapping. */
export const given = <Table extends PgTable>(
  table: Table,
  row: InferInsertModel<Table>
): Given => ({ table, row });
