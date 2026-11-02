import { describe, expect, test } from "@effect/vitest";

import { reportsPerCase } from "./lint-fixture.ts";

describe("no-await-in-arguments", () => {
  test("rejects an await passed straight to a function", () => {
    const reports = reportsPerCase("no-await-in-arguments", {
      allowed: [
        `async function f() { const exit = await push(command); exitToast(exit, {}); }`,
        `async function f() { return await push(command); }`,
      ],
      rejected: [
        `async function f() { exitToast(await push(command), {}); }`,
        `async function f() { new Response(await body()); }`,
      ],
    });

    expect(reports.allowed).toStrictEqual([0, 0]);
    expect(reports.rejected).toStrictEqual([1, 1]);
  });
});
