import { Icons } from "@recount/ui/icons";
import { Effect } from "effect";
import { describe, expect, expectTypeOf, it } from "vite-plus/test";

import { bindAction, defineAction } from "../../src/action/action.ts";
import type { Action } from "../../src/action/action.ts";

interface TestRecord {
  readonly id: string;
  readonly name: string;
}

const openPanelAction = defineAction({
  id: "panel.open",
  label: "Open panel",
  icon: Icons.PanelRight,
  hotkey: "]",
  isAvailable: () => true,
  run: () => Effect.void,
});

const archiveRecordAction = defineAction<TestRecord>({
  id: "record.archive",
  label: (record) => `Archive ${record.name}`,
  icon: Icons.Archive,
  isAvailable: () => true,
  run: () => Effect.void,
});

const record: TestRecord = { id: "one", name: "Website" };

describe("action subjects", () => {
  it("allows actions on nothing to omit their subject", () => {
    expectTypeOf(openPanelAction).toEqualTypeOf<Action>();
    expectTypeOf(openPanelAction.label).toBeCallableWith();
    expectTypeOf(openPanelAction.confirmation).toBeCallableWith();
    expectTypeOf(openPanelAction.run).toBeCallableWith();
    expectTypeOf(openPanelAction.runKey).toBeCallableWith();
    expectTypeOf<[TestRecord]>().not.toExtend<
      Parameters<typeof openPanelAction.label>
    >();

    expect(openPanelAction.label()).toStrictEqual({
      short: "Open panel",
      full: "Open panel",
    });
    expect(openPanelAction.confirmation()).toBeNull();
    expect(openPanelAction.runKey()).toBe("panel.open");
  });

  it("requires the concrete subject on record actions", () => {
    expectTypeOf(archiveRecordAction.label).parameters.toEqualTypeOf<
      [subject: TestRecord]
    >();
    expectTypeOf(archiveRecordAction.confirmation).parameters.toEqualTypeOf<
      [subject: TestRecord]
    >();
    expectTypeOf(archiveRecordAction.run).parameters.toEqualTypeOf<
      [subject: TestRecord]
    >();
    expectTypeOf(archiveRecordAction.runKey).parameters.toEqualTypeOf<
      [subject: TestRecord]
    >();
    expectTypeOf<[]>().not.toExtend<
      Parameters<typeof archiveRecordAction.label>
    >();
    expectTypeOf<[undefined]>().not.toExtend<
      Parameters<typeof archiveRecordAction.label>
    >();
    expectTypeOf<[{ id: number }]>().not.toExtend<
      Parameters<typeof archiveRecordAction.label>
    >();
    expectTypeOf(archiveRecordAction).not.toExtend<Action>();
    expectTypeOf<
      Parameters<typeof defineAction<TestRecord>>[0]["hotkey"]
    >().toEqualTypeOf<undefined>();
    expectTypeOf<
      Pick<Parameters<typeof defineAction<{ name: string }>>[0], "runKey">
    >().toEqualTypeOf<{
      readonly runKey: (subject: { name: string }) => string;
    }>();
    expectTypeOf<[]>().not.toExtend<
      Parameters<Action<TestRecord | null>["label"]>
    >();
    expectTypeOf<[null]>().toExtend<
      Parameters<Action<TestRecord | null>["label"]>
    >();

    expect(archiveRecordAction.label(record).full).toBe("Archive Website");
    expect(archiveRecordAction.runKey(record)).toBe("record.archive:one");
  });

  it("binds a concrete subject into an action on nothing", () => {
    const bound = bindAction(archiveRecordAction, record);
    expectTypeOf(bound).toEqualTypeOf<Action>();
    expectTypeOf(bound.label).toBeCallableWith();
    expectTypeOf(bound.run).toBeCallableWith();
    expectTypeOf(bound.confirmation).toBeCallableWith();
    expectTypeOf(bound.runKey).toBeCallableWith();

    expect(bound.label()).toStrictEqual(archiveRecordAction.label(record));
    expect(bound.runKey()).toBe(archiveRecordAction.runKey(record));
  });
});
