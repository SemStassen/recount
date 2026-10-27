import { Button } from "@recount/ui/button";

import { AssistantStep, AssistantStepText } from "./assistant-step.tsx";

export function IntroStep({
  sourceLabel,
  onContinue,
}: {
  sourceLabel: string;
  onContinue: () => void;
}) {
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
