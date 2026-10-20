import * as PgEventStore from "@recount/event-sourcing/postgres";

import { TimeEntriesProjection } from "../capabilities/time-tracking/adapters.ts";

/** The event store with every inline projection, so each command updates its read models atomically. */
export const EventStorePgLayer = PgEventStore.layer({
  projections: [TimeEntriesProjection],
});
