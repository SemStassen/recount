import { oauthScopesSatisfy, parseOauthScopes } from "@recount/kernel";
import type { WorkspaceView } from "@recount/protocol/rpc/workspace";
import { Icons } from "@recount/ui/icons";
import { StatusDot } from "@recount/ui/status-dot";
import {
  $color,
  $fontSize,
  $radius,
  $spacing,
} from "@recount/ui/tokens.stylex";
import * as stylex from "@stylexjs/stylex";
import { parse } from "bowser";

import { ActionButton } from "#action/action-button.tsx";
import { listOauthConsentsQuery } from "#atoms/oauth-consent.ts";
import type { OauthConsentView } from "#atoms/oauth-consent.ts";
import { listSessionsQuery, sessionAtom } from "#atoms/session.ts";
import type { SessionView } from "#atoms/session.ts";
import { useQuerySuspense } from "#atoms/use-query-suspense.ts";
import { listWorkspacesQuery } from "#atoms/workspace.ts";
import { AppAvatar } from "#components/app-avatar.tsx";
import { AppPage, AppPageContent } from "#components/app-page.tsx";
import { QueryResult } from "#components/query-result.tsx";
import {
  revokeSessionAction,
  revokeOthersSessionAction,
} from "#features/auth/session-actions.ts";

import { SettingsContent } from "../settings-content.tsx";
import { SettingsGroup, SettingsGroupRow } from "../settings-group.tsx";
import { SettingsSection } from "../settings-section.tsx";
import { revokeOauthConsentAction } from "./revoke-oauth-consent-action.ts";

const securityDateFormat = new Intl.DateTimeFormat(undefined, {
  dateStyle: "medium",
  timeStyle: "short",
});

const styles = stylex.create({
  details: {
    overflowWrap: "anywhere",
  },
});

interface OauthConsentRowProps {
  consent: OauthConsentView;
  workspaces: ReadonlyArray<WorkspaceView>;
}

function OauthConsentRow({ consent, workspaces }: OauthConsentRowProps) {
  const workspace = workspaces.find(({ id }) => id === consent.referenceId);
  const scopes = parseOauthScopes(consent.scopes.join(" "));

  const name =
    consent.clientName ?? URL.parse(consent.clientId)?.host ?? consent.clientId;

  return (
    <SettingsGroupRow
      icon={
        <AppAvatar
          name={name}
          imageUrl={consent.clientIcon ?? null}
          shape="square"
          size="lg"
        />
      }
      label={name}
      description={
        <div {...stylex.props(styles.details)}>
          <div>
            {oauthScopesSatisfy(scopes, "write") && "Read, Write"}
            {!oauthScopesSatisfy(scopes, "write") &&
              oauthScopesSatisfy(scopes, "read") &&
              "Read"}
            {scopes.length === 0 && consent.scopes.join(", ")}
            {consent.referenceId != null && (
              <> · {workspace?.name ?? "Workspace no longer available"}</>
            )}
          </div>
        </div>
      }
    >
      <ActionButton
        action={revokeOauthConsentAction}
        subject={consent}
        variant="ghost"
      />
    </SettingsGroupRow>
  );
}

interface SessionRowProps {
  session: SessionView;
  currentSessionId: string | undefined;
}

const sessionStyles = stylex.create({
  header: {
    gap: $spacing[4],
    paddingBlock: $spacing[4],
    alignItems: "center",
    display: "flex",
    flexWrap: "wrap",
    justifyContent: "space-between",
  },
  action: {
    marginInlineStart: "auto",
  },
  row: {
    paddingBlock: $spacing[6],
  },
  icon: {
    borderRadius: $radius.lg,
    alignItems: "center",
    backgroundColor: $color.muted,
    color: $color.mutedForeground,
    display: "flex",
    flexShrink: 0,
    justifyContent: "center",
    height: 40,
    width: 40,
  },
  label: {
    fontSize: $fontSize.md,
  },
  details: {
    marginBlockStart: -2,
  },
  current: {
    gap: $spacing[2],
    alignItems: "center",
    color: $color.success,
    display: "inline-flex",
  },
});

function SessionRow({ session, currentSessionId }: SessionRowProps) {
  const isCurrentSession = session.id === currentSessionId;

  const device =
    session.userAgent == null || session.userAgent === ""
      ? undefined
      : parse(session.userAgent);

  const browserName = device?.browser.name ?? "Unknown browser";

  const deviceLabel =
    device?.os.name == null
      ? browserName
      : `${browserName} on ${device.os.name}`;

  return (
    <SettingsGroupRow
      xstyle={sessionStyles.row}
      icon={
        <span aria-hidden="true" {...stylex.props(sessionStyles.icon)}>
          <Icons.Computer size={20} />
        </span>
      }
      label={<span {...stylex.props(sessionStyles.label)}>{deviceLabel}</span>}
      description={
        <div {...stylex.props(styles.details, sessionStyles.details)}>
          {isCurrentSession ? (
            <span {...stylex.props(sessionStyles.current)}>
              <StatusDot state="success" />
              Current session
            </span>
          ) : (
            <span>
              Signed in {securityDateFormat.format(session.createdAt)}
            </span>
          )}
          {session.ipAddress != null && session.ipAddress !== "" && (
            <span> · {session.ipAddress}</span>
          )}
        </div>
      }
    >
      {!isCurrentSession && (
        <ActionButton
          action={revokeSessionAction}
          subject={session}
          xstyle={sessionStyles.action}
          variant="ghost"
        />
      )}
    </SettingsGroupRow>
  );
}

export function SecuritySettingsPage() {
  const auth = useQuerySuspense(sessionAtom);
  const workspaces = useQuerySuspense(listWorkspacesQuery);

  return (
    <AppPage>
      <AppPageContent width="narrow">
        <SettingsContent title="Security & access">
          <SettingsSection
            title="Sessions"
            description="Devices signed in to your account."
          >
            <QueryResult
              query={listSessionsQuery}
              failureTitle="Couldn't load sessions"
            >
              {(sessions) => {
                const currentSession = sessions.find(
                  ({ id }) => id === auth?.session.id
                );

                const otherSessions = sessions.filter(
                  ({ id }) => id !== auth?.session.id
                );

                return (
                  <>
                    {currentSession != null && (
                      <SettingsGroup>
                        <SessionRow
                          session={currentSession}
                          currentSessionId={auth?.session.id}
                        />
                      </SettingsGroup>
                    )}
                    {otherSessions.length > 0 && (
                      <SettingsGroup>
                        <div {...stylex.props(sessionStyles.header)}>
                          <span>
                            {otherSessions.length} other{" "}
                            {otherSessions.length === 1
                              ? "session"
                              : "sessions"}
                          </span>
                          <ActionButton
                            action={revokeOthersSessionAction}
                            subject={undefined}
                            variant="ghost"
                          />
                        </div>
                        {otherSessions.map((session) => (
                          <SessionRow
                            key={session.id}
                            session={session}
                            currentSessionId={auth?.session.id}
                          />
                        ))}
                      </SettingsGroup>
                    )}
                    {sessions.length === 0 && (
                      <SettingsGroup>
                        <SettingsGroupRow label="No active sessions" />
                      </SettingsGroup>
                    )}
                  </>
                );
              }}
            </QueryResult>
          </SettingsSection>
          <SettingsSection
            title="Authorized applications"
            description="Applications you’ve approved to access your account."
          >
            <QueryResult
              query={listOauthConsentsQuery}
              failureTitle="Couldn't load authorized applications"
            >
              {(consents) => (
                <SettingsGroup>
                  {consents.length === 0 ? (
                    <SettingsGroupRow
                      label="No authorized applications"
                      description="Applications appear here after you approve access to Recount."
                    />
                  ) : (
                    consents.map((consent) => (
                      <OauthConsentRow
                        key={consent.id}
                        consent={consent}
                        workspaces={workspaces}
                      />
                    ))
                  )}
                </SettingsGroup>
              )}
            </QueryResult>
          </SettingsSection>
        </SettingsContent>
      </AppPageContent>
    </AppPage>
  );
}
