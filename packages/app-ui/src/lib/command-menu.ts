import type { WorkspaceId } from "@recount/kernel";
import { Effect } from "effect";
import type { AsyncResult, Atom } from "effect/reactivity";
import type { ReactNode } from "react";

import type { ActionContext, BoundAction } from "./action.ts";

/** A record the command menu finds by name, such as a Project. */
export interface CommandMenuRecord {
  readonly id: string;
  readonly label: string;
  readonly icon: ReactNode;
  /** Muted text after the label, such as "Archived". */
  readonly detail?: string | undefined;
  readonly open: (context: ActionContext) => void;
}

/** One group of records, found once the person types. */
export interface RecordSource {
  readonly group: string;
  readonly isAvailable: (context: ActionContext) => boolean;
  readonly load: (
    get: Atom.AtomContext,
    workspaceId: WorkspaceId
  ) => Effect.Effect<ReadonlyArray<CommandMenuRecord>>;
}

export const defineRecordSource = <Row, E>(source: {
  readonly group: string;
  readonly isAvailable: (context: ActionContext) => boolean;
  readonly query: (
    workspaceId: WorkspaceId
  ) => Atom.Atom<AsyncResult.AsyncResult<ReadonlyArray<Row>, E>>;
  readonly toRecord: (row: Row) => CommandMenuRecord;
}): RecordSource => ({
  group: source.group,
  isAvailable: source.isAvailable,
  load: (get, workspaceId) =>
    get.result(source.query(workspaceId)).pipe(
      Effect.map((rows) => rows.map(source.toRecord)),
      // A source that fails to load drops out of the search; the other groups still show.
      Effect.orElseSucceed(() => [])
    ),
});

/**
 * What an area adds to the command menu on every page. Each area owns one, in
 * `features/<area>/<area>-command-menu.tsx`, and the command menu only collects them.
 */
export interface CommandMenuContribution {
  /** Actions on nothing, such as "New project". */
  readonly actions: ReadonlyArray<BoundAction>;
  readonly records?: RecordSource;
}
