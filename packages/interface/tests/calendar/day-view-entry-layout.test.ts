import { TimeEntryId, WorkspaceMemberId } from "@recount/kernel";
import { CompletedTimeEntry } from "@recount/modules/time-tracking";
import { DateTime } from "effect";
import { describe, expect, it } from "vite-plus/test";

import { layoutDayViewEntries } from "../../src/features/calendar/day-view-entry-layout.ts";

const zone = DateTime.zoneMakeNamedUnsafe("Europe/Amsterdam");

const day = DateTime.setZone(DateTime.makeUnsafe("2026-09-26T12:00:00Z"), zone);

function entry(id: number, start: string, end: string) {
  const uuid = `018f0000-0000-7000-8000-${id.toString().padStart(12, "0")}`;

  return CompletedTimeEntry.make({
    id: TimeEntryId.make(uuid),
    workspaceMemberId: WorkspaceMemberId.make(
      `018f0000-0000-7000-8001-${id.toString().padStart(12, "0")}`
    ),
    projectId: null,
    activityId: null,
    startedAt: DateTime.makeUnsafe(start),
    stoppedAt: DateTime.makeUnsafe(end),
  });
}

describe("day view entry layout", () => {
  it("reuses a lane for an entry that starts when its previous entry ends", () => {
    const first = entry(1, "2026-09-26T07:00:00Z", "2026-09-26T08:00:00Z");

    const overlapping = entry(
      2,
      "2026-09-26T07:30:00Z",
      "2026-09-26T08:30:00Z"
    );

    const reusesFirstLane = entry(
      3,
      "2026-09-26T08:00:00Z",
      "2026-09-26T09:00:00Z"
    );

    const layouts = layoutDayViewEntries(
      [first, overlapping, reusesFirstLane],
      day
    );

    expect(layouts.get(first.id)).toMatchObject({
      top: "37.5%",
      height: "4.166666666666666%",
    });
    expect(layouts.get(first.id)).toMatchObject({ left: "0%", width: "50%" });
    expect(layouts.get(overlapping.id)).toMatchObject({
      left: "50%",
      width: "50%",
    });
    expect(layouts.get(reusesFirstLane.id)).toMatchObject({
      left: "0%",
      width: "50%",
    });
  });

  it("gives entries in separate overlap clusters the full day column", () => {
    const first = entry(4, "2026-09-26T07:00:00Z", "2026-09-26T08:00:00Z");
    const next = entry(5, "2026-09-26T08:00:00Z", "2026-09-26T09:00:00Z");

    const layouts = layoutDayViewEntries([first, next], day);

    expect(layouts.get(first.id)).toMatchObject({ left: "0%", width: "100%" });
    expect(layouts.get(next.id)).toMatchObject({ left: "0%", width: "100%" });
  });
});
