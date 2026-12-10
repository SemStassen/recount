import type { OAuthConsent } from "@better-auth/oauth-provider";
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
import { listSessionsQuery, sessionAtom } from "#atoms/session.ts";
import type { SessionView } from "#atoms/session.ts";
import { useQuerySuspense } from "#atoms/use-query-suspense.ts";
import { listWorkspacesQuery } from "#atoms/workspace.ts";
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

interface McpConnectionRowProps {
  consent: OAuthConsent<ReadonlyArray<string>>;
  workspaces: ReadonlyArray<WorkspaceView>;
}

function McpConnectionRow({ consent, workspaces }: McpConnectionRowProps) {
  const workspace = workspaces.find(({ id }) => id === consent.referenceId);
  const scopes = parseOauthScopes(consent.scopes.join(" "));

  return (
    <SettingsGroupRow
      label={URL.parse(consent.clientId)?.host ?? consent.clientId}
      description={
        <div {...stylex.props(styles.details)}>
          <div>
            {workspace?.name ?? "Workspace no longer available"}
            {oauthScopesSatisfy(scopes, "write") && " · Read and write access"}
            {!oauthScopesSatisfy(scopes, "write") &&
              oauthScopesSatisfy(scopes, "read") &&
              " · Read access"}
          </div>
          <div>Approved {securityDateFormat.format(consent.createdAt)}</div>
          <div>{consent.clientId}</div>
        </div>
      }
    >
      <ActionButton
        action={revokeOauthConsentAction}
        subject={consent}
        variant="outline"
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
        <div {...stylex.props(styles.details)}>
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
            title="MCP connections"
            description="Apps you authorized to access Recount. Each connection is limited to the workspace and permissions you approved."
          >
            <QueryResult
              query={listOauthConsentsQuery}
              failureTitle="Couldn't load MCP connections"
            >
              {(consents) => (
                <SettingsGroup>
                  {consents.length === 0 ? (
                    <SettingsGroupRow
                      label="No MCP connections"
                      description="Apps appear here after you authorize them to use Recount."
                    />
                  ) : (
                    consents.map((consent) => (
                      <McpConnectionRow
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
