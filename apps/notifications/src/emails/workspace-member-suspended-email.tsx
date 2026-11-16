import { Text } from "react-email";

import { EmailLayout } from "./email-layout.tsx";

interface WorkspaceMemberSuspendedEmailProps {
  readonly workspaceName: string;
}

export function WorkspaceMemberSuspendedEmail({
  workspaceName,
}: WorkspaceMemberSuspendedEmailProps) {
  return (
    <EmailLayout title="You were suspended from a Recount workspace">
      <Text>
        An admin suspended you from {workspaceName} on Recount. You no longer
        have access to it.
      </Text>
      <Text>
        Your time entries stay in the workspace. If you are invited again, you
        get your access and history back.
      </Text>
    </EmailLayout>
  );
}
