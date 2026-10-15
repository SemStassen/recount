import type {
  EmailAddress,
  WorkspaceId,
  WorkspaceInvitationId,
} from "@recount/kernel";
import type { Effect } from "effect";
import { Context } from "effect";

interface OtpParams {
  email: EmailAddress;
  otp: string;
}

/**
 * Await provider acceptance, not inbox delivery; local development only logs.
 * No automatic retries. Infrastructure failures are defects, and failure or
 * interruption can leave acceptance unknown. Retrying may duplicate a message.
 * Callers own whether submission failure fails their workflow.
 */
export interface MailerShape {
  readonly sendSignInOtp: (params: OtpParams) => Effect.Effect<void>;
  readonly sendEmailVerificationOtp: (params: OtpParams) => Effect.Effect<void>;
  readonly sendPasswordResetOtp: (params: OtpParams) => Effect.Effect<void>;
  readonly sendWorkspaceInvitation: (params: {
    email: EmailAddress;
    workspace: { id: WorkspaceId; name: string };
    inviterName: string;
    invitationId: WorkspaceInvitationId;
  }) => Effect.Effect<void>;
}

export class Mailer extends Context.Service<Mailer, MailerShape>()(
  "@recount/notifications-shared/Mailer"
) {}
