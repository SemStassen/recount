import { describe, expect, it } from "@effect/vitest";
import { UpdateUserPreferencesCommand } from "@recount/domain/identity";
import { AppRpcs } from "@recount/protocol/rpc";
import { Schema, Struct } from "effect";
import type { RpcGroup } from "effect/rpc";

import { CreateFileCommand } from "#capabilities/file";
import {
  ApplyImportCommand,
  ApplyIntegrationImportCommand,
} from "#capabilities/import";
import {
  ConnectIntegrationCommand,
  DisconnectIntegrationCommand,
} from "#capabilities/integration";
import { SendSupportMessageCommand } from "#capabilities/support";
import { CreateWorkspaceCommand } from "#capabilities/workspace";
import {
  AcceptWorkspaceInvitationCommand,
  ResendWorkspaceInvitationCommand,
  RevokeWorkspaceInvitationCommand,
  SendWorkspaceInvitationCommand,
} from "#capabilities/workspace-invitation";
import {
  ChangeWorkspaceMemberRoleCommand,
  SuspendWorkspaceMemberCommand,
} from "#capabilities/workspace-member";

type AppRpcTag = RpcGroup.Rpcs<typeof AppRpcs>["_tag"];

const commandInputsByRpc: ReadonlyArray<
  readonly [tag: AppRpcTag, commandInput: Schema.Top]
> = [
  [
    "file/create",
    Schema.Struct(Struct.omit(CreateFileCommand.fields.input.fields, ["id"])),
  ],
  ["import/apply-integration", ApplyIntegrationImportCommand.fields.input],
  ["import/apply", ApplyImportCommand.fields.input],
  [
    "integration/connect",
    Schema.Struct(
      Struct.omit(ConnectIntegrationCommand.fields.input.fields, ["id"])
    ),
  ],
  ["integration/disconnect", DisconnectIntegrationCommand.fields.input],
  ["support/send-message", SendSupportMessageCommand.fields.input],
  ["user-preferences/update", UpdateUserPreferencesCommand.fields.patch],
  [
    "workspace-invitation/send",
    Schema.Struct(
      Struct.omit(SendWorkspaceInvitationCommand.fields.input.fields, ["id"])
    ),
  ],
  [
    "workspace-invitation/resend",
    ResendWorkspaceInvitationCommand.fields.input,
  ],
  [
    "workspace-invitation/revoke",
    RevokeWorkspaceInvitationCommand.fields.input,
  ],
  ["workspace-invitation/accept", AcceptWorkspaceInvitationCommand],
  [
    "workspace-member/change-role",
    ChangeWorkspaceMemberRoleCommand.fields.input,
  ],
  ["workspace-member/suspend", SuspendWorkspaceMemberCommand.fields.input],
  [
    "workspace/create",
    Schema.Struct(Struct.omit(CreateWorkspaceCommand.fields, ["id"])),
  ],
];

describe("RPC payload and server Command input parity", () => {
  it.each(commandInputsByRpc)(
    "%s payload matches its server Command input schema",
    (tag, commandInput) => {
      const rpc = AppRpcs.requests.get(tag);

      expect(rpc).toBeDefined();

      if (rpc === undefined) {
        return;
      }

      expect(Schema.toJsonSchemaDocument(rpc.payloadSchema)).toStrictEqual(
        Schema.toJsonSchemaDocument(commandInput)
      );
      expect(
        Schema.toJsonSchemaDocument(Schema.toType(rpc.payloadSchema))
      ).toStrictEqual(Schema.toJsonSchemaDocument(Schema.toType(commandInput)));
    }
  );
});
