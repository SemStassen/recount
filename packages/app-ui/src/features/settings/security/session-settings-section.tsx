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
import { listSessionsQuery, sessionAtom } from "#atoms/session.ts";
import type { SessionView } from "#atoms/session.ts";
import { useQuerySuspense } from "#atoms/use-query-suspense.ts";
import { QueryResult } from "#components/query-result.tsx";
import {
  revokeSessionAction,
  revokeOthersSessionAction,
} from "#features/auth/session-actions.ts";
import { formatLocalDateTime } from "#lib/date-time-format.ts";

import { SettingsGroup, SettingsGroupRow } from "../settings-group.tsx";
import { SettingsSection } from "../settings-section.tsx";

interface SessionRowProps {
  session: SessionView;
  currentSessionId: string | undefined;
}

const styles = stylex.create({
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
    overflowWrap: "anywhere",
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
      xstyle={styles.row}
      icon={
        <span aria-hidden="true" {...stylex.props(styles.icon)}>
          <Icons.Computer size={20} />
        </span>
      }
      label={<span {...stylex.props(styles.label)}>{deviceLabel}</span>}
      description={
        <div {...stylex.props(styles.details)}>
          {isCurrentSession ? (
            <span {...stylex.props(styles.current)}>
              <StatusDot state="success" />
              Current session
            </span>
          ) : (
            <span>Signed in {formatLocalDateTime(session.createdAt)}</span>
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
          xstyle={styles.action}
          variant="ghost"
        />
      )}
    </SettingsGroupRow>
  );
}

interface SessionListProps {
  sessions: ReadonlyArray<SessionView>;
  currentSessionId: string | undefined;
}

function SessionList({ sessions, currentSessionId }: SessionListProps) {
  if (sessions.length === 0) {
    return (
      <SettingsGroup>
        <SettingsGroupRow label="No active sessions" />
      </SettingsGroup>
    );
  }

  const currentSession = sessions.find(({ id }) => id === currentSessionId);

  const otherSessions = sessions.filter(({ id }) => id !== currentSessionId);

  return (
    <>
      {currentSession != null && (
        <SettingsGroup>
          <SessionRow
            session={currentSession}
            currentSessionId={currentSessionId}
          />
        </SettingsGroup>
      )}
      {otherSessions.length > 0 && (
        <SettingsGroup>
          <div {...stylex.props(styles.header)}>
            <span>
              {otherSessions.length} other{" "}
              {otherSessions.length === 1 ? "session" : "sessions"}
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
              currentSessionId={currentSessionId}
            />
          ))}
        </SettingsGroup>
      )}
    </>
  );
}

export function SessionSettingsSection() {
  const auth = useQuerySuspense(sessionAtom);

  return (
    <SettingsSection
      title="Sessions"
      description="Devices signed in to your account."
    >
      <QueryResult
        query={listSessionsQuery}
        failureTitle="Couldn't load sessions"
      >
        {(sessions) => (
          <SessionList
            sessions={sessions}
            currentSessionId={auth?.session.id}
          />
        )}
      </QueryResult>
    </SettingsSection>
  );
}
