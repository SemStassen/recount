import {
  accountsTable,
  sessionsTable,
  usersTable,
  verificationsTable,
} from "@recount/db";
import type { Database } from "@recount/db";
import { drizzleAdapter } from "better-auth/adapters/drizzle";
import { Effect } from "effect";
import type { Context } from "effect";

type DrizzleDatabase = Context.Service.Shape<typeof Database>["drizzle"];

const isObject = (value: unknown): value is object =>
  typeof value === "object" && value !== null;

const isFunction = (
  value: unknown
): value is (...args: Array<unknown>) => unknown => typeof value === "function";

const isDrizzleEffect = (value: unknown): value is Effect.Effect<unknown> =>
  Effect.isEffect(value);

const call = (
  fn: (...args: Array<unknown>) => unknown,
  thisArg: object,
  args: Array<unknown>
): unknown => fn.apply(thisArg, args);

/**
 * Better Auth's Drizzle adapter awaits query builders. Effect Drizzle query
 * builders are Effects, so make them PromiseLike at this integration seam.
 */
const asAsyncDrizzle = <Value extends object>(value: Value): Value =>
  new Proxy(value, {
    get(target, property, receiver): unknown {
      if (property === "then" && isDrizzleEffect(target)) {
        return async (
          onFulfilled?: (value: unknown) => unknown,
          onRejected?: (reason: unknown) => unknown
        ) => await Effect.runPromise(target).then(onFulfilled, onRejected);
      }

      const member: unknown = Reflect.get(target, property, receiver);

      if (isFunction(member)) {
        return (...args: Array<unknown>) => {
          const result = call(member, target, args);
          return isObject(result) ? asAsyncDrizzle(result) : result;
        };
      }

      return isObject(member) ? asAsyncDrizzle(member) : member;
    },
  });

export const makeBetterAuthAdapter = (database: DrizzleDatabase) =>
  drizzleAdapter(asAsyncDrizzle(database), {
    provider: "pg",
    schema: {
      users: usersTable,
      sessions: sessionsTable,
      accounts: accountsTable,
      verifications: verificationsTable,
    },
  });
