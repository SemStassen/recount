import { BillingSettings } from "@recount/domain/billing";
import { WorkspaceName } from "@recount/domain/workspace";
import { generateUuid, Slug, WorkspaceId } from "@recount/kernel";
import { DateTime, Effect } from "effect";
import { Atom, AtomRegistry } from "effect/reactivity";
import { describe, expect, it, onTestFinished, vi } from "vite-plus/test";

import { listViewableProjectBurnsQuery } from "../../src/atoms/budget.ts";
import { developerClockOffsetMillisAtom } from "../../src/atoms/clock.ts";
import { appAtomRuntime } from "../../src/runtime/runtime.ts";
import { ownerWorkspaceMember } from "../harness/action.ts";
import { fakeAtomRpcClient } from "../harness/rpc-client.ts";
import { testAppLayer } from "../harness/test-app-layer.ts";

describe("monthly Project burn refresh", () => {
  it.each([
    { zone: "UTC", before: "2026-11-30T23:58:00Z" },
    { zone: "America/New_York", before: "2026-12-01T04:58:00Z" },
  ])(
    "refreshes on real and developer month changes in $zone, not every minute",
    async ({ zone, before }) => {
      vi.useFakeTimers({ now: DateTime.makeUnsafe(before).epochMilliseconds });

      const workspaceId = WorkspaceId.make(generateUuid());

      const atomRpcClient = fakeAtomRpcClient({
        "workspace-member/get-self": () => Effect.succeed(ownerWorkspaceMember),
        "billing/get": () =>
          Effect.succeed({
            settings: BillingSettings.make({}),
            hourlyRates: [],
          }),
        "workspace/list": () =>
          Effect.succeed([
            {
              id: workspaceId,
              name: WorkspaceName.make("Design"),
              slug: Slug.make("design"),
              logoUrl: null,
              timeZone: DateTime.zoneMakeNamedUnsafe(zone),
            },
          ]),
        "budget/list-project-burns": () => Effect.succeed([]),
      });

      const registry = AtomRegistry.make({
        initialValues: [
          Atom.initialValue(
            appAtomRuntime.layer,
            testAppLayer(atomRpcClient.layer)
          ),
        ],
      });

      onTestFinished(() => {
        registry.dispose();
        vi.useRealTimers();
      });

      const query = listViewableProjectBurnsQuery(workspaceId);
      registry.mount(query);
      await Effect.runPromise(AtomRegistry.getResult(registry, query));
      expect(
        atomRpcClient.calls.filter(
          ({ tag }) => tag === "budget/list-project-burns"
        )
      ).toHaveLength(1);

      await vi.advanceTimersByTimeAsync(60_000);
      expect(
        atomRpcClient.calls.filter(
          ({ tag }) => tag === "budget/list-project-burns"
        )
      ).toHaveLength(1);

      await vi.advanceTimersByTimeAsync(60_000);
      await Effect.runPromise(
        AtomRegistry.getResult(registry, query, { suspendOnWaiting: true })
      );
      expect(
        atomRpcClient.calls.filter(
          ({ tag }) => tag === "budget/list-project-burns"
        )
      ).toHaveLength(2);

      await vi.advanceTimersByTimeAsync(60_000);
      expect(
        atomRpcClient.calls.filter(
          ({ tag }) => tag === "budget/list-project-burns"
        )
      ).toHaveLength(2);

      registry.set(developerClockOffsetMillisAtom, 31 * 24 * 60 * 60 * 1000);
      await vi.advanceTimersByTimeAsync(0);
      await Effect.runPromise(
        AtomRegistry.getResult(registry, query, { suspendOnWaiting: true })
      );
      expect(
        atomRpcClient.calls.filter(
          ({ tag }) => tag === "budget/list-project-burns"
        )
      ).toHaveLength(3);
    }
  );
});
