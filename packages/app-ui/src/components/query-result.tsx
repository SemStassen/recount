import { Button } from "@recount/ui/button";
import { a11yStyles } from "@recount/ui/mixins.stylex";
import { Spinner } from "@recount/ui/spinner";
import { $spacing } from "@recount/ui/tokens.stylex";
import * as stylex from "@stylexjs/stylex";
import { Option } from "effect";
import { AsyncResult } from "effect/reactivity";
import type { ReactElement, ReactNode } from "react";

import { failureMessage } from "#lib/failure-message.ts";
import type { FailureMessages } from "#lib/failure-message.ts";

import { AppEmptyState } from "./app-empty-state.tsx";

interface QueryResultProps<A, E> {
  readonly result: AsyncResult.AsyncResult<A, E>;
  readonly onRetry: () => void;
  /** Says what failed to load, such as "Couldn't load members". */
  readonly failureTitle: string;
  readonly failureMessages: FailureMessages<E>;
  readonly pending?: ReactElement;
  readonly children: (value: A) => ReactNode;
}

/**
 * Renders a query's value once there is one. A failed refresh keeps showing the last value;
 * a failed first read shows why, with Retry.
 */
export function QueryResult<A, E>({
  result,
  onRetry,
  failureTitle,
  failureMessages,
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
        description={failureMessage(result.cause, failureMessages)}
        actions={
          <Button
            variant="secondary"
            disabled={result.waiting}
            onClick={onRetry}
          >
            Retry
          </Button>
        }
      />
    );
  }

  return pending ?? <QueryPending />;
}

function QueryPending() {
  return (
    <div aria-busy="true" {...stylex.props(styles.pending)}>
      <Spinner />
      <span {...stylex.props(a11yStyles.visuallyHidden)}>Loading</span>
    </div>
  );
}

const styles = stylex.create({
  pending: {
    paddingBlock: $spacing[8],
    display: "flex",
    justifyContent: "center",
  },
});
