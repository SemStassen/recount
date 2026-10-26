import { Hr, Text } from "react-email";

import { EmailLayout } from "./email-layout.tsx";
import { emailTokens } from "./email-tokens.ts";

interface SupportMessageEmailProps {
  readonly message: string;
  readonly sender: { id: string; fullName: string; email: string };
  readonly workspaceId: string;
}

export function SupportMessageEmail({
  message,
  sender,
  workspaceId,
}: SupportMessageEmailProps) {
  return (
    <EmailLayout title={`Support message from ${sender.fullName}`}>
      <Text style={{ whiteSpace: "pre-wrap" }}>{message}</Text>
      <Hr />
      <Text style={{ color: emailTokens.color.mutedForeground }}>
        User: {sender.fullName} ({sender.email}), {sender.id}
        <br />
        Workspace: {workspaceId}
      </Text>
    </EmailLayout>
  );
}
