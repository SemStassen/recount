import { useAtomRefresh, useAtomValue } from "@effect/atom-react";
import { Button } from "@recount/ui/button";
import { $spacing } from "@recount/ui/tokens.stylex";
import * as stylex from "@stylexjs/stylex";
import { Option } from "effect";
import { AsyncResult } from "effect/reactivity";
import type { Atom } from "effect/reactivity";
import { useEffect } from "react";
import type { ReactElement, ReactNode } from "react";

import { sharedFailureMessage } from "#lib/failure-message.ts";
import { reportUnexpectedFailure } from "#runtime/runtime.ts";

import { AppEmptyState } from "./app-empty-state.tsx";
import { PendingIndicator } from "./pending-indicator.tsx";

interface QueryResultProps<A, E> {
  readonly query: Atom.Atom<AsyncResult.AsyncResult<A, E>>;
  /** Says what failed to load, such as "Couldn't load members". */
  readonly failureTitle: string;
  readonly pending?: ReactElement;
  readonly children: (value: A) => ReactNode;
}

const styles = stylex.create({
  pending: {
    paddingBlock: $spacing[8],
    display: "flex",
    justifyContent: "center",
  },
});

/**
 * Renders a query's value when it is available. After a failed refresh, it shows the last
 * value. After a failed first read, it shows the reason and reads the query again on retry.
 */
export function QueryResult<A, E>({
  query,
  failureTitle,
  pending,
  children,
}: QueryResultProps<A, E>) {
  const result = useAtomValue(query);
  const refresh = useAtomRefresh(query);
  const failure = AsyncResult.isFailure(result) ? result.cause : undefined;

  useEffect(() => {
    if (failure !== undefined) {
      reportUnexpectedFailure(failure);
    }
  }, [failure]);

  const value = AsyncResult.value(result);

  if (Option.isSome(value)) {
    return <>{children(value.value)}</>;
  }

  if (AsyncResult.isFailure(result)) {
    return (
      <AppEmptyState
        title={failureTitle}
        description={sharedFailureMessage(result.cause)}
        actions={
          <Button
            variant="secondary"
            disabled={result.waiting}
            onClick={refresh}
          >
            Try again
          </Button>
        }
      />
    );
  }

  return (
    pending ?? (
      <div aria-busy="true" {...stylex.props(styles.pending)}>
        <PendingIndicator />
      </div>
    )
  );
}
