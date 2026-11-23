import { describe, expect, expectTypeOf, it } from "@effect/vitest";
import type { UserPreferencesOperations } from "@recount/domain/identity";
import { UpdateUserPreferencesCommand } from "@recount/domain/identity";
import {
  WorkspaceNotFoundError,
  WorkspaceSlugTakenError,
} from "@recount/domain/workspace";
import {
  WorkspaceInvitationExpiredError,
  WorkspaceInvitationNotFoundError,
  WorkspaceInvitationNotPendingError,
} from "@recount/domain/workspace-invitation";
import { AuthorizationError, commandRejections } from "@recount/kernel";
import { AppRpcs } from "@recount/protocol/rpc";
import { Schema, SchemaAST, Struct } from "effect";
import type { Context, Effect } from "effect";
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
import type { WorkspaceCreationOperations } from "#capabilities/workspace";
import { CreateWorkspaceCommand } from "#capabilities/workspace";
import type { WorkspaceInvitationRecipientOperations } from "#capabilities/workspace-invitation";
import {
  AcceptWorkspaceInvitationCommand,
  ResendWorkspaceInvitationCommand,
  RevokeWorkspaceInvitationCommand,
  SendWorkspaceInvitationCommand,
} from "#capabilities/workspace-invitation";
import {
  ChangeWorkspaceMemberRoleCommand,
  LeaveWorkspaceCommand,
  SuspendWorkspaceMemberCommand,
} from "#capabilities/workspace-member";

type AppRpcTag = RpcGroup.Rpcs<typeof AppRpcs>["_tag"];

type ParityEntry =
  | {
      readonly kind: "command";
      readonly input: Schema.Top;
      readonly rejects: ReadonlyArray<Schema.Top>;
    }
  | { readonly kind: "query" }
  | { readonly kind: "push" };

function flattenErrorAsts(ast: SchemaAST.AST): ReadonlyArray<SchemaAST.AST> {
  if (SchemaAST.isNever(ast)) {
    return [];
  }

  if (SchemaAST.isUnion(ast)) {
    return ast.types.flatMap(flattenErrorAsts);
  }

  return [ast];
}

interface StructShape {
  readonly fields: Readonly<Record<string, SchemaAST.AST>>;
  readonly indexSignatures: ReadonlyArray<SchemaAST.IndexSignature>;
  readonly checks: SchemaAST.AST["checks"];
  readonly encoding: SchemaAST.AST["encoding"];
}

function extractStructShape(ast: SchemaAST.AST): StructShape {
  if (SchemaAST.isVoid(ast)) {
    return {
      fields: {},
      indexSignatures: [],
      checks: undefined,
      encoding: undefined,
    };
  }

  if (!SchemaAST.isObjects(ast)) {
    throw new Error(`Expected Objects or Void AST, got ${ast._tag}`);
  }

  return {
    fields: Object.fromEntries(
      ast.propertySignatures.map(({ name, type }) => [String(name), type])
    ),
    indexSignatures: ast.indexSignatures,
    checks: ast.checks,
    encoding: ast.encoding,
  };
}

const acceptInvitationRejections = [
  AuthorizationError,
  WorkspaceNotFoundError,
  WorkspaceInvitationNotFoundError,
  WorkspaceInvitationNotPendingError,
  WorkspaceInvitationExpiredError,
] as const;

const createWorkspaceRejections = [WorkspaceSlugTakenError] as const;

const parityByRpc = {
  "activity/get": { kind: "query" },
  "activity/list": { kind: "query" },
  "billing/get": { kind: "query" },
  "budget/list-project-burns": { kind: "query" },
  "client/get": { kind: "query" },
  "client/list": { kind: "query" },
  "file/create": {
    kind: "command",
    input: Schema.Struct(
      Struct.omit(CreateFileCommand.fields.input.fields, ["id"])
    ),
    rejects: commandRejections(CreateFileCommand),
  },
  "import/apply-integration": {
    kind: "command",
    input: ApplyIntegrationImportCommand.fields.input,
    rejects: commandRejections(ApplyIntegrationImportCommand),
  },
  "import/list-external-scopes": { kind: "query" },
  "import/preview": { kind: "query" },
  "import/apply": {
    kind: "command",
    input: ApplyImportCommand.fields.input,
    rejects: commandRejections(ApplyImportCommand),
  },
  "integration/connect": {
    kind: "command",
    input: Schema.Struct(
      Struct.omit(ConnectIntegrationCommand.fields.input.fields, ["id"])
    ),
    rejects: commandRejections(ConnectIntegrationCommand),
  },
  "integration/disconnect": {
    kind: "command",
    input: DisconnectIntegrationCommand.fields.input,
    rejects: commandRejections(DisconnectIntegrationCommand),
  },
  "integration/list": { kind: "query" },
  "project/get": { kind: "query" },
  "project/list": { kind: "query" },
  "spend/list": { kind: "query" },
  "support/send-message": {
    kind: "command",
    input: SendSupportMessageCommand.fields.input,
    rejects: commandRejections(SendSupportMessageCommand),
  },
  "sync/push": { kind: "push" },
  "time-entry/list": { kind: "query" },
  "user-preferences/get": { kind: "query" },
  "user-preferences/update": {
    kind: "command",
    input: UpdateUserPreferencesCommand.fields.patch,
    rejects: [],
  },
  "workspace-invitation/get": { kind: "query" },
  "workspace-invitation/list-pending": { kind: "query" },
  "workspace-invitation/send": {
    kind: "command",
    input: Schema.Struct(
      Struct.omit(SendWorkspaceInvitationCommand.fields.input.fields, ["id"])
    ),
    rejects: commandRejections(SendWorkspaceInvitationCommand),
  },
  "workspace-invitation/resend": {
    kind: "command",
    input: ResendWorkspaceInvitationCommand.fields.input,
    rejects: commandRejections(ResendWorkspaceInvitationCommand),
  },
  "workspace-invitation/revoke": {
    kind: "command",
    input: RevokeWorkspaceInvitationCommand.fields.input,
    rejects: commandRejections(RevokeWorkspaceInvitationCommand),
  },
  "workspace-invitation/accept": {
    kind: "command",
    input: AcceptWorkspaceInvitationCommand,
    rejects: acceptInvitationRejections,
  },
  "workspace-member/get-self": { kind: "query" },
  "workspace-member/list": { kind: "query" },
  "workspace-member/change-role": {
    kind: "command",
    input: ChangeWorkspaceMemberRoleCommand.fields.input,
    rejects: commandRejections(ChangeWorkspaceMemberRoleCommand),
  },
  "workspace-member/leave": {
    kind: "command",
    input: LeaveWorkspaceCommand.fields.input,
    rejects: commandRejections(LeaveWorkspaceCommand),
  },
  "workspace-member/suspend": {
    kind: "command",
    input: SuspendWorkspaceMemberCommand.fields.input,
    rejects: commandRejections(SuspendWorkspaceMemberCommand),
  },
  "workspace/create": {
    kind: "command",
    input: Schema.Struct(Struct.omit(CreateWorkspaceCommand.fields, ["id"])),
    rejects: createWorkspaceRejections,
  },
  "workspace/list": { kind: "query" },
} satisfies Record<AppRpcTag, ParityEntry>;

const commandParityCases = Object.entries(parityByRpc).flatMap(([tag, entry]) =>
  entry.kind === "command" ? [[tag, entry.input, entry.rejects] as const] : []
);

describe("RPC payload, error, and server Command parity", () => {
  it("classifies every RPC in AppRpcs", () => {
    expect(Object.keys(parityByRpc).toSorted()).toStrictEqual(
      [...AppRpcs.requests.keys()].toSorted()
    );
  });

  it("matches un-tagged user Command rejections against their Operations", () => {
    expectTypeOf<
      Effect.Error<
        ReturnType<
          Context.Service.Shape<typeof UserPreferencesOperations>["update"]
        >
      >
    >().toEqualTypeOf<never>();

    expectTypeOf<
      Effect.Error<
        ReturnType<
          Context.Service.Shape<typeof WorkspaceCreationOperations>["create"]
        >
      >
    >().toEqualTypeOf<(typeof createWorkspaceRejections)[number]["Type"]>();

    expectTypeOf<
      Effect.Error<
        ReturnType<
          Context.Service.Shape<
            typeof WorkspaceInvitationRecipientOperations
          >["accept"]
        >
      >
    >().toEqualTypeOf<(typeof acceptInvitationRejections)[number]["Type"]>();
  });

  it.each(commandParityCases)(
    "%s payload, AST refinements, and errors match its server Command",
    (tag, commandInput, rejects) => {
      const rpc = AppRpcs.requests.get(tag);

      if (rpc === undefined) {
        throw new Error(`Missing RPC ${tag} in AppRpcs`);
      }

      const rpcShape = extractStructShape(rpc.payloadSchema.ast);
      const commandShape = extractStructShape(commandInput.ast);

      expect(Object.keys(rpcShape.fields).toSorted()).toStrictEqual(
        Object.keys(commandShape.fields).toSorted()
      );
      expect(rpcShape.indexSignatures).toStrictEqual(
        commandShape.indexSignatures
      );
      expect(rpcShape.checks).toStrictEqual(commandShape.checks);
      expect(rpcShape.encoding).toStrictEqual(commandShape.encoding);

      for (const [name, fieldAst] of Object.entries(rpcShape.fields)) {
        expect(fieldAst).toStrictEqual(commandShape.fields[name]);
      }

      const normalizedRpcPayload = SchemaAST.isVoid(rpc.payloadSchema.ast)
        ? Schema.Struct({})
        : rpc.payloadSchema;

      expect(Schema.toJsonSchemaDocument(normalizedRpcPayload)).toStrictEqual(
        Schema.toJsonSchemaDocument(commandInput)
      );
      expect(
        Schema.toJsonSchemaDocument(Schema.toType(normalizedRpcPayload))
      ).toStrictEqual(Schema.toJsonSchemaDocument(Schema.toType(commandInput)));

      const rpcErrorAsts = new Set(flattenErrorAsts(rpc.errorSchema.ast));

      const commandErrorAsts = new Set(
        rejects.flatMap((schema) => flattenErrorAsts(schema.ast))
      );

      expect(rpcErrorAsts).toStrictEqual(commandErrorAsts);
    }
  );
});
