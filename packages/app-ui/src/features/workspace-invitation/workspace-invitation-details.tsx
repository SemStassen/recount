import { useAtomValue } from "@effect/atom-react";
import { workspaceInvitationStatusAt } from "@recount/domain/workspace-invitation";
import type { WorkspaceInvitation } from "@recount/domain/workspace-invitation";
import { $fontSize, $fontWeight } from "@recount/ui/tokens.stylex";
import * as stylex from "@stylexjs/stylex";

import { nowUtcMinuteAtom } from "#atoms/clock.ts";
import { AppEmptyState } from "#components/app-empty-state.tsx";

interface WorkspaceInvitationDetailsProps {
  invitation: WorkspaceInvitation & { readonly workspaceName: string };
  user: { readonly email: string; readonly emailVerified: boolean } | null;
  children: React.ReactNode;
}

const styles = stylex.create({
  title: {
    fontSize: $fontSize.xl,
    fontWeight: $fontWeight.semibold,
  },
});

export function WorkspaceInvitationDetails({
  invitation,
  user,
  children,
}: WorkspaceInvitationDetailsProps) {
  const now = useAtomValue(nowUtcMinuteAtom);
  const status = workspaceInvitationStatusAt(invitation, now);

  if (status === "revoked") {
    return (
      <AppEmptyState
        title="Invitation revoked"
        description="Ask a workspace member for a new invitation."
      />
    );
  }

  if (status === "expired") {
    return (
      <AppEmptyState
        title="Invitation expired"
        description="Ask a workspace member for a new invitation."
      />
    );
  }

  if (user && (user.email !== invitation.email || !user.emailVerified)) {
    return (
      <AppEmptyState
        title="Use your invited email address"
        description={`Sign in with the verified email address ${invitation.email} to accept this invitation. You are currently signed in as ${user.email}.`}
      />
    );
  }

  if (status === "accepted") {
    return <AppEmptyState title="This invitation has already been accepted" />;
  }

  return (
    <>
      <h1 {...stylex.props(styles.title)}>
        You’re invited to {invitation.workspaceName}
      </h1>
      <p>You’ve been invited to join this workspace as {invitation.email}.</p>
      {children}
    </>
  );
}
