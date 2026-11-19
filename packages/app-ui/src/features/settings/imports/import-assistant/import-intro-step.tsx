import { Button } from "@recount/ui/button";

import {
  ImportAssistantStep,
  AssistantStepText,
} from "./import-assistant-step.tsx";

interface ImportIntroStepProps {
  sourceLabel: string;
  description: string;
  onContinue: () => void;
}

export function ImportIntroStep({
  sourceLabel,
  description,
  onContinue,
}: ImportIntroStepProps) {
  return (
    <ImportAssistantStep
      title={`Bring your ${sourceLabel} work into Recount`}
      description={description}
      actions={<Button onClick={onContinue}>Continue</Button>}
    >
      <AssistantStepText>
        Import again any time: projects that are already here are skipped.
      </AssistantStepText>
    </ImportAssistantStep>
  );
}
