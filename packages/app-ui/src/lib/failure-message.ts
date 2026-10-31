import { Cause, Option, Predicate } from "effect";
import { RpcClientError } from "effect/rpc";

import { isDesktopOutdated } from "#runtime/desktop-version.ts";

type FailureTag<E> = E extends { readonly _tag: infer Tag extends string }
  ? Tag
  : never;

/**
 * Messages for the operation's failures, keyed by error tag. A failure without a message gets
 * the shared text. Each key must name a failure of the operation. A misspelled tag, or an
 * error that the RPC no longer declares, does not compile. This is also true when the
 * messages are declared apart from the call.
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
  tooManyRequests: "Too many requests. Wait a minute and try again.",
  outdated: "This version of Recount is out of date. Restart it to update.",
  unexpected: "Something went wrong. Try again.",
};

/** Explains a failed operation. It uses the feature's messages for its own errors and the shared messages for all others. */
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
    if (isDesktopOutdated(error.value)) {
      return sharedMessages.outdated;
    }

    return isTransportFailure(error.value)
      ? sharedMessages.offline
      : sharedMessages.unavailable;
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
  ["authorization/AuthorizationError", sharedMessages.forbidden],
  ["InternalServerError", sharedMessages.unavailable],
  ["TimeoutError", sharedMessages.offline],
  ["rpc/v1/TooManyRequestsError", sharedMessages.tooManyRequests],
]);

const failureTag = (cause: Cause.Cause<unknown>) => {
  const error = Cause.findErrorOption(cause);

  return Option.isSome(error) &&
    Predicate.hasProperty(error.value, "_tag") &&
    Predicate.isString(error.value._tag)
    ? error.value._tag
    : undefined;
};

const isTransportFailure = (error: RpcClientError.RpcClientError) =>
  Predicate.isTagged(error.reason, "HttpError") &&
  error.reason.kind === "TransportError";
