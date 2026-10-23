import { Cause, Option, Predicate } from "effect";
import { RpcClientError } from "effect/rpc";

import { BetterAuthClientError } from "#runtime/better-auth-client-error.ts";

type FailureTag<E> = E extends { readonly _tag: infer Tag extends string }
  ? Tag
  : never;

/**
 * Messages for the operation's failures, keyed by error tag. Any failure without one gets the
 * shared copy. A key that names no failure of the operation, such as a misspelled tag or an
 * error the RPC no longer declares, fails to compile, even when the messages are declared
 * apart from the call.
 */
export type FailureMessages<E, M> = M &
  Readonly<Record<Exclude<keyof M, FailureTag<E>>, never>>;

export type PartialFailureMessages<E> = Readonly<
  Partial<Record<FailureTag<E>, string>>
>;

const sharedMessages = {
  offline: "Can't reach Recount. Check your connection and try again.",
  signedOut: "Your session has ended. Sign in again to continue.",
  forbidden: "You don't have access to this.",
  unavailable: "Recount is having trouble right now. Try again in a moment.",
  rateLimited: "Too many attempts. Wait a minute and try again.",
  unexpected: "Something went wrong. Try again.",
};

/** Explains a failed operation: the feature's words for its own errors, shared words for the rest. */
export function failureMessage<E, const M extends PartialFailureMessages<E>>(
  cause: Cause.Cause<E>,
  messages: FailureMessages<E, M>
): string {
  const tag = failureTag(cause);
  const domainMessages: Readonly<Partial<Record<string, string>>> = messages;
  const domainMessage = tag === undefined ? undefined : domainMessages[tag];

  return domainMessage ?? sharedFailureMessage(cause);
}

/** Explains a failure every operation shares, such as being offline or signed out. */
export function sharedFailureMessage(cause: Cause.Cause<unknown>): string {
  const error = Cause.findErrorOption(cause);

  if (
    Option.isSome(error) &&
    error.value instanceof RpcClientError.RpcClientError
  ) {
    return isTransportFailure(error.value)
      ? sharedMessages.offline
      : sharedMessages.unavailable;
  }

  if (Option.isSome(error) && error.value instanceof BetterAuthClientError) {
    return authFailureMessage(error.value);
  }

  const tag = failureTag(cause);

  return (
    (tag === undefined ? undefined : sharedMessagesByTag.get(tag)) ??
    sharedMessages.unexpected
  );
}

const sharedMessagesByTag: ReadonlyMap<string, string> = new Map([
  ["Unauthorized", sharedMessages.signedOut],
  ["Forbidden", sharedMessages.forbidden],
  ["InternalServerError", sharedMessages.unavailable],
]);

const failureTag = (cause: Cause.Cause<unknown>) => {
  const error = Cause.findErrorOption(cause);

  return Option.isSome(error) &&
    Predicate.hasProperty(error.value, "_tag") &&
    Predicate.isString(error.value._tag)
    ? error.value._tag
    : undefined;
};

const authFailureMessage = ({ status }: BetterAuthClientError) => {
  if (status === undefined) {
    return sharedMessages.offline;
  }

  if (status === 401) {
    return sharedMessages.signedOut;
  }

  if (status === 429) {
    return sharedMessages.rateLimited;
  }

  return status >= 500 ? sharedMessages.unavailable : sharedMessages.unexpected;
};

const isTransportFailure = (error: RpcClientError.RpcClientError) =>
  Predicate.isTagged(error.reason, "HttpError") &&
  error.reason.kind === "TransportError";
