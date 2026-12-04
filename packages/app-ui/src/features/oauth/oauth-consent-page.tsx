import { useAtom } from "@effect/atom-react";
import { parseOauthScopes } from "@recount/kernel";
import type { OauthScope, WorkspaceId } from "@recount/kernel";
import { Button } from "@recount/ui/button";
import { Field, FieldLabel } from "@recount/ui/field";
import { Icons } from "@recount/ui/icons";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectItemIndicator,
  SelectItemText,
  SelectTrigger,
  SelectValue,
} from "@recount/ui/select";
import { Separator } from "@recount/ui/separator";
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
import type { ReactNode } from "react";

import {
  listWorkspacesQuery,
  setLastActiveWorkspaceMutation,
} from "#atoms/workspace.ts";
import { useExitToast } from "#hooks/use-exit-toast.ts";
import { useQuerySuspense } from "#hooks/use-query-suspense.ts";
import { BetterAuthClient } from "#runtime/better-auth-client.ts";
import { appAtomRuntime } from "#runtime/runtime.ts";

const consentRoute = getRouteApi("/_authenticated/oauth/consent");

const oauthScopeKindLabels = {
  view: "Can view",
  change: "Can change",
};

type OauthScopeKind = keyof typeof oauthScopeKindLabels;

const oauthScopeDescriptors = {
  "activity:read": { kind: "view", label: "Activities" },
  "billing:read": { kind: "view", label: "Billing settings and hourly rates" },
  "budget:read": { kind: "view", label: "Project budgets and burn" },
  "client:read": { kind: "view", label: "Clients" },
  "project:read": { kind: "view", label: "Projects" },
  "spend:read": { kind: "view", label: "Spend" },
  "time-entry:read-own": { kind: "view", label: "Your time entries" },
  "time-entry:write-own": {
    kind: "change",
    label: "Your time entries (create, edit and delete)",
  },
  "workspace-member:read": { kind: "view", label: "Members and their roles" },
} satisfies Record<
  OauthScope,
  { readonly kind: OauthScopeKind; readonly label: string }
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
    gap: $spacing[6],
    backgroundColor: $color.card,
    display: "flex",
    flexDirection: "column",
    maxWidth: "420px",
    width: "100%",
  },
  stack: {
    gap: $spacing[2],
    display: "flex",
    flexDirection: "column",
  },
  title: {
    color: $color.foreground,
    fontSize: $fontSize.xl,
    fontWeight: $fontWeight.medium,
    lineHeight: 1.3,
    textWrap: "balance",
  },
  clientName: {
    fontWeight: $fontWeight.bold,
  },
  mutedText: {
    color: $color.mutedForeground,
    fontSize: $fontSize.sm,
  },
  permissions: {
    padding: $spacing[4],
    borderColor: $color.border,
    borderRadius: $radius.lg,
    borderStyle: "solid",
    borderWidth: "1px",
    gap: $spacing[4],
    display: "flex",
    flexDirection: "column",
  },
  sectionLabel: {
    color: $color.mutedForeground,
    fontSize: $fontSize.xs,
    fontWeight: $fontWeight.medium,
  },
  permissionList: {
    listStyle: "none",
  },
  permission: {
    gap: $spacing[2],
    alignItems: "center",
    display: "flex",
    fontSize: $fontSize.sm,
  },
  permissionIcon: {
    color: $color.mutedForeground,
    flexShrink: 0,
  },
  footnote: {
    color: $color.mutedForeground,
    fontSize: $fontSize.xs,
  },
  actions: {
    gap: $spacing[2],
    display: "grid",
    gridTemplateColumns: "1fr 1fr",
  },
});

interface OauthPermissionProps {
  children: ReactNode;
}

function OauthPermission({ children }: OauthPermissionProps) {
  return (
    <li {...stylex.props(styles.permission)}>
      <Icons.Check xstyle={styles.permissionIcon} />
      {children}
    </li>
  );
}

interface OauthScopeSectionProps {
  kind: OauthScopeKind;
  scopes: ReadonlyArray<OauthScope>;
}

function OauthScopeSection({ kind, scopes }: OauthScopeSectionProps) {
  const sectionScopes = scopes.filter(
    (scope) => oauthScopeDescriptors[scope].kind === kind
  );

  if (sectionScopes.length === 0) {
    return null;
  }

  return (
    <div {...stylex.props(styles.stack)}>
      <h2 {...stylex.props(styles.sectionLabel)}>
        {oauthScopeKindLabels[kind]}
      </h2>
      <ul {...stylex.props(styles.stack, styles.permissionList)}>
        {sectionScopes.map((scope) => (
          <OauthPermission key={scope}>
            {oauthScopeDescriptors[scope].label}
          </OauthPermission>
        ))}
      </ul>
    </div>
  );
}

interface OauthRedirectNoticeProps {
  redirectUri: string | undefined;
}

function OauthRedirectNotice({ redirectUri }: OauthRedirectNoticeProps) {
  const redirectUrl = URL.parse(redirectUri ?? "");

  // A custom-scheme redirect (myapp://callback) has a host that names nothing the user knows.
  if (redirectUrl?.protocol !== "https:" && redirectUrl?.protocol !== "http:") {
    return null;
  }

  return (
    <p {...stylex.props(styles.footnote)}>
      You&apos;ll be sent back to {redirectUrl.host} after you choose.
    </p>
  );
}

export function OauthConsentPage() {
  const {
    client_id: clientId,
    redirect_uri: redirectUri,
    scope: rawScope,
  } = consentRoute.useSearch();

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
          <div {...stylex.props(styles.stack)}>
            <h1 {...stylex.props(styles.title)}>
              Invalid authorization request
            </h1>
            <p {...stylex.props(styles.mutedText)}>
              This authorization link is missing a client identifier. Restart
              the connection from your application.
            </p>
          </div>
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
        <div {...stylex.props(styles.stack)}>
          <h1 {...stylex.props(styles.title)}>
            <strong {...stylex.props(styles.clientName)}>
              {clientDisplayName}
            </strong>{" "}
            wants to access your workspace
          </h1>
          <p {...stylex.props(styles.mutedText)}>
            Signed in as {auth.user.email}
          </p>
        </div>

        <Field>
          <FieldLabel>Workspace</FieldLabel>
          {workspaces.length === 0 ? (
            <p {...stylex.props(styles.mutedText)}>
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
          <div {...stylex.props(styles.permissions)}>
            <OauthScopeSection kind="view" scopes={scopes} />
            <OauthScopeSection kind="change" scopes={scopes} />
            {requestsOfflineAccess && (
              <>
                {scopes.length > 0 && <Separator />}
                <ul {...stylex.props(styles.stack, styles.permissionList)}>
                  <OauthPermission>
                    Stays connected until you revoke access
                  </OauthPermission>
                </ul>
              </>
            )}
          </div>
        )}

        <OauthRedirectNotice redirectUri={redirectUri} />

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
            {isSubmitting ? "Allowing…" : "Allow access"}
          </Button>
        </div>
      </div>
    </div>
  );
}
