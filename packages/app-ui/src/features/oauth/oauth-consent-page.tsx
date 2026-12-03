import { useAtom } from "@effect/atom-react";
import { parseOauthScopes } from "@recount/kernel";
import type { OauthScope, WorkspaceId } from "@recount/kernel";
import { Button } from "@recount/ui/button";
import { Field, FieldLabel } from "@recount/ui/field";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectItemIndicator,
  SelectItemText,
  SelectTrigger,
  SelectValue,
} from "@recount/ui/select";
import {
  $color,
  $fontSize,
  $fontWeight,
  $radius,
  $spacing,
} from "@recount/ui/tokens.stylex";
import * as stylex from "@stylexjs/stylex";
import { getRouteApi } from "@tanstack/react-router";
import { Array, Effect, Exit, Option, String } from "effect";
import { useState } from "react";

import {
  listWorkspacesQuery,
  setLastActiveWorkspaceMutation,
} from "#atoms/workspace.ts";
import { useExitToast } from "#hooks/use-exit-toast.ts";
import { useQuerySuspense } from "#hooks/use-query-suspense.ts";
import { BetterAuthClient } from "#runtime/better-auth-client.ts";
import { appAtomRuntime } from "#runtime/runtime.ts";

const consentRoute = getRouteApi("/_authenticated/oauth/consent");

const oauthScopeDescriptors = {
  "activity:read": {
    label: "Read activities",
    description: "List workspace activities.",
  },
  "billing:read": {
    label: "Read billing",
    description: "Read workspace billing settings and hourly rates.",
  },
  "budget:read": {
    label: "Read project budgets",
    description: "Read project budgets and burn summaries.",
  },
  "client:read": {
    label: "Read clients",
    description: "List workspace clients.",
  },
  "project:read": {
    label: "Read projects",
    description: "List projects in the workspace.",
  },
  "spend:read": {
    label: "Read spends",
    description: "List workspace spend records.",
  },
  "time-entry:read-own": {
    label: "Read your time entries",
    description: "Read your own time entries.",
  },
  "time-entry:write-own": {
    label: "Manage your time entries",
    description: "Create, update, and delete your own time entries.",
  },
  "workspace-member:read": {
    label: "Read workspace members",
    description: "List workspace members and their roles.",
  },
} satisfies Record<
  OauthScope,
  { readonly label: string; readonly description: string }
>;

interface SubmitOauthConsentInput {
  readonly isAccepted: boolean;
  readonly rawScope: string | undefined;
}

const submitOauthConsentMutation = appAtomRuntime.fn(
  Effect.fnUntraced(function* ({
    isAccepted,
    rawScope,
  }: SubmitOauthConsentInput) {
    const betterAuthClient = yield* BetterAuthClient;

    // Better Auth's built-in redirectPlugin follows { redirect: true, url } automatically.
    yield* betterAuthClient.use(
      async (client) =>
        await client.oauth2.consent({
          accept: isAccepted,
          ...(isAccepted &&
            rawScope !== undefined &&
            rawScope !== "" && { scope: rawScope }),
        })
    );
  })
);

const styles = stylex.create({
  root: {
    paddingBlock: $spacing[12],
    paddingInline: $spacing[4],
    display: "flex",
    justifyContent: "center",
    width: "100%",
  },
  card: {
    padding: $spacing[6],
    borderColor: $color.border,
    borderRadius: $radius.lg,
    borderStyle: "solid",
    borderWidth: "1px",
    gap: $spacing[4],
    backgroundColor: $color.card,
    display: "flex",
    flexDirection: "column",
    maxWidth: "440px",
    width: "100%",
  },
  title: {
    fontSize: $fontSize.lg,
    fontWeight: $fontWeight.medium,
  },
  subtitle: {
    color: $color.mutedForeground,
    fontSize: $fontSize.sm,
  },
  scopeList: {
    margin: 0,
    padding: 0,
    gap: $spacing[2],
    listStyle: "none",
    display: "flex",
    flexDirection: "column",
  },
  scopeItem: {
    padding: $spacing[3],
    borderColor: $color.border,
    borderRadius: $radius.md,
    borderStyle: "solid",
    borderWidth: "1px",
    gap: $spacing[1],
    display: "flex",
    flexDirection: "column",
  },
  scopeLabel: {
    fontSize: $fontSize.sm,
    fontWeight: $fontWeight.medium,
  },
  scopeDescription: {
    color: $color.mutedForeground,
    fontSize: $fontSize.xs,
  },
  emptyText: {
    color: $color.mutedForeground,
    fontSize: $fontSize.sm,
  },
  actions: {
    gap: $spacing[2],
    display: "flex",
    justifyContent: "flex-end",
  },
});

export function OauthConsentPage() {
  const { client_id: clientId, scope: rawScope } = consentRoute.useSearch();
  const { auth } = consentRoute.useRouteContext();
  const workspaces = useQuerySuspense(listWorkspacesQuery);
  const exitToast = useExitToast();

  const [workspaceSwitchResult, setLastActiveWorkspace] = useAtom(
    setLastActiveWorkspaceMutation,
    { mode: "promiseExit" }
  );

  const [consentResult, submitConsent] = useAtom(submitOauthConsentMutation, {
    mode: "promiseExit",
  });

  const isSubmitting = workspaceSwitchResult.waiting || consentResult.waiting;

  const defaultWorkspaceId = Array.findFirst(
    workspaces,
    ({ id }) => id === auth.session.lastActiveWorkspaceId
  ).pipe(
    Option.orElse(() => Array.head(workspaces)),
    Option.map(({ id }) => id),
    Option.getOrUndefined
  );

  const [selectedWorkspaceId, setSelectedWorkspaceId] = useState<
    WorkspaceId | undefined
  >(defaultWorkspaceId);

  const validClientId =
    clientId !== undefined && String.isNonEmpty(clientId)
      ? clientId
      : undefined;

  if (validClientId === undefined) {
    return (
      <div {...stylex.props(styles.root)}>
        <div {...stylex.props(styles.card)}>
          <h1 {...stylex.props(styles.title)}>Invalid authorization request</h1>
          <p {...stylex.props(styles.subtitle)}>
            This authorization link is missing a client identifier. Restart the
            connection from your application.
          </p>
        </div>
      </div>
    );
  }

  const clientDisplayName = URL.parse(validClientId)?.host ?? validClientId;
  const scopes = parseOauthScopes(rawScope ?? "");

  const requestsOfflineAccess = (rawScope ?? "")
    .split(/\s+/u)
    .includes("offline_access");

  const workspaceItems = workspaces.map((workspace) => ({
    label: workspace.name,
    value: workspace.id,
  }));

  const handleDecision = async (isAccepted: boolean) => {
    if (isAccepted && selectedWorkspaceId !== undefined) {
      const workspaceExit = await setLastActiveWorkspace({
        workspaceId: selectedWorkspaceId,
      });

      exitToast(workspaceExit, { failure: "Could not select workspace" });

      if (Exit.isFailure(workspaceExit)) {
        return;
      }
    }

    const consentExit = await submitConsent({ isAccepted, rawScope });

    exitToast(consentExit, { failure: "Could not complete authorization" });
  };

  return (
    <div {...stylex.props(styles.root)}>
      <div {...stylex.props(styles.card)}>
        <h1 {...stylex.props(styles.title)}>Authorize access</h1>
        <p {...stylex.props(styles.subtitle)}>
          <strong>{clientDisplayName}</strong> is requesting access to a
          workspace.
        </p>

        <Field>
          <FieldLabel>Workspace</FieldLabel>
          {workspaces.length === 0 ? (
            <p {...stylex.props(styles.emptyText)}>
              Create a workspace before authorizing an application.
            </p>
          ) : (
            <Select
              items={workspaceItems}
              value={selectedWorkspaceId ?? null}
              onValueChange={(value) => {
                if (value !== null) {
                  setSelectedWorkspaceId(value);
                }
              }}
            >
              <SelectTrigger aria-label="Workspace">
                <SelectValue placeholder="Select a workspace" />
              </SelectTrigger>
              <SelectContent>
                {workspaceItems.map((item) => (
                  <SelectItem key={item.value} value={item.value}>
                    <SelectItemText>{item.label}</SelectItemText>
                    <SelectItemIndicator />
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
          )}
        </Field>

        {(scopes.length > 0 || requestsOfflineAccess) && (
          <ul {...stylex.props(styles.scopeList)}>
            {scopes.map((scope) => {
              const descriptor = oauthScopeDescriptors[scope];

              return (
                <li key={scope} {...stylex.props(styles.scopeItem)}>
                  <span {...stylex.props(styles.scopeLabel)}>
                    {descriptor.label}
                  </span>
                  <span {...stylex.props(styles.scopeDescription)}>
                    {descriptor.description}
                  </span>
                </li>
              );
            })}
            {requestsOfflineAccess && (
              <li key="offline_access" {...stylex.props(styles.scopeItem)}>
                <span {...stylex.props(styles.scopeLabel)}>
                  Keep access active
                </span>
                <span {...stylex.props(styles.scopeDescription)}>
                  Refresh access automatically until you revoke this grant.
                </span>
              </li>
            )}
          </ul>
        )}

        <div {...stylex.props(styles.actions)}>
          <Button
            disabled={isSubmitting}
            onClick={() => {
              void handleDecision(false);
            }}
            type="button"
            variant="secondary"
          >
            Deny
          </Button>
          <Button
            disabled={isSubmitting || selectedWorkspaceId === undefined}
            onClick={() => {
              void handleDecision(true);
            }}
            type="button"
          >
            {isSubmitting ? "Authorizing…" : "Approve"}
          </Button>
        </div>
      </div>
    </div>
  );
}
