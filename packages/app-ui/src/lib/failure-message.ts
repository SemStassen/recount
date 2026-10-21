import { Cause, Option, Predicate } from "effect";
import { RpcClientError } from "effect/rpc";

/** Transport, session, server, and decoding failures every operation shares. */
type SharedFailureTag =
  | "BadRequest"
  | "Forbidden"
  | "InternalServerError"
  | "RpcClientError"
  | "SchemaError"
  | "Unauthorized";

type FailureTag<E> = E extends { readonly _tag: infer Tag extends string }
  ? Tag
  : never;

/** Errors that belong to the operation itself rather than to transport, session, or server. */
export type DomainFailureTag<E> = Exclude<FailureTag<E>, SharedFailureTag>;

/**
 * One message per domain error the operation can fail with. Adding an error to an RPC makes
 * every caller that has no words for it fail to compile. A shared failure takes a message only
 * where the operation gives it a more specific meaning.
 */
export type FailureMessages<E> = Readonly<Record<DomainFailureTag<E>, string>> &
  Readonly<Partial<Record<Extract<FailureTag<E>, SharedFailureTag>, string>>>;

/**
 * Messages for exactly the operation's failures. A key that names no failure, such as a
 * misspelled tag or an error the RPC no longer declares, fails to compile, even when the
 * messages are declared apart from the call.
 */
export type ExactFailureMessages<E, M> = M &
  Readonly<Record<Exclude<keyof M, FailureTag<E>>, never>>;

const sharedMessages = {
  offline: "Can't reach Recount. Check your connection and try again.",
  signedOut: "Your session has ended. Sign in again to continue.",
  forbidden: "You don't have access to this.",
  unavailable: "Recount is having trouble right now. Try again in a moment.",
  unexpected: "Something went wrong. Try again.",
};

/** Explains a failed operation: the feature's words for its own errors, shared words for the rest. */
export function failureMessage<E, const M extends FailureMessages<E>>(
  cause: Cause.Cause<E>,
  messages: ExactFailureMessages<E, M>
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

const isTransportFailure = (error: RpcClientError.RpcClientError) =>
  Predicate.isTagged(error.reason, "HttpError") &&
  error.reason.kind === "TransportError";
