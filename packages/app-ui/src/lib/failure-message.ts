import { ProviderUnavailableError } from "@recount/domain/connector";
import {
  AuthorizationError,
  IdempotencyConflictError,
  IdempotencyExpiredError,
  TooManyRequestsError,
  WorkspaceAccessDeniedError,
  WorkspaceBusyError,
} from "@recount/kernel";
import { outdatedDesktopStatus } from "@recount/protocol/rpc/desktop-version";
import { UnknownRejection } from "@recount/protocol/rpc/sync";
import { Cause, Option, Predicate, Schema } from "effect";
import type { Types } from "effect";
import { HttpApiError } from "effect/http-api";
import { RpcClientError } from "effect/rpc";

import { AuthClientError } from "#runtime/auth-client.ts";

import { isTransportFailure, rpcClientStatus } from "./rpc-client-error.ts";

const errorTag = <Tag extends string>(schema: {
  readonly fields: {
    // oxlint-disable-next-line anti-slop-effect/no-manual-tagged-type -- Structural constraint reading the literal _tag from any TaggedError schema.
    readonly _tag: { readonly schema: { readonly literal: Tag } };
  };
}): Tag => schema.fields._tag.schema.literal;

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

const idempotencyConflictTag = errorTag(IdempotencyConflictError);
const idempotencyExpiredTag = errorTag(IdempotencyExpiredError);

const sharedMessagesByTag: ReadonlyMap<string, string> = new Map([
  [errorTag(HttpApiError.Unauthorized), sharedMessages.signedOut],
  [errorTag(WorkspaceAccessDeniedError), sharedMessages.forbidden],
  [errorTag(AuthorizationError), sharedMessages.forbidden],
  [errorTag(WorkspaceBusyError), sharedMessages.workspaceBusy],
  [errorTag(HttpApiError.InternalServerError), sharedMessages.unavailable],
  [new Cause.TimeoutError()._tag, sharedMessages.offline],
  ["AuthTransportError", sharedMessages.offline],
  [errorTag(TooManyRequestsError), sharedMessages.tooManyRequests],
  [errorTag(ProviderUnavailableError), sharedMessages.providerUnavailable],
  [errorTag(UnknownRejection), sharedMessages.outdatedClient],
]);

type FailureClassification =
  | { readonly kind: "interrupt"; readonly message: string }
  | { readonly kind: "expected"; readonly message: string }
  | { readonly kind: "unexpected"; readonly message: string }
  | {
      readonly kind: "domain";
      readonly tag: string | undefined;
      readonly message: string;
    };

function classifyFailure(cause: Cause.Cause<unknown>): FailureClassification {
  if (Cause.hasInterruptsOnly(cause)) {
    return { kind: "interrupt", message: sharedMessages.unexpected };
  }

  const error = Cause.findErrorOption(cause);

  if (Option.isNone(error)) {
    return { kind: "unexpected", message: sharedMessages.unexpected };
  }

  if (
    Schema.is(AuthClientError)(error.value) &&
    error.value.code === "SESSION_NOT_FRESH"
  ) {
    return {
      kind: "expected",
      message: "Sign out and sign in again to manage your sessions.",
    };
  }

  if (Schema.is(RpcClientError.RpcClientError)(error.value)) {
    if (isTransportFailure(error.value)) {
      return { kind: "expected", message: sharedMessages.offline };
    }

    if (rpcClientStatus(error.value) === outdatedDesktopStatus) {
      return { kind: "expected", message: sharedMessages.outdatedClient };
    }

    return { kind: "unexpected", message: sharedMessages.unavailable };
  }

  const tag = failureTag(cause);

  if (tag === idempotencyConflictTag || tag === idempotencyExpiredTag) {
    return { kind: "unexpected", message: sharedMessages.unavailable };
  }

  if (error.value instanceof Schema.SchemaError) {
    return { kind: "unexpected", message: sharedMessages.unexpected };
  }

  const sharedMessage =
    tag === undefined ? undefined : sharedMessagesByTag.get(tag);

  if (sharedMessage !== undefined) {
    return { kind: "expected", message: sharedMessage };
  }

  return { kind: "domain", tag, message: sharedMessages.unexpected };
}

export function shouldReportFailure(
  cause: Cause.Cause<unknown>,
  errorMessages?: Readonly<Record<string, string | undefined>>
): boolean {
  const classified = classifyFailure(cause);

  if (classified.kind === "unexpected") {
    return true;
  }

  if (classified.kind === "domain") {
    if (errorMessages === undefined) {
      return false;
    }

    return (
      classified.tag === undefined ||
      errorMessages[classified.tag] === undefined
    );
  }

  return false;
}

export function sharedFailureMessage(cause: Cause.Cause<unknown>): string {
  return classifyFailure(cause).message;
}

export type PartialFailureMessages<E> = Readonly<
  Partial<Record<Types.Tags<E>, string>>
>;

/**
 * Messages for the operation's failures, keyed by error tag. A failure without a message gets
 * the shared text. Each key must name a failure of the operation. A misspelled tag, or an
 * error that the RPC no longer declares, does not compile. This is also true when the
 * messages are declared apart from the call.
 */
export type FailureMessages<E, M> = M &
  Readonly<Record<Exclude<keyof M, Types.Tags<E>>, never>>;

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
