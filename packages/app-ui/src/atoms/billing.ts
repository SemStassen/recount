import { BillingSettings, HourlyRate } from "@recount/domain/billing";
import { Schema } from "effect";

import { AppRpcClient } from "#runtime/rpc-client.ts";

import { workspaceReactivityKeys } from "./reactivity-keys.ts";
import { workspaceMutation, workspaceQuery } from "./workspace-rpc.ts";

const billingReactivityKeys = workspaceReactivityKeys("billing");

const Billing = Schema.Struct({
  settings: BillingSettings,
  hourlyRates: Schema.Array(HourlyRate),
});

export type Billing = typeof Billing.Type;

export const getBillingQuery = workspaceQuery("v1/billing/get", {
  schema: Billing,
  reactivityKeys: billingReactivityKeys,
});

export const setHourlyRateMutation = workspaceMutation(
  AppRpcClient.mutation("v1/billing/set-hourly-rate"),
  {
    schema: Schema.NullOr(HourlyRate),
    reactivityKeys: billingReactivityKeys,
  }
);

export const updateBillingSettingsMutation = workspaceMutation(
  AppRpcClient.mutation("v1/billing/update-settings"),
  {
    schema: BillingSettings,
    reactivityKeys: billingReactivityKeys,
  }
);
