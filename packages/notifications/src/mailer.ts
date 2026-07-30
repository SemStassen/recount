import type {
  Email,
  WorkspaceId,
  WorkspaceInvitationId,
} from "@recount/kernel";
import { Layer, Context, Effect } from "effect";

interface MailerShape {
  sendSignInOtp: (params: { email: Email; otp: string }) => Effect.Effect<void>;
  sendEmailVerificationOtp: (params: {
    email: Email;
    otp: string;
  }) => Effect.Effect<void>;
  sendPasswordResetOtp: (params: {
    email: Email;
    otp: string;
  }) => Effect.Effect<void>;
  sendWorkspaceInvitation: (params: {
    email: Email;
    workspace: {
      id: WorkspaceId;
      name: string;
    };
    inviterName: string;
    invitationId: WorkspaceInvitationId;
  }) => Effect.Effect<void>;
}

export class Mailer extends Context.Service<Mailer, MailerShape>()(
  "@recount/shared/Mailer"
) {
  static readonly layerDev = Layer.effect(
    Mailer,
    Effect.succeed(
      Mailer.of({
        sendSignInOtp: (params) => Effect.logInfo("sendSignInOtp", params),
        sendEmailVerificationOtp: (params) =>
          Effect.logInfo("sendEmailVerificationOtp", params),
        sendPasswordResetOtp: (params) =>
          Effect.logInfo("sendPasswordResetOtp", params),
        sendWorkspaceInvitation: (params) =>
          Effect.logInfo("sendWorkspaceInvitation", params),
      })
    )
  );
}
