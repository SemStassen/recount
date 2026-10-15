import { Button, Text } from "react-email";

import { EmailLayout } from "./email-layout.tsx";
import { emailTokens } from "./email-tokens.ts";

interface WorkspaceInvitationEmailProps {
  readonly workspaceName: string;
  readonly inviterName: string;
  readonly acceptUrl: string;
}

export function WorkspaceInvitationEmail({
  workspaceName,
  inviterName,
  acceptUrl,
}: WorkspaceInvitationEmailProps) {
  return (
    <EmailLayout title="You're invited to a Recount workspace">
      <Text>
        {inviterName} has invited you to join {workspaceName} on Recount.
      </Text>
      <Button
        href={acceptUrl}
        style={{
          backgroundColor: emailTokens.color.primary,
          borderRadius: emailTokens.radius.md,
          color: emailTokens.color.primaryForeground,
          fontSize: emailTokens.fontSize.sm,
          fontWeight: emailTokens.fontWeight.medium,
          paddingBottom: emailTokens.spacing[3],
          paddingLeft: emailTokens.spacing[6],
          paddingRight: emailTokens.spacing[6],
          paddingTop: emailTokens.spacing[3],
          textDecoration: "none",
        }}
      >
        Accept invitation
      </Button>
      <Text>
        This invitation expires after seven days. If you weren't expecting this
        invitation, you can ignore this email.
      </Text>
    </EmailLayout>
  );
}
