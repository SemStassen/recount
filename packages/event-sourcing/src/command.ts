import type { Schema } from "effect";

import type * as Event from "./event.ts";
import type * as Rejection from "./rejection.ts";

/**
 * A request to change one aggregate instance. It declares its input, the
 * events it may record and the rejections it may return; the aggregate that
 * lists it decides it.
 */
export interface Command<
  Name extends string,
  Input extends Schema.Top,
  Events extends ReadonlyArray<Event.Any>,
  Rejects extends ReadonlyArray<Rejection.Any>,
> {
  readonly name: Name;
  readonly input: Input;
  readonly events: Events;
  readonly rejects: Rejects;
}

export type Any = Command<
  string,
  Schema.Top,
  ReadonlyArray<Event.Any>,
  ReadonlyArray<Rejection.Any>
>;

/** The decoded input of a command. */
export type InputOf<C extends Any> = C["input"]["Type"];

/** The events a command may record. */
export type EventOf<C extends Any> = C["events"][number]["Type"];

/** The rejections a command may return. */
export type RejectionOf<C extends Any> = C["rejects"][number]["Type"];

export const make = <
  const Name extends string,
  Input extends Schema.Top,
  const Events extends ReadonlyArray<Event.Any>,
  const Rejects extends ReadonlyArray<Rejection.Any>,
>(
  name: Name,
  options: {
    readonly input: Input;
    readonly events: Events;
    readonly rejects: Rejects;
  }
): Command<Name, Input, Events, Rejects> => ({ name, ...options });
