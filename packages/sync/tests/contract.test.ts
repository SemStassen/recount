import { describe, expect, it } from "@effect/vitest";
import {
  AuthorizationError,
  CommandId,
  generateUuid,
  WorkspaceCommand,
  workspaceMembersWith,
} from "@recount/kernel";
import { Schema } from "effect";

import { makeCommandOutcome, UnknownRejection } from "../src/contract/index.ts";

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

  it("decodes Failed outcomes", () => {
    const commandId = CommandId.make(generateUuid());

    expect(
      Schema.decodeSync(OutcomeWire)(
        `{"_tag":"Failed","commandId":"${commandId}"}`
      )
    ).toStrictEqual(Outcome.cases.Failed.make({ commandId }));
  });
});
