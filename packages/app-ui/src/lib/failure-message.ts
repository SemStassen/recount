import { Cause, Option, Predicate, Schema } from "effect";
import { RpcClientError } from "effect/rpc";

import { reportUnexpectedFailure } from "#runtime/runtime.ts";

import { isTransportFailure } from "./is-transport-failure.ts";

const sharedMessages = {
  offline: "Can't reach Recount. Check your connection and try again.",
  signedOut: "Your session has ended. Sign in again to continue.",
  forbidden: "You don't have access to this.",
  unavailable: "Recount is having trouble right now. Try again in a moment.",
  workspaceBusy: "This Workspace is busy right now. Try again in a moment.",
  providerUnavailable:
    "The provider is having trouble right now. Try again in a moment.",
  outdatedClient:
    "A newer version of Recount is required for this action. Refresh or update the app.",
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

const sharedMessagesByTag: ReadonlyMap<string, string> = new Map([
  ["Unauthorized", sharedMessages.signedOut],
  ["Forbidden", sharedMessages.forbidden],
  ["auth/WorkspaceAccessDeniedError", sharedMessages.forbidden],
  ["authorization/AuthorizationError", sharedMessages.forbidden],
  ["workspace/WorkspaceBusyError", sharedMessages.workspaceBusy],
  ["InternalServerError", sharedMessages.unavailable],
  ["TimeoutError", sharedMessages.offline],
  ["BetterAuthTransportError", sharedMessages.offline],
  ["rate-limits/TooManyRequestsError", sharedMessages.tooManyRequests],
  ["connector/ProviderUnavailableError", sharedMessages.providerUnavailable],
  ["sync/UnknownRejection", sharedMessages.outdatedClient],
  ["sync/CommandFailedError", sharedMessages.unavailable],
]);

// A failure that only gets the generic text was not expected, so it is also reported.
export function sharedFailureMessage(cause: Cause.Cause<unknown>): string {
  const error = Cause.findErrorOption(cause);

  if (
    Option.isSome(error) &&
    Schema.is(RpcClientError.RpcClientError)(error.value)
  ) {
    if (isTransportFailure(error.value)) {
      return sharedMessages.offline;
    }

    // Any other client failure means the request or response was not what the contract says.
    reportUnexpectedFailure(cause);

    return sharedMessages.unavailable;
  }

  const tag = failureTag(cause);

  const sharedMessage =
    tag === undefined ? undefined : sharedMessagesByTag.get(tag);

  if (sharedMessage !== undefined) {
    return sharedMessage;
  }

  reportUnexpectedFailure(cause);

  return sharedMessages.unexpected;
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
