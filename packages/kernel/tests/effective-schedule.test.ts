import { describe, expect, it } from "@effect/vitest";
import { Option, Order } from "effect";

import * as CalendarDate from "#calendar-date.ts";
import * as CalendarMonth from "#calendar-month.ts";
import { makeEffectiveSchedule } from "#effective-schedule.ts";

interface Entry<Point> {
  readonly effectiveFrom: Point | null;
  readonly label: string;
}

interface Axis<Point extends string> {
  readonly name: string;
  readonly make: (value: string) => Point;
  readonly before: string;
  readonly first: string;
  readonly middle: string;
  readonly last: string;
  readonly after: string;
}

const dateAxis: Axis<CalendarDate.CalendarDate> = {
  name: "CalendarDate",
  make: (value) => CalendarDate.make(value),
  before: "2026-02-28",
  first: "2026-03-01",
  middle: "2026-06-01",
  last: "2026-07-01",
  after: "2026-12-31",
};

const monthAxis: Axis<CalendarMonth.CalendarMonth> = {
  name: "CalendarMonth",
  make: (value) => CalendarMonth.make(value),
  before: "2026-02",
  first: "2026-03",
  middle: "2026-06",
  last: "2026-07",
  after: "2026-12",
};

const hasAmount = (row: { readonly label: string }) => row.label !== "cleared";

describe.each([dateAxis, monthAxis])("effective schedule on $name", (axis) => {
  const { make } = axis;
  const schedule = makeEffectiveSchedule<ReturnType<typeof make>>(Order.String);
  const point = (value: string) => make(value);

  const entry = (
    effectiveFrom: string | null,
    label: string
  ): Entry<ReturnType<typeof make>> => ({
    effectiveFrom: effectiveFrom === null ? null : point(effectiveFrom),
    label,
  });

  const base = entry(null, "base");
  const early = entry(axis.first, "early");
  const late = entry(axis.last, "late");
  const shuffled = [late, base, early];

  const labelOf = (found: Option.Option<Entry<ReturnType<typeof make>>>) =>
    Option.getOrNull(Option.map(found, ({ label }) => label));

  describe("sorting", () => {
    it("puts the row from the beginning first, then ascending points", () => {
      const sorted = schedule.toSorted([
        late,
        early,
        base,
        entry(axis.middle, "middle"),
      ]);

      expect(sorted.map(({ label }) => label)).toStrictEqual([
        "base",
        "early",
        "middle",
        "late",
      ]);
    });

    it("does not mutate the input array", () => {
      const input = [late, early, base];
      schedule.toSorted(input);

      expect(input).toStrictEqual([late, early, base]);
    });
  });

  describe("at and atSorted", () => {
    it("returns none for an empty schedule", () => {
      expect(Option.isNone(schedule.at([], point(axis.first)))).toBe(true);
      expect(Option.isNone(schedule.atSorted([], point(axis.first)))).toBe(
        true
      );
    });

    it("returns none before the earliest dated entry when no base entry exists", () => {
      expect(
        Option.isNone(schedule.at([early, late], point(axis.before)))
      ).toBe(true);
    });

    it("picks the base entry before any dated entry, and each dated entry on or after its point", () => {
      const sorted = schedule.toSorted(shuffled);

      for (const lookup of [
        (atPoint: ReturnType<typeof make>) => schedule.at(shuffled, atPoint),
        (atPoint: ReturnType<typeof make>) =>
          schedule.atSorted(sorted, atPoint),
      ]) {
        expect(labelOf(lookup(point(axis.before)))).toBe("base");
        expect(labelOf(lookup(point(axis.first)))).toBe("early");
        expect(labelOf(lookup(point(axis.middle)))).toBe("early");
        expect(labelOf(lookup(point(axis.last)))).toBe("late");
        expect(labelOf(lookup(point(axis.after)))).toBe("late");
      }
    });
  });

  describe("nextAfter", () => {
    it("returns the earliest strictly later dated entry", () => {
      expect(labelOf(schedule.nextAfter(shuffled, point(axis.before)))).toBe(
        "early"
      );
      expect(labelOf(schedule.nextAfter(shuffled, point(axis.first)))).toBe(
        "late"
      );
      expect(labelOf(schedule.nextAfter(shuffled, point(axis.middle)))).toBe(
        "late"
      );
      expect(
        Option.isNone(schedule.nextAfter(shuffled, point(axis.last)))
      ).toBe(true);
    });

    it("ignores the null base entry", () => {
      expect(
        Option.isNone(schedule.nextAfter([base], point(axis.before)))
      ).toBe(true);
    });
  });

  describe("duplicate points (consistent last-row-wins)", () => {
    const rate = entry(axis.first, "rate");
    const cleared = entry(axis.first, "cleared");
    const duplicateSchedule = [rate, cleared];

    it("agrees across at, atSorted, nextAfter, hasFrom, and statusesAt", () => {
      const sorted = schedule.toSorted(duplicateSchedule);

      expect(labelOf(schedule.at(duplicateSchedule, point(axis.first)))).toBe(
        "cleared"
      );
      expect(labelOf(schedule.atSorted(sorted, point(axis.first)))).toBe(
        "cleared"
      );
      expect(
        labelOf(schedule.nextAfter(duplicateSchedule, point(axis.before)))
      ).toBe("cleared");
      expect(
        schedule.hasFrom(duplicateSchedule, point(axis.before), hasAmount)
      ).toBe(false);
      expect(schedule.hasFrom(duplicateSchedule, null, hasAmount)).toBe(false);

      const statusOf = schedule.statusesAt(
        duplicateSchedule,
        point(axis.first)
      );

      expect(statusOf(rate)).toBe("past");
      expect(statusOf(cleared)).toBe("current");
    });
  });

  describe("hasFrom", () => {
    it("checks active entry at fromPoint and any strictly later entry", () => {
      const entries = [base, entry(axis.last, "cleared")];

      expect(schedule.hasFrom(entries, null, hasAmount)).toBe(true);
      expect(schedule.hasFrom(entries, point(axis.before), hasAmount)).toBe(
        true
      );
      expect(schedule.hasFrom(entries, point(axis.middle), hasAmount)).toBe(
        true
      );
      expect(schedule.hasFrom(entries, point(axis.last), hasAmount)).toBe(
        false
      );
      expect(schedule.hasFrom(entries, point(axis.after), hasAmount)).toBe(
        false
      );
    });

    it("is true when a later entry satisfies the predicate even if none is active at fromPoint", () => {
      expect(schedule.hasFrom([late], point(axis.before), hasAmount)).toBe(
        true
      );
    });
  });

  describe("statusesAt", () => {
    it("classifies entries as past, current, or upcoming relative to atPoint", () => {
      const statusBefore = schedule.statusesAt(shuffled, point(axis.before));
      expect(statusBefore(base)).toBe("current");
      expect(statusBefore(early)).toBe("upcoming");
      expect(statusBefore(late)).toBe("upcoming");

      const statusMiddle = schedule.statusesAt(shuffled, point(axis.middle));
      expect(statusMiddle(base)).toBe("past");
      expect(statusMiddle(early)).toBe("current");
      expect(statusMiddle(late)).toBe("upcoming");

      const statusAfter = schedule.statusesAt(shuffled, point(axis.after));
      expect(statusAfter(base)).toBe("past");
      expect(statusAfter(early)).toBe("past");
      expect(statusAfter(late)).toBe("current");
    });
  });
});

describe("custom point order", () => {
  interface MonthPoint {
    readonly year: number;
    readonly month: number;
    readonly note: string;
  }

  const byYearMonth: Order.Order<MonthPoint> = Order.combine(
    Order.mapInput(Order.Number, (p: MonthPoint) => p.year),
    Order.mapInput(Order.Number, (p: MonthPoint) => p.month)
  );

  const schedule = makeEffectiveSchedule(byYearMonth);

  it("compares status using the supplied order rather than structural equality", () => {
    const entryA = {
      effectiveFrom: { year: 2026, month: 3, note: "stored" },
      label: "stored",
    };

    const equivalentCopy = {
      effectiveFrom: { year: 2026, month: 3, note: "different-metadata" },
      label: "copy",
    };

    const statusOf = schedule.statusesAt([entryA], {
      year: 2026,
      month: 5,
      note: "query",
    });

    expect(statusOf(entryA)).toBe("current");
    expect(statusOf(equivalentCopy)).toBe("current");
  });
});
