import { Button } from "@recount/ui/button";

import { AssistantStep, AssistantStepText } from "./assistant-step.tsx";

interface IntroStepProps {
  sourceLabel: string;
  onContinue: () => void;
}

export function IntroStep({ sourceLabel, onContinue }: IntroStepProps) {
  return (
    <AssistantStep
      title={`Bring your ${sourceLabel} work into Recount`}
      description={`Connect ${sourceLabel}, pick the projects you want, and match their clients to yours. Nothing changes in ${sourceLabel}.`}
      actions={<Button onClick={onContinue}>Continue</Button>}
    >
      <AssistantStepText>
        Import again any time: projects that are already here are skipped.
      </AssistantStepText>
    </AssistantStep>
  );
}
