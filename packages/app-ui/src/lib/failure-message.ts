import { Cause, Option, Predicate, Schema } from "effect";
import { RpcClientError } from "effect/rpc";

const sharedMessages = {
  offline: "Can't reach Recount. Check your connection and try again.",
  signedOut: "Your session has ended. Sign in again to continue.",
  forbidden: "You don't have access to this.",
  unavailable: "Recount is having trouble right now. Try again in a moment.",
  tooManyRequests: "Too many requests. Wait a minute and try again.",
  unexpected: "Something went wrong. Try again.",
};

const failureTag = (cause: Cause.Cause<unknown>): string | undefined => {
  const error = Cause.findErrorOption(cause);

  if (
    Option.isSome(error) &&
    Predicate.hasProperty(error.value, "_tag") &&
    Predicate.isString(error.value._tag)
  ) {
    return error.value._tag;
  }

  return undefined;
};

const isTransportFailure = (error: RpcClientError.RpcClientError) =>
  Predicate.isTagged(error.reason, "HttpError") &&
  error.reason.kind === "TransportError";

const sharedMessagesByTag: ReadonlyMap<string, string> = new Map([
  ["Unauthorized", sharedMessages.signedOut],
  ["Forbidden", sharedMessages.forbidden],
  ["authorization/AuthorizationError", sharedMessages.forbidden],
  ["InternalServerError", sharedMessages.unavailable],
  ["TimeoutError", sharedMessages.offline],
  ["BetterAuthTransportError", sharedMessages.offline],
  ["rpc/v1/TooManyRequestsError", sharedMessages.tooManyRequests],
]);

export function isUnexpectedFailure(cause: Cause.Cause<unknown>): boolean {
  const error = Cause.findErrorOption(cause);

  if (Option.isNone(error)) {
    return !Cause.hasInterruptsOnly(cause);
  }

  if (Schema.is(RpcClientError.RpcClientError)(error.value)) {
    return !isTransportFailure(error.value);
  }

  return error.value instanceof Schema.SchemaError;
}

export function sharedFailureMessage(cause: Cause.Cause<unknown>): string {
  const error = Cause.findErrorOption(cause);

  if (
    Option.isSome(error) &&
    Schema.is(RpcClientError.RpcClientError)(error.value)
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

type FailureTag<E> = E extends { readonly _tag: infer Tag extends string }
  ? Tag
  : never;

export type PartialFailureMessages<E> = Readonly<
  Partial<Record<FailureTag<E>, string>>
>;

/**
 * Messages for the operation's failures, keyed by error tag. A failure without a message gets
 * the shared text. Each key must name a failure of the operation. A misspelled tag, or an
 * error that the RPC no longer declares, does not compile. This is also true when the
 * messages are declared apart from the call.
 */
export type FailureMessages<E, M> = M &
  Readonly<Record<Exclude<keyof M, FailureTag<E>>, never>>;

export function failureMessage<E, const M extends PartialFailureMessages<E>>(
  cause: Cause.Cause<E>,
  messages?: FailureMessages<E, M>
): string {
  const tag = failureTag(cause);

  const domainMessages: Readonly<Partial<Record<string, string>>> =
    messages ?? {};

  const domainMessage = tag === undefined ? undefined : domainMessages[tag];

  return domainMessage ?? sharedFailureMessage(cause);
}
