import type {
  EmailAddress,
  UserId,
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
 * Waits until the provider accepts the message, not until inbox delivery.
 * Local development only logs the message.
 *
 * There are no automatic retries. Infrastructure failures are defects. After a
 * failure or an interruption, acceptance can be unknown, so a retry can send
 * the message twice. Each caller decides if a failed send fails its workflow.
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
  readonly sendWorkspaceMemberSuspended: (params: {
    email: EmailAddress;
    workspace: { id: WorkspaceId; name: string };
  }) => Effect.Effect<void>;
  readonly sendSupportMessage: (params: {
    message: string;
    sender: { id: UserId; fullName: string; email: EmailAddress };
    workspaceId: WorkspaceId;
  }) => Effect.Effect<void>;
}

export class Mailer extends Context.Service<Mailer, MailerShape>()(
  "@recount/notifications-shared/Mailer"
) {}
