import { Button } from "@recount/ui/button";
import { $spacing } from "@recount/ui/tokens.stylex";
import * as stylex from "@stylexjs/stylex";
import { Option } from "effect";
import { AsyncResult } from "effect/reactivity";
import type { ReactElement, ReactNode } from "react";

import { sharedFailureMessage } from "#lib/failure-message.ts";

import { AppEmptyState } from "./app-empty-state.tsx";
import { PendingIndicator } from "./pending-indicator.tsx";

interface QueryResultProps<A, E> {
  readonly result: AsyncResult.AsyncResult<A, E>;
  /** Says what failed to load, such as "Couldn't load members". */
  readonly failureTitle: string;
  readonly pending?: ReactElement;
  readonly children: (value: A) => ReactNode;
}

/**
 * Renders a query's value once there is one. A failed refresh keeps showing the last value;
 * a failed first read says why and offers a reload, which retries every read on the page.
 */
export function QueryResult<A, E>({
  result,
  failureTitle,
  pending,
  children,
}: QueryResultProps<A, E>) {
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
            onClick={() => {
              window.location.reload();
            }}
          >
            Reload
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

const styles = stylex.create({
  pending: {
    paddingBlock: $spacing[8],
    display: "flex",
    justifyContent: "center",
  },
});
