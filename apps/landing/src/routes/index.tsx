import { Button } from "@recount/ui/button";
import {
  $breakpoint,
  $color,
  $fontSize,
  $fontWeight,
  $spacing,
} from "@recount/ui/tokens.stylex";
import * as stylex from "@stylexjs/stylex";
import { createFileRoute } from "@tanstack/react-router";

import { env } from "../env.ts";

const steps = [
  {
    title: "Work as usual",
    description:
      "The desktop app records your screen while you work. The recordings stay on your device.",
  },
  {
    title: "Review once a day",
    description:
      "Recount suggests time entries. Accept, edit or dismiss each one.",
  },
  {
    title: "Bill your clients",
    description:
      "See hours per client and project, and export them for your invoices.",
  },
];

const styles = stylex.create({
  hero: {
    alignItems: "center",
    display: "flex",
    flexDirection: "column",
    paddingBlockEnd: $spacing[12],
    paddingBlockStart: {
      default: "120px",
      [$breakpoint.mobile]: $spacing[16],
    },
    textAlign: "center",
  },
  title: {
    fontSize: "clamp(2.5rem, 6vw, 4rem)",
    fontWeight: $fontWeight.semibold,
    letterSpacing: "-0.035em",
    lineHeight: 1.05,
    maxWidth: "14ch",
  },
  lead: {
    color: $color.mutedForeground,
    fontSize: $fontSize.xl,
    marginBlockStart: $spacing[6],
  },
  leadSentence: {
    display: "block",
  },
  actions: {
    gap: $spacing[3],
    alignItems: "flex-start",
    display: "flex",
    flexWrap: "wrap",
    justifyContent: "center",
    marginBlockStart: $spacing[10],
  },
  download: {
    gap: $spacing[2],
    alignItems: "center",
    display: "flex",
    flexDirection: "column",
  },
  comingSoon: {
    color: $color.mutedForeground,
    fontSize: $fontSize.sm,
  },
  section: {
    paddingBlock: {
      default: "120px",
      [$breakpoint.mobile]: $spacing[16],
    },
  },
  sectionTitle: {
    fontSize: "2rem",
    fontWeight: $fontWeight.semibold,
    letterSpacing: "-0.025em",
  },
  steps: {
    gap: $spacing[8],
    listStyle: "none",
    display: "grid",
    gridTemplateColumns: {
      default: "repeat(3, 1fr)",
      [$breakpoint.mobile]: "1fr",
    },
    marginBlockStart: $spacing[10],
  },
  step: {
    borderBlockStartColor: $color.border,
    borderBlockStartStyle: "solid",
    borderBlockStartWidth: 1,
    paddingBlockStart: $spacing[6],
  },
  stepNumber: {
    color: $color.primary,
    fontSize: $fontSize.sm,
    fontVariantNumeric: "tabular-nums",
    fontWeight: $fontWeight.semibold,
  },
  stepTitle: {
    fontSize: $fontSize.lg,
    fontWeight: $fontWeight.semibold,
    marginBlockStart: $spacing[2],
  },
  stepDescription: {
    color: $color.mutedForeground,
    marginBlockStart: $spacing[2],
  },
});

function LandingPage() {
  return (
    <main>
      <section {...stylex.props(styles.hero)}>
        <h1 {...stylex.props(styles.title)}>Never lose billable hours again</h1>
        <p {...stylex.props(styles.lead)}>
          <span {...stylex.props(styles.leadSentence)}>
            Recount drafts your time entries from what you worked on.
          </span>
          <span {...stylex.props(styles.leadSentence)}>
            You check them once a day.
          </span>
        </p>
        <div {...stylex.props(styles.actions)}>
          <div {...stylex.props(styles.download)}>
            <Button size="xl" disabled={true}>
              Download for Mac
            </Button>
            <span {...stylex.props(styles.comingSoon)}>Coming soon</span>
          </div>
          <Button
            size="xl"
            variant="secondary"
            nativeButton={false}
            render={<a href={env.VITE_WEB_APP_URL.href}>Open web app</a>}
          />
        </div>
      </section>

      <section aria-labelledby="how-it-works" {...stylex.props(styles.section)}>
        <h2 id="how-it-works" {...stylex.props(styles.sectionTitle)}>
          How it works
        </h2>
        <ol {...stylex.props(styles.steps)}>
          {steps.map((step, index) => (
            <li key={step.title} {...stylex.props(styles.step)}>
              <span {...stylex.props(styles.stepNumber)}>{index + 1}</span>
              <h3 {...stylex.props(styles.stepTitle)}>{step.title}</h3>
              <p {...stylex.props(styles.stepDescription)}>
                {step.description}
              </p>
            </li>
          ))}
        </ol>
      </section>
    </main>
  );
}

export const Route = createFileRoute("/")({
  component: LandingPage,
});
