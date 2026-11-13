import { Text } from "react-email";

import { EmailLayout } from "./email-layout.tsx";

interface WorkspaceMemberRemovedEmailProps {
  readonly workspaceName: string;
}

export function WorkspaceMemberRemovedEmail({
  workspaceName,
}: WorkspaceMemberRemovedEmailProps) {
  return (
    <EmailLayout title="You were removed from a Recount workspace">
      <Text>
        An admin removed you from {workspaceName} on Recount. You no longer have
        access to it.
      </Text>
      <Text>
        Your time entries stay in the workspace. If you are invited again, you
        get your access and history back.
      </Text>
    </EmailLayout>
  );
}
