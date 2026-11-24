import { SyncCommandOperations } from "@recount/domain/sync";
import type { WorkspaceCommand } from "@recount/domain/sync";
import type { CommandOperation } from "@recount/kernel";
import { Context, Effect, Layer } from "effect";

import { FileOperations } from "#capabilities/file";
import { ImportOperations } from "#capabilities/import";
import { IntegrationOperations } from "#capabilities/integration";
import { SupportOperations } from "#capabilities/support";
import { WorkspaceInvitationManagementOperations } from "#capabilities/workspace-invitation";
import { WorkspaceMemberManagementOperations } from "#capabilities/workspace-member";

/** One Operation for each Workspace Command, so a Command without one does not compile. */
type CommandOperationsShape = {
  readonly [Tag in WorkspaceCommand["_tag"]]: CommandOperation<
    (typeof WorkspaceCommand.cases)[Tag]
  >;
};

export class CommandOperations extends Context.Service<
  CommandOperations,
  CommandOperationsShape
>()("@recount/runtime-server/CommandOperations") {
  static readonly layer = Layer.effect(
    CommandOperations,
    Effect.gen(function* () {
      const syncCommandOperations = yield* SyncCommandOperations;
      const fileOperations = yield* FileOperations;
      const importOperations = yield* ImportOperations;
      const integrationOperations = yield* IntegrationOperations;
      const supportOperations = yield* SupportOperations;

      const workspaceInvitationManagementOperations =
        yield* WorkspaceInvitationManagementOperations;

      const workspaceMemberManagementOperations =
        yield* WorkspaceMemberManagementOperations;

      return CommandOperations.of({
        ...syncCommandOperations,
        "file/CreateFile": fileOperations.create,
        "import/ApplyIntegrationImport": importOperations.applyIntegration,
        "import/ApplyImport": importOperations.apply,
        "integration/ConnectIntegration": integrationOperations.connect,
        "integration/DisconnectIntegration": integrationOperations.disconnect,
        "support/SendSupportMessage": supportOperations.sendMessage,
        "workspace-invitation/SendWorkspaceInvitation":
          workspaceInvitationManagementOperations.send,
        "workspace-invitation/ResendWorkspaceInvitation":
          workspaceInvitationManagementOperations.resend,
        "workspace-invitation/RevokeWorkspaceInvitation":
          workspaceInvitationManagementOperations.revoke,
        "workspace-member/LeaveWorkspace":
          workspaceMemberManagementOperations.leave,
        "workspace-member/SuspendWorkspaceMember":
          workspaceMemberManagementOperations.suspend,
        "workspace-member/ChangeWorkspaceMemberRole":
          workspaceMemberManagementOperations.changeRole,
      });
    })
  );
}
