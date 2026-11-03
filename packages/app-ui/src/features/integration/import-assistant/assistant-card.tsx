import {
  $color,
  $fontSize,
  $radius,
  $spacing,
} from "@recount/ui/tokens.stylex";
import * as stylex from "@stylexjs/stylex";
import { useState } from "react";

interface AssistantStepDefinition<Id extends string> {
  readonly id: Id;
  /** Steps without a label, such as the intro, are left out of the progress row. */
  readonly label: string | null;
}

/** Walks an assistant through its steps in order. */
export function useAssistantSteps<Id extends string>(
  steps: readonly [
    AssistantStepDefinition<Id>,
    ...ReadonlyArray<AssistantStepDefinition<Id>>,
  ]
) {
  const [step, setStep] = useState(steps[0].id);

  const stepIndex = steps.findIndex((candidate) => candidate.id === step);

  return {
    steps,
    step,
    stepIndex,
    goBack: () => {
      setStep(steps[stepIndex - 1]?.id ?? step);
    },
    goForward: () => {
      setStep(steps[stepIndex + 1]?.id ?? step);
    },
  };
}

interface AssistantCardProps<Id extends string> {
  steps: ReadonlyArray<AssistantStepDefinition<Id>>;
  stepIndex: number;
  children: React.ReactNode;
}

/** The import assistant frame: a progress row above the current step. */
export function AssistantCard<Id extends string>({
  steps,
  stepIndex,
  children,
}: AssistantCardProps<Id>) {
  return (
    <div {...stylex.props(styles.card)}>
      <ol {...stylex.props(styles.steps)}>
        {steps.map(
          (candidate, index) =>
            candidate.label != null && (
              <li
                key={candidate.id}
                aria-current={index === stepIndex ? "step" : undefined}
                {...stylex.props(
                  styles.step,
                  index <= stepIndex && styles.reachedStep
                )}
              >
                {candidate.label}
              </li>
            )
        )}
      </ol>
      {children}
    </div>
  );
}

const styles = stylex.create({
  card: {
    borderColor: $color.border,
    borderRadius: $radius.xl,
    borderStyle: "solid",
    borderWidth: 1,
    backgroundColor: $color.card,
    color: $color.cardForeground,
    display: "flex",
    flexDirection: "column",
    height: "32rem",
  },
  steps: {
    margin: 0,
    padding: $spacing[4],
    gap: $spacing[4],
    listStyle: "none",
    display: "flex",
    borderBottomColor: $color.border,
    borderBottomStyle: "solid",
    borderBottomWidth: 1,
  },
  step: {
    color: $color.mutedForeground,
    flexBasis: 0,
    flexGrow: 1,
    fontSize: $fontSize.sm,
    paddingBlockStart: $spacing[2],
    borderTopColor: $color.border,
    borderTopStyle: "solid",
    borderTopWidth: 2,
  },
  reachedStep: {
    color: $color.foreground,
    borderTopColor: $color.foreground,
  },
});
