import { Option } from "effect";
import type { Cause } from "effect";
import { AsyncResult } from "effect/reactivity";

type Results = Readonly<
  Record<string, AsyncResult.AsyncResult<unknown, unknown>>
>;

type Values<R extends Results> = {
  readonly [K in keyof R]: AsyncResult.AsyncResult.Success<R[K]>;
};

type Failures<R extends Results> = AsyncResult.AsyncResult.Failure<R[keyof R]>;

/**
 * Combines the reads one view needs into one result. It fails with the first failure, so a cause
 * the reads share is reported once, and keeps every read's last value while it fails.
 */
export const allResults = <const R extends Results>(
  results: R
): AsyncResult.AsyncResult<Values<R>, Failures<R>> => {
  const entries = Object.entries(results);
  const waiting = entries.some(([, result]) => result.waiting);

  const values = entries.flatMap(([key, result]) =>
    Option.match(AsyncResult.value(result), {
      onNone: () => [],
      onSome: (value) => [[key, value] as const],
    })
  );

  const value =
    values.length === entries.length
      ? // SAFETY: every key of `results` produced its read's value.
        // oxlint-disable-next-line typescript/no-unsafe-type-assertion -- See SAFETY above.
        Option.some(Object.fromEntries(values) as Values<R>)
      : Option.none();

  const failure = entries
    .map(([, result]) => result)
    .find((result) => AsyncResult.isFailure(result));

  if (failure !== undefined && AsyncResult.isFailure(failure)) {
    // SAFETY: the cause comes from one of the reads, so it fails with that read's error.
    // oxlint-disable-next-line typescript/no-unsafe-type-assertion -- See SAFETY above.
    const cause = failure.cause as Cause.Cause<Failures<R>>;

    return AsyncResult.failure(cause, {
      previousSuccess: value.pipe(Option.map(AsyncResult.success)),
      waiting,
    });
  }

  return Option.match(value, {
    onNone: () => AsyncResult.initial(waiting),
    onSome: (current) => AsyncResult.success(current, { waiting }),
  });
};
