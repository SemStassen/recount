import { plural } from "@recount/kernel";
import { Avatar, AvatarFallback } from "@recount/ui/avatar";
import { Icons } from "@recount/ui/icons";
import { StatusDot } from "@recount/ui/status-dot";
import { $color, $spacing } from "@recount/ui/tokens.stylex";
import * as stylex from "@stylexjs/stylex";
import { getRouteApi } from "@tanstack/react-router";
import { parse } from "bowser";

import { ActionButton } from "#action/action-button.tsx";
import { listSessionsQuery } from "#atoms/session.ts";
import type { SessionView } from "#atoms/session.ts";
import { QueryResult } from "#components/query-result.tsx";
import {
  revokeOthersSessionAction,
  revokeSessionAction,
} from "#features/auth/session-actions.ts";
import { formatLocalDateTime } from "#lib/date-time-format.ts";

import { SettingsGroup, SettingsGroupRow } from "../settings-group.tsx";
import { SettingsSection } from "../settings-section.tsx";

function deviceLabel(userAgent: string | null | undefined) {
  if (userAgent == null || userAgent === "") {
    return "Unknown browser";
  }

  const { browser, os } = parse(userAgent);
  const browserName = browser.name ?? "Unknown browser";

  return os.name == null ? browserName : `${browserName} on ${os.name}`;
}

const styles = stylex.create({
  groupHeader: {
    flexWrap: "nowrap",
  },
  current: {
    gap: $spacing[2],
    alignItems: "center",
    color: $color.success,
    display: "inline-flex",
  },
});

interface SessionRowProps {
  session: SessionView;
  isCurrent: boolean;
}

function SessionRow({ session, isCurrent }: SessionRowProps) {
  return (
    <SettingsGroupRow
      icon={
        <Avatar shape="square" size="lg">
          <AvatarFallback>
            <Icons.Computer size={20} />
          </AvatarFallback>
        </Avatar>
      }
      label={deviceLabel(session.userAgent)}
      description={
        <>
          {isCurrent ? (
            <span {...stylex.props(styles.current)}>
              <StatusDot state="success" />
              Current session
            </span>
          ) : (
            `Signed in ${formatLocalDateTime(session.createdAt)}`
          )}
          {session.ipAddress != null &&
            session.ipAddress !== "" &&
            ` · ${session.ipAddress}`}
        </>
      }
    >
      {!isCurrent && (
        <ActionButton
          action={revokeSessionAction}
          subject={session}
          variant="ghost"
        />
      )}
    </SettingsGroupRow>
  );
}

const authenticatedRoute = getRouteApi("/_authenticated");

interface SessionListProps {
  sessions: ReadonlyArray<SessionView>;
}

function SessionList({ sessions }: SessionListProps) {
  const { auth } = authenticatedRoute.useRouteContext();
  const currentSession = sessions.find(({ id }) => id === auth.session.id);

  const otherSessions = sessions
    .filter(({ id }) => id !== auth.session.id)
    .toSorted((a, b) => b.createdAt.getTime() - a.createdAt.getTime());

  return (
    <>
      {currentSession != null && (
        <SettingsGroup>
          <SessionRow session={currentSession} isCurrent={true} />
        </SettingsGroup>
      )}
      {otherSessions.length > 0 && (
        <SettingsGroup>
          <SettingsGroupRow
            xstyle={styles.groupHeader}
            label={plural(otherSessions.length, {
              one: "1 other session",
              other: `${otherSessions.length} other sessions`,
            })}
          >
            <ActionButton
              action={revokeOthersSessionAction}
              subject={undefined}
              variant="ghost"
            />
          </SettingsGroupRow>
          {otherSessions.map((session) => (
            <SessionRow key={session.id} session={session} isCurrent={false} />
          ))}
        </SettingsGroup>
      )}
    </>
  );
}

export function SessionSettingsSection() {
  return (
    <SettingsSection
      title="Sessions"
      description="Devices signed in to your account."
    >
      <QueryResult
        query={listSessionsQuery}
        failureTitle="Couldn't load sessions"
      >
        {(sessions) => <SessionList sessions={sessions} />}
      </QueryResult>
    </SettingsSection>
  );
}
