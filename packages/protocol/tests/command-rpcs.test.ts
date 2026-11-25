import { describe, expect, it } from "@effect/vitest";
import { SyncCommand, UnknownRejection } from "@recount/domain/sync";
import {
  CommandId,
  generateUuid,
  WorkspaceAccessDeniedError,
  WorkspaceBusyError,
} from "@recount/kernel";
import { Predicate, Schema } from "effect";

import { AppRpcs } from "#rpc/index.ts";
import { CommandOutcome } from "#rpc/sync.ts";

import { domainEntryPoints } from "./harness/domain-entry-points.ts";

// A Command carries its `tag` and `error`, so an RPC whose payload has both submits a Command.
const commandRpcs = [...AppRpcs.requests.values()].flatMap((rpc) => {
  const command = rpc.payloadSchema;

  if (
    !("tag" in command) ||
    !("error" in command) ||
    !Schema.isSchema(command.error)
  ) {
    return [];
  }

  return [{ rpc, command: { tag: command.tag, error: command.error } }];
});

const domainCommandTags = Object.values(domainEntryPoints).flatMap((module) =>
  Object.values(module).flatMap((exported) => {
    if (
      Predicate.isObject(exported) &&
      Predicate.hasProperty(exported, "tag") &&
      Predicate.isString(exported.tag) &&
      Predicate.hasProperty(exported, "error")
    ) {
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
  it("assigns every domain Command to either SyncCommand or an AppRpcs Action", () => {
    const syncTags = new Set<string>(Object.keys(SyncCommand.cases));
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
    "%s is named by its Command and declares its errors",
    (_tag, rpc, command) => {
      expect(rpc._tag).toBe(command.tag);

      const allowedExtras = new Set<Schema.Top>([
        WorkspaceAccessDeniedError,
        WorkspaceBusyError,
      ]);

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
