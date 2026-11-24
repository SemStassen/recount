import { describe, expect, it } from "@effect/vitest";
import {
  AuthorizationError,
  CommandId,
  generateUuid,
  WorkspaceCommand,
  workspaceMembersWith,
} from "@recount/kernel";
import { Schema } from "effect";

import {
  deterministicCommandId,
  makeCommandOutcome,
  UnknownRejection,
} from "../src/contract/index.ts";

class ItemNotFoundError extends Schema.TaggedError<ItemNotFoundError>()(
  "item/ItemNotFoundError",
  { itemId: Schema.String }
) {}

const DeleteItemCommand = WorkspaceCommand(
  "item/DeleteItem",
  { itemId: Schema.String },
  {
    access: workspaceMembersWith("manageProjects"),
    rejects: [ItemNotFoundError],
  }
);

const Outcome = makeCommandOutcome([DeleteItemCommand]);
const OutcomeWire = Schema.fromJsonString(Outcome);

describe(makeCommandOutcome, () => {
  it("decodes known rejection tags into their domain error instances", () => {
    const commandId = CommandId.make(generateUuid());

    const decoded = Schema.decodeSync(OutcomeWire)(
      `{"_tag":"Rejected","commandId":"${commandId}","error":{"_tag":"item/ItemNotFoundError","itemId":"item-1"}}`
    );

    expect(decoded).toStrictEqual(
      Outcome.cases.Rejected.make({
        commandId,
        error: new ItemNotFoundError({ itemId: "item-1" }),
      })
    );

    const authDecoded = Schema.decodeSync(OutcomeWire)(
      `{"_tag":"Rejected","commandId":"${commandId}","error":{"_tag":"authorization/AuthorizationError"}}`
    );

    expect(authDecoded).toStrictEqual(
      Outcome.cases.Rejected.make({
        commandId,
        error: new AuthorizationError(),
      })
    );
  });

  it("decodes unrecognized future rejection tags into UnknownRejection", () => {
    const commandId = CommandId.make(generateUuid());

    const decoded = Schema.decodeSync(OutcomeWire)(
      `{"_tag":"Rejected","commandId":"${commandId}","error":{"_tag":"item/FutureConstraintError","limit":10,"nested":{"reason":"added in newer server"}}}`
    );

    expect(decoded).toStrictEqual(
      Outcome.cases.Rejected.make({
        commandId,
        error: new UnknownRejection({ tag: "item/FutureConstraintError" }),
      })
    );
  });

  it("rejects malformed payloads for known rejection tags", () => {
    const commandId = CommandId.make(generateUuid());

    expect(() =>
      Schema.decodeSync(OutcomeWire)(
        `{"_tag":"Rejected","commandId":"${commandId}","error":{"_tag":"item/ItemNotFoundError"}}`
      )
    ).toThrow(Schema.SchemaError);
  });

  it("decodes Failed outcomes for conflict and internal reasons", () => {
    const commandId = CommandId.make(generateUuid());

    expect(
      Schema.decodeSync(OutcomeWire)(
        `{"_tag":"Failed","commandId":"${commandId}","reason":"conflict"}`
      )
    ).toStrictEqual(
      Outcome.cases.Failed.make({ commandId, reason: "conflict" })
    );

    expect(
      Schema.decodeSync(OutcomeWire)(
        `{"_tag":"Failed","commandId":"${commandId}","reason":"internal"}`
      )
    ).toStrictEqual(
      Outcome.cases.Failed.make({ commandId, reason: "internal" })
    );
  });
});

describe(deterministicCommandId, () => {
  it("produces the same valid CommandId for a given namespace and step key", () => {
    const namespace = generateUuid();
    const first = deterministicCommandId(namespace, "client:create:1");
    const second = deterministicCommandId(namespace, "client:create:1");

    expect(first).toBe(second);
    expect(Schema.is(CommandId)(first)).toBe(true);
  });
});
