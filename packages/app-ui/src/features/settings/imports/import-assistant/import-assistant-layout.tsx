import { Card } from "@recount/ui/card";
import { $color, $fontSize, $spacing } from "@recount/ui/tokens.stylex";
import * as stylex from "@stylexjs/stylex";

interface ImportAssistantLayoutProps {
  /** The steps in the progress row, in order. Steps before the first, such as the intro, are left out. */
  steps: ReadonlyArray<{ readonly id: string; readonly label: string }>;
  currentStepId: string;
  children: React.ReactNode;
}

const styles = stylex.create({
  card: {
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

export function ImportAssistantLayout({
  steps,
  currentStepId,
  children,
}: ImportAssistantLayoutProps) {
  const stepIndex = steps.findIndex((step) => step.id === currentStepId);

  return (
    <Card xstyle={styles.card}>
      <ol {...stylex.props(styles.steps)}>
        {steps.map((step, index) => (
          <li
            key={step.id}
            aria-current={index === stepIndex ? "step" : undefined}
            {...stylex.props(
              styles.step,
              index <= stepIndex && styles.reachedStep
            )}
          >
            {step.label}
          </li>
        ))}
      </ol>
      {children}
    </Card>
  );
}
