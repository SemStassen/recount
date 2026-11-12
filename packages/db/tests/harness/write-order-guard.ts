import { sql } from "drizzle-orm";
import type { SQL } from "drizzle-orm";
import { Effect } from "effect";

/**
 * Test databases only: a write to a Workspace's data fails unless its transaction holds that
 * Workspace's write order, so a caller that forgets `Transaction.withTransaction` fails its tests.
 * Production skips this check, because it reads `pg_locks` on every written row.
 */
const writeOrderGuard = [
  sql`
  create function require_workspace_write_order() returns trigger
  language plpgsql as $$
  declare
    written jsonb := to_jsonb(case when tg_op = 'DELETE' then old else new end);
    workspace text := coalesce(
      written ->> 'workspace_id',
      case when tg_table_name = 'workspaces' then written ->> 'id' end
    );
    lock_key bigint := hashtextextended('workspace-write-order:' || workspace, 0);
  begin
    if not exists (
      select 1 from pg_locks
      where locktype = 'advisory'
        and pid = pg_backend_pid()
        and granted
        and objsubid = 1
        and classid::bigint = (lock_key >> 32) & 4294967295
        and objid::bigint = lock_key & 4294967295
    ) then
      raise exception 'Workspace % data written to % without its write order. The code that an RPC handler or workflow step calls must run it in Transaction.withTransaction.', workspace, tg_table_name;
    end if;

    return null;
  end;
  $$
  `,
  sql`
  do $$
  declare
    target regclass;
  begin
    for target in
      select distinct format('%I.%I', table_schema, table_name)::regclass
      from information_schema.columns
      where table_schema = 'public'
        and (column_name = 'workspace_id' or table_name = 'workspaces')
    loop
      execute format(
        'create trigger require_workspace_write_order after insert or update or delete on %s for each row execute function require_workspace_write_order()',
        target
      );
    end loop;
  end;
  $$
  `,
];

export const installWriteOrderGuard = <E, R>(
  execute: (statement: SQL) => Effect.Effect<unknown, E, R>
) =>
  Effect.forEach(writeOrderGuard, execute, { concurrency: 1, discard: true });
