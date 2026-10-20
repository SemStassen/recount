import { assert, describe, it } from "@effect/vitest";
import { Effect } from "effect";

import {
  Account,
  AccountOpened,
  InsufficientFundsError,
  MoneyWithdrawn,
  WithdrawMoney,
} from "../tests/fixtures/account.ts";
import * as Story from "./story.ts";

describe("stories", () => {
  it.effect("returns the decided events and the state after them", () =>
    Effect.gen(function* () {
      const outcome = yield* Story.given(Account, [
        new AccountOpened({ owner: "sam" }),
      ]).when(WithdrawMoney, { amount: 0 });

      assert.deepStrictEqual(outcome.events, [
        new MoneyWithdrawn({ amount: 0 }),
      ]);
      assert.deepStrictEqual(outcome.state, { isOpen: true, balance: 0 });
    })
  );

  it.effect("fails with the command's rejection", () =>
    Effect.gen(function* () {
      const rejection = yield* Effect.flip(
        Story.given(Account, [new AccountOpened({ owner: "sam" })]).when(
          WithdrawMoney,
          { amount: 10 }
        )
      );

      assert.deepStrictEqual(
        rejection,
        new InsufficientFundsError({ balance: 0 })
      );
    })
  );
});
