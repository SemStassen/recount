import {
  $color,
  $fontSize,
  $fontWeight,
  $spacing,
} from "@recount/ui/tokens.stylex";
import * as stylex from "@stylexjs/stylex";

interface AssistantStepProps {
  title: string;
  description: string;
  children?: React.ReactNode;
  actions: React.ReactNode;
}

const styles = stylex.create({
  body: {
    padding: $spacing[4],
    gap: $spacing[4],
    display: "flex",
    flexDirection: "column",
    flexGrow: 1,
    minHeight: 0,
    overflowY: "auto",
  },
  header: {
    gap: $spacing[1],
    display: "flex",
    flexDirection: "column",
  },
  title: {
    fontSize: $fontSize.md,
    fontWeight: $fontWeight.medium,
    lineHeight: 1.4,
  },
  description: {
    margin: 0,
    color: $color.mutedForeground,
    fontSize: $fontSize.sm,
    lineHeight: 1.5,
  },
  actions: {
    padding: $spacing[4],
    gap: $spacing[2],
    display: "flex",
    justifyContent: "flex-end",
    borderTopColor: $color.border,
    borderTopStyle: "solid",
    borderTopWidth: 1,
  },
});

/** One screen of the import assistant: a scrolling body above a fixed row of actions. */
export function AssistantStep({
  title,
  description,
  children,
  actions,
}: AssistantStepProps) {
  return (
    <>
      <div {...stylex.props(styles.body)}>
        <header {...stylex.props(styles.header)}>
          <h2 {...stylex.props(styles.title)}>{title}</h2>
          <p {...stylex.props(styles.description)}>{description}</p>
        </header>
        {children}
      </div>
      <div {...stylex.props(styles.actions)}>{actions}</div>
    </>
  );
}

interface AssistantStepTextProps {
  children: React.ReactNode;
}

export function AssistantStepText({ children }: AssistantStepTextProps) {
  return <p {...stylex.props(styles.description)}>{children}</p>;
}
