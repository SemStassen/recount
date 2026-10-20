import { Cause, Option, Predicate } from "effect";
import { RpcClientError } from "effect/rpc";

/** Transport, session, server, and decoding failures every operation shares. */
type SharedFailureTag =
  | "BadRequest"
  | "Forbidden"
  | "InternalServerError"
  | "NotFound"
  | "RpcClientError"
  | "SchemaError"
  | "Unauthorized";

type FailureTag<E> = E extends { readonly _tag: infer Tag extends string }
  ? Tag
  : never;

/**
 * One message per domain error the operation can fail with. Adding an error to an RPC makes
 * every caller that has no words for it fail to compile. A shared failure takes a message only
 * where the operation gives it a more specific meaning.
 */
export type FailureMessages<E> = Readonly<
  Record<Exclude<FailureTag<E>, SharedFailureTag>, string>
> &
  Readonly<Partial<Record<Extract<FailureTag<E>, SharedFailureTag>, string>>>;

const sharedMessages = {
  offline: "You're offline. Check your connection and try again.",
  signedOut: "Your session has ended. Sign in again to continue.",
  forbidden: "You don't have access to this.",
  unavailable: "Recount is having trouble right now. Try again in a moment.",
  unexpected: "Something went wrong. Try again.",
};

/** Explains a failed operation: the feature's words for its own errors, shared words for the rest. */
export function failureMessage<E>(
  cause: Cause.Cause<E>,
  messages: FailureMessages<E>
): string {
  const error = Cause.findErrorOption(cause);

  if (
    Option.isNone(error) ||
    !Predicate.hasProperty(error.value, "_tag") ||
    !Predicate.isString(error.value._tag)
  ) {
    return sharedMessages.unexpected;
  }

  const tag = error.value._tag;

  const domainMessages: Readonly<Partial<Record<string, string>>> = messages;
  const domainMessage = domainMessages[tag];

  if (domainMessage !== undefined) {
    return domainMessage;
  }

  switch (tag) {
    case "RpcClientError": {
      return error.value instanceof RpcClientError.RpcClientError &&
        isTransportFailure(error.value)
        ? sharedMessages.offline
        : sharedMessages.unavailable;
    }

    case "Unauthorized": {
      return sharedMessages.signedOut;
    }

    case "Forbidden": {
      return sharedMessages.forbidden;
    }

    case "InternalServerError": {
      return sharedMessages.unavailable;
    }

    default: {
      return sharedMessages.unexpected;
    }
  }
}

const isTransportFailure = (error: RpcClientError.RpcClientError) =>
  Predicate.isTagged(error.reason, "HttpError") &&
  error.reason.kind === "TransportError";
