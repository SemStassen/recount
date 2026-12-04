import { useAtom } from "@effect/atom-react";
import { Workspace } from "@recount/domain/workspace";
import { HttpUrlFromString, parseOauthScopes } from "@recount/kernel";
import type { OauthScope, WorkspaceId } from "@recount/kernel";
import { Button } from "@recount/ui/button";
import { Field, FieldLabel } from "@recount/ui/field";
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
import { revalidateLogic, useSelector } from "@tanstack/react-form";
import { getRouteApi } from "@tanstack/react-router";
import { Array, Effect, Exit, Option, Schema, String } from "effect";
import type { ReactNode } from "react";

import {
  listWorkspacesQuery,
  setLastActiveWorkspaceMutation,
} from "#atoms/workspace.ts";
import { useAppForm } from "#components/app-form.tsx";
import { useExitToast } from "#hooks/use-exit-toast.ts";
import { useQuerySuspense } from "#hooks/use-query-suspense.ts";
import { BetterAuthClient } from "#runtime/better-auth-client.ts";
import { appAtomRuntime, appRuntime } from "#runtime/runtime.ts";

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

const AllowOauthConsentForm = Schema.Struct({
  workspaceId: Schema.NullOr(Schema.toType(Workspace.fields.id)).pipe(
    Schema.refine((id): id is WorkspaceId => id !== null, {
      message: "Choose a workspace",
    })
  ),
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
          Add, edit and delete your own time entries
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

export function OauthConsentPage() {
  const {
    client_id: clientId,
    redirect_uri: redirectUri,
    scope: rawScope,
  } = consentRoute.useSearch();

  const { auth } = consentRoute.useRouteContext();
  const workspaces = useQuerySuspense(listWorkspacesQuery);
  const exitToast = useExitToast();

  const [, setLastActiveWorkspace] = useAtom(setLastActiveWorkspaceMutation, {
    mode: "promiseExit",
  });

  const [consentResult, submitConsent] = useAtom(submitOauthConsentMutation, {
    mode: "promiseExit",
  });

  const defaultValues: typeof AllowOauthConsentForm.Encoded = {
    workspaceId: Array.findFirst(
      workspaces,
      ({ id }) => id === auth.session.lastActiveWorkspaceId
    ).pipe(
      Option.orElse(() => Array.head(workspaces)),
      Option.map(({ id }) => id),
      Option.getOrNull
    ),
  };

  const form = useAppForm({
    defaultValues,
    validationLogic: revalidateLogic(),
    validators: {
      onDynamic: Schema.toStandardSchemaV1(AllowOauthConsentForm),
    },
    onSubmit: async ({ value }) => {
      const { workspaceId } = await appRuntime.runPromise(
        Schema.decodeEffect(AllowOauthConsentForm)(value)
      );

      const workspaceExit = await setLastActiveWorkspace({ workspaceId });

      exitToast(workspaceExit, { failure: "Could not select workspace" });

      if (Exit.isFailure(workspaceExit)) {
        return;
      }

      const consentExit = await submitConsent({
        isAccepted: true,
        scope: rawScope ?? "",
      });

      exitToast(consentExit, { failure: "Could not complete authorization" });
    },
  });

  const isSubmitting = useSelector(form.store, (state) => state.isSubmitting);

  const workspaceId = useSelector(
    form.store,
    (state) => state.values.workspaceId
  );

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

  const handleDeny = async () => {
    const consentExit = await submitConsent({ isAccepted: false, scope: "" });

    exitToast(consentExit, { failure: "Could not complete authorization" });
  };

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

          {workspaces.length === 0 ? (
            <Field>
              <FieldLabel>Workspace</FieldLabel>
              <p {...stylex.props(styles.mutedText)}>
                Create a workspace before authorizing an application.
              </p>
            </Field>
          ) : (
            <form.AppField
              name="workspaceId"
              children={(field) => (
                <field.Select
                  label={{ children: "Workspace" }}
                  select={{
                    items: workspaceItems,
                    placeholder: "Select a workspace",
                  }}
                />
              )}
            />
          )}

          <OauthPermissions
            scopes={parseOauthScopes(rawScope ?? "")}
            requestsOfflineAccess={scopeTokens.includes("offline_access")}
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
            <Button
              disabled={isSubmitting || consentResult.waiting}
              onClick={() => {
                void handleDeny();
              }}
              type="button"
              variant="secondary"
            >
              Deny
            </Button>
            <form.SubmitButton
              disabled={workspaceId === null || consentResult.waiting}
            >
              Allow access
            </form.SubmitButton>
          </div>
        </form.Form>
      </form.AppForm>
    </div>
  );
}
