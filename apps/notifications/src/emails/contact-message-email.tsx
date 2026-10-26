import { Hr, Text } from "react-email";

import { EmailLayout } from "./email-layout.tsx";
import { emailTokens } from "./email-tokens.ts";

interface ContactMessageEmailProps {
  readonly message: string;
  readonly sender: { id: string; fullName: string; email: string };
  readonly workspace: { id: string; name: string; slug: string };
}

export function ContactMessageEmail({
  message,
  sender,
  workspace,
}: ContactMessageEmailProps) {
  return (
    <EmailLayout title={`Contact message from ${sender.fullName}`}>
      <Text style={{ whiteSpace: "pre-wrap" }}>{message}</Text>
      <Hr />
      <Text style={{ color: emailTokens.color.mutedForeground }}>
        User: {sender.fullName} ({sender.email}), {sender.id}
        <br />
        Workspace: {workspace.name} ({workspace.slug}), {workspace.id}
      </Text>
    </EmailLayout>
  );
}
