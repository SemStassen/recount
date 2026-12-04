import { Workspace } from "@recount/domain/workspace";
import { HttpUrlFromString, parseOauthScopes } from "@recount/kernel";
import type { OauthScope } from "@recount/kernel";
import type { WorkspaceView } from "@recount/protocol/rpc/workspace";
import { Button } from "@recount/ui/button";
import { Icons } from "@recount/ui/icons";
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
import { Array, Effect, Option, Schema } from "effect";
import type { ReactNode } from "react";

import { useQuerySuspense } from "#atoms/use-query-suspense.ts";
import {
  listWorkspacesQuery,
  setLastActiveWorkspaceRequest,
} from "#atoms/workspace.ts";
import { useUserForm } from "#components/app-form.tsx";
import { workspaceOption } from "#components/picker-options.tsx";
import { AuthClient } from "#runtime/auth-client.ts";
import { usePendingRunner, useUserRunner } from "#runtime/use-runner.ts";
import { withExitToast } from "#runtime/with-exit-toast.ts";

const consentRoute = getRouteApi("/_authenticated/oauth/consent");

const AllowOauthConsentForm = Schema.Struct({
  workspaceId: Schema.toType(Workspace.fields.id),
});

const submitOauthConsent = Effect.fnUntraced(function* (isAccepted: boolean) {
  const authClient = yield* AuthClient;

  yield* withExitToast(
    authClient.use(
      async (client) => await client.oauth2.consent({ accept: isAccepted })
    ),
    { failure: "Could not complete authorization" }
  );

  // Better Auth's redirectPlugin is now leaving the page; staying pending keeps both buttons disabled until it unloads.
  return yield* Effect.never;
});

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

interface OauthConsentNoticeProps {
  children: ReactNode;
}

function OauthConsentNotice({ children }: OauthConsentNoticeProps) {
  return (
    <div {...stylex.props(styles.root)}>
      <div {...stylex.props(styles.card)}>{children}</div>
    </div>
  );
}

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
}

function OauthPermissions({
  scopes,
  requestsOfflineAccess,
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
        <OauthPermission>
          Change what you can change in this workspace
        </OauthPermission>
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

interface OauthConsentFormProps {
  clientId: string;
  redirectUri: string | undefined;
  scope: string;
  workspaces: Array.NonEmptyReadonlyArray<WorkspaceView>;
}

function OauthConsentForm({
  clientId,
  redirectUri,
  scope,
  workspaces,
}: OauthConsentFormProps) {
  const { auth } = consentRoute.useRouteContext();
  const [runEffect, isDenyPending] = usePendingRunner(useUserRunner());

  const form = useUserForm({
    schema: AllowOauthConsentForm,
    defaultValues: {
      workspaceId: Array.findFirst(
        workspaces,
        ({ id }) => id === auth.session.lastActiveWorkspaceId
      ).pipe(Option.getOrElse(() => Array.headNonEmpty(workspaces))).id,
    },
    onSubmit: Effect.fnUntraced(function* ({ value }) {
      yield* withExitToast(
        setLastActiveWorkspaceRequest({ workspaceId: value.workspaceId }),
        { failure: "Could not select workspace" }
      );

      return yield* submitOauthConsent(true);
    }),
  });

  const clientDisplayName = URL.parse(clientId)?.host ?? clientId;

  return (
    <div {...stylex.props(styles.root)}>
      <form.AppForm>
        <form.Form {...stylex.props(styles.card)}>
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
          <form.AppField
            name="workspaceId"
            children={(field) => (
              <field.Combobox
                label={{ children: "Workspace" }}
                combobox={{
                  items: workspaces.map((workspace) => ({
                    value: workspace.id,
                    ...workspaceOption(workspace),
                  })),
                }}
              />
            )}
          />
          <OauthPermissions
            scopes={parseOauthScopes(scope)}
            requestsOfflineAccess={scope.split(" ").includes("offline_access")}
          />
          <div {...stylex.props(styles.stack)}>
            <p {...stylex.props(styles.footnote)}>
              {clientDisplayName} handles what it reads under its own terms, not
              ours.
            </p>
            {Option.match(
              Schema.decodeUnknownOption(HttpUrlFromString)(redirectUri),
              {
                onNone: () => null,
                onSome: ({ host }) => (
                  <p {...stylex.props(styles.footnote)}>
                    You&apos;ll be sent back to {host} after you choose.
                  </p>
                ),
              }
            )}
          </div>
          <div {...stylex.props(styles.actions)}>
            <form.Subscribe selector={(state) => state.isSubmitting}>
              {(isSubmitting) => (
                <Button
                  variant="secondary"
                  disabled={isSubmitting || isDenyPending}
                  aria-busy={isDenyPending}
                  onClick={() => {
                    void runEffect(submitOauthConsent(false));
                  }}
                >
                  Deny
                </Button>
              )}
            </form.Subscribe>
            <form.SubmitButton disabled={isDenyPending}>
              Allow access
            </form.SubmitButton>
          </div>
        </form.Form>
      </form.AppForm>
    </div>
  );
}

export function OauthConsentPage() {
  const {
    client_id: clientId = "",
    redirect_uri: redirectUri,
    scope = "",
  } = consentRoute.useSearch();

  const workspaces = useQuerySuspense(listWorkspacesQuery);

  if (clientId === "") {
    return (
      <OauthConsentNotice>
        <div {...stylex.props(styles.stack)}>
          <h1 {...stylex.props(styles.title)}>Invalid authorization request</h1>
          <p {...stylex.props(styles.mutedText)}>
            This authorization link is missing a client identifier. Restart the
            connection from your application.
          </p>
        </div>
      </OauthConsentNotice>
    );
  }

  if (!Array.isReadonlyArrayNonEmpty(workspaces)) {
    return (
      <OauthConsentNotice>
        <p {...stylex.props(styles.mutedText)}>
          Create a workspace before authorizing an application.
        </p>
      </OauthConsentNotice>
    );
  }

  return (
    <OauthConsentForm
      clientId={clientId}
      redirectUri={redirectUri}
      scope={scope}
      workspaces={workspaces}
    />
  );
}
