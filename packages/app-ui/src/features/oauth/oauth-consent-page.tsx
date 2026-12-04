import { useAtom } from "@effect/atom-react";
import { parseOauthScopes } from "@recount/kernel";
import type { OauthScope, WorkspaceId } from "@recount/kernel";
import { Button } from "@recount/ui/button";
import { Checkbox } from "@recount/ui/checkbox";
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

interface SubmitOauthConsentInput {
  readonly isAccepted: boolean;
  readonly scope: string;
}

const submitOauthConsentMutation = appAtomRuntime.fn(
  Effect.fnUntraced(function* ({ isAccepted, scope }: SubmitOauthConsentInput) {
    const betterAuthClient = yield* BetterAuthClient;

    // Better Auth's built-in redirectPlugin follows { redirect: true, url } automatically.
    yield* betterAuthClient.use(
      async (client) =>
        await client.oauth2.consent({
          accept: isAccepted,
          ...(isAccepted && String.isNonEmpty(scope) && { scope }),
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
    gap: $spacing[3],
    display: "flex",
    flexDirection: "column",
  },
  permission: {
    gap: $spacing[2],
    alignItems: "center",
    display: "flex",
    fontSize: $fontSize.sm,
  },
  permissionOption: {
    cursor: "pointer",
  },
  permissionIcon: {
    color: $color.mutedForeground,
    flexShrink: 0,
    width: $spacing[4],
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
    <div {...stylex.props(styles.permission)}>
      <Icons.Check xstyle={styles.permissionIcon} />
      {children}
    </div>
  );
}

interface OauthPermissionsProps {
  scopes: ReadonlyArray<OauthScope>;
  requestsOfflineAccess: boolean;
  isWriteGranted: boolean;
  onWriteGrantedChange: (isWriteGranted: boolean) => void;
}

function OauthPermissions({
  scopes,
  requestsOfflineAccess,
  isWriteGranted,
  onWriteGrantedChange,
}: OauthPermissionsProps) {
  if (scopes.length === 0 && !requestsOfflineAccess) {
    return null;
  }

  return (
    <div {...stylex.props(styles.permissions)}>
      {scopes.includes("read") && (
        <OauthPermission>
          View what you can view in this workspace
        </OauthPermission>
      )}
      {scopes.includes("write") && (
        <label {...stylex.props(styles.permission, styles.permissionOption)}>
          <Checkbox
            checked={isWriteGranted}
            onCheckedChange={onWriteGrantedChange}
          />
          Add, edit and delete your own time entries
        </label>
      )}
      {requestsOfflineAccess && scopes.length > 0 && <Separator />}
      {requestsOfflineAccess && (
        <OauthPermission>
          Stays connected until you revoke access
        </OauthPermission>
      )}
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
  const [isWriteGranted, setIsWriteGranted] = useState(true);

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
  const scopeTokens = (rawScope ?? "").split(/\s+/u).filter(String.isNonEmpty);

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

    const consentExit = await submitConsent({
      isAccepted,
      scope: scopeTokens
        .filter((token) => isWriteGranted || token !== "write")
        .join(" "),
    });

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

        <OauthPermissions
          scopes={parseOauthScopes(rawScope ?? "")}
          requestsOfflineAccess={scopeTokens.includes("offline_access")}
          isWriteGranted={isWriteGranted}
          onWriteGrantedChange={setIsWriteGranted}
        />

        <div {...stylex.props(styles.stack)}>
          <p {...stylex.props(styles.footnote)}>
            {clientDisplayName} handles what it reads under its own terms, not
            ours.
          </p>
          <OauthRedirectNotice redirectUri={redirectUri} />
        </div>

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
