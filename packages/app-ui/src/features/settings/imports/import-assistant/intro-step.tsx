import { Button } from "@recount/ui/button";

import { AssistantStep, AssistantStepText } from "./assistant-step.tsx";

interface IntroStepProps {
  sourceLabel: string;
  description: string;
  onContinue: () => void;
}

export function IntroStep({
  sourceLabel,
  description,
  onContinue,
}: IntroStepProps) {
  return (
    <AssistantStep
      title={`Bring your ${sourceLabel} work into Recount`}
      description={description}
      actions={<Button onClick={onContinue}>Continue</Button>}
    >
      <AssistantStepText>
        Import again any time: projects that are already here are skipped.
      </AssistantStepText>
    </AssistantStep>
  );
}
