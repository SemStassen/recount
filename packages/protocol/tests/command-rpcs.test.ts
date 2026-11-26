import { describe, expect, it } from "@effect/vitest";
import { SyncCommand } from "@recount/domain/sync";
import {
  CommandId,
  generateUuid,
  isUserCommand,
  isWorkspaceCommand,
  WorkspaceAccessDeniedError,
  WorkspaceBusyError,
} from "@recount/kernel";
import { Schema } from "effect";

import { AppRpcs } from "#rpc/index.ts";
import { WorkspaceRpcMiddleware } from "#rpc/middleware.ts";
import { CommandOutcome, UnknownRejection } from "#rpc/sync.ts";

import { domainEntryPoints } from "./harness/domain-entry-points.ts";

const commandRpcs = [...AppRpcs.requests.values()].flatMap((rpc) => {
  const command = rpc.payloadSchema;

  if (!isWorkspaceCommand(command) && !isUserCommand(command)) {
    return [];
  }

  return [{ rpc, command }];
});

const domainCommandTags = Object.values(domainEntryPoints).flatMap((module) =>
  Object.values(module).flatMap((exported) => {
    if (isWorkspaceCommand(exported) || isUserCommand(exported)) {
      return [exported.tag];
    }

    return [];
  })
);

const errorMembers = (schema: Schema.Top): ReadonlyArray<Schema.Top> => {
  if ("members" in schema && Array.isArray(schema.members)) {
    return schema.members.flatMap((member: Schema.Top) => errorMembers(member));
  }

  return [schema];
};

describe("Command RPCs", () => {
  it("assigns every domain Command once to either SyncCommand or an AppRpcs Action", () => {
    expect(new Set(domainCommandTags).size).toBe(domainCommandTags.length);

    const syncTags = new Set<string>(
      SyncCommand.members.map((command) => command.tag)
    );

    const rpcTags = new Set<string>(commandRpcs.map(({ rpc }) => rpc._tag));

    const unassigned = domainCommandTags.filter(
      (tag) => !syncTags.has(tag) && !rpcTags.has(tag)
    );

    const duplicated = domainCommandTags.filter(
      (tag) => syncTags.has(tag) && rpcTags.has(tag)
    );

    expect(unassigned).toStrictEqual([]);
    expect(duplicated).toStrictEqual([]);
  });

  it.each(commandRpcs.map(({ rpc, command }) => [rpc._tag, rpc, command]))(
    "%s is named by its Command, matches its middleware, and declares its errors",
    (_tag, rpc, command) => {
      expect(rpc._tag).toBe(command.tag);

      const isWorkspace = isWorkspaceCommand(command);

      expect(
        [...rpc.middlewares].some(
          (middleware) => middleware.key === WorkspaceRpcMiddleware.key
        )
      ).toBe(isWorkspace);

      const allowedExtras = new Set<Schema.Top>(
        isWorkspace
          ? [WorkspaceAccessDeniedError, WorkspaceBusyError]
          : [WorkspaceBusyError]
      );

      const declared = new Set(errorMembers(rpc.errorSchema));
      const expected = errorMembers(command.error);

      for (const member of expected) {
        expect(declared.has(member)).toBe(true);
      }

      for (const member of declared) {
        expect(expected.includes(member) || allowedExtras.has(member)).toBe(
          true
        );
      }
    }
  );

  it("decodes unrecognized future rejection tags in CommandOutcome to UnknownRejection", () => {
    const OutcomeFromJson = Schema.fromJsonString(CommandOutcome);
    const commandId = CommandId.make(generateUuid());

    const decoded = Schema.decodeSync(OutcomeFromJson)(
      `{"_tag":"Rejected","commandId":"${commandId}","error":{"_tag":"future/SomeNewRejectionError","extraField":"ignored"}}`
    );

    expect(decoded).toStrictEqual(
      CommandOutcome.cases.Rejected.make({
        commandId,
        error: new UnknownRejection({ tag: "future/SomeNewRejectionError" }),
      })
    );
  });
});
