import {
  BillingSettings,
  HourlyRate,
  SetHourlyRateCommand,
} from "@recount/domain/billing";
import { Effect, Schema } from "effect";
import { Tool } from "effect/ai";

import { BillingQueries } from "#capabilities/billing";

import {
  makeMcpToolDefinition,
  makeSyncCommandMcpToolDefinition,
  readAnnotations,
  destructiveUpdateAnnotations,
} from "../mcp-tool-definition.ts";

const BillingOverview = Schema.Struct({
  settings: BillingSettings,
  hourlyRates: Schema.Array(HourlyRate),
});

export const billingTools = {
  get_billing: makeMcpToolDefinition({
    name: "get_billing",
    title: "Get Billing",
    description:
      "Get the Workspace Billing Settings and Hourly Rates (Admin or Owner).",
    permissions: ["billing:read"],
    annotations: readAnnotations,
    parameters: Tool.EmptyParams,
    success: BillingOverview,
    run: Effect.fnUntraced(function* () {
      const billingQueries = yield* BillingQueries;

      return yield* billingQueries.get;
    }),
  }),

  set_hourly_rate: makeSyncCommandMcpToolDefinition(SetHourlyRateCommand, {
    name: "set_hourly_rate",
    title: "Set Hourly Rate",
    description:
      "Set or clear (null) the Hourly Rate for the Workspace, a Client, or a Project (Admin or Owner).",
    annotations: destructiveUpdateAnnotations,
    mapSuccess: {
      schema: Schema.Struct({ hourlyRate: SetHourlyRateCommand.success }),
      map: (hourlyRate) => ({ hourlyRate }),
    },
  }),
} as const;
