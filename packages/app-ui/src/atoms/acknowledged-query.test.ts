import { Option } from "effect";
import { AsyncResult, Atom, AtomRegistry } from "effect/reactivity";
import { describe, expect, it } from "vite-plus/test";

import {
  acknowledge,
  acknowledgedQuery,
  removeById,
  upsertById,
} from "./acknowledged-query.ts";

interface Row {
  readonly id: string;
  readonly name: string;
}

const first: Row = { id: "1", name: "First" };

const second: Row = { id: "2", name: "Second" };

describe("acknowledged queries", () => {
  it("shows an acknowledged change until the source settles again", () => {
    const registry = AtomRegistry.make();
    const source = Atom.make(AsyncResult.success<ReadonlyArray<Row>>([first]));
    const query = acknowledgedQuery(source);

    try {
      registry.mount(query);
      acknowledge(
        query,
        upsertById(second.id, () => second)
      )(registry);
      expect(AsyncResult.value(registry.get(query))).toStrictEqual(
        Option.some([first, second])
      );

      // The refetch the mutation starts still carries the pre-mutation rows.
      registry.set(source, AsyncResult.success([first], { waiting: true }));
      expect(registry.get(query)).toMatchObject({
        value: [first, second],
        waiting: true,
      });

      const renamed = { ...first, name: "Renamed" };
      registry.set(source, AsyncResult.success([renamed]));
      expect(AsyncResult.value(registry.get(query))).toStrictEqual(
        Option.some([renamed])
      );
    } finally {
      registry.dispose();
    }
  });

  it("leaves queries alone until they have a value", () => {
    const registry = AtomRegistry.make();
    const source = Atom.make(AsyncResult.initial<ReadonlyArray<Row>>(true));
    const query = acknowledgedQuery(source);

    try {
      registry.mount(query);
      acknowledge(query, removeById(first.id))(registry);
      expect(registry.get(query)).toStrictEqual(AsyncResult.initial(true));
    } finally {
      registry.dispose();
    }
  });

  it("replaces rows in place and appends new ones", () => {
    const renamed = { ...first, name: "Renamed" };

    expect(upsertById(first.id, () => renamed)([first, second])).toStrictEqual([
      renamed,
      second,
    ]);
    expect(upsertById(second.id, () => second)([first])).toStrictEqual([
      first,
      second,
    ]);
    expect(removeById(first.id)([first, second])).toStrictEqual([second]);
  });
});
