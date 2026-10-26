import { Button } from "@recount/ui/button";
import { Icons } from "@recount/ui/icons";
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

export const Route = createFileRoute("/")({
  component: LandingPage,
});

const steps = [
  {
    title: "Work as usual",
    description:
      "The desktop app records what you work on. Screen recordings stay on your device.",
  },
  {
    title: "Review once a day",
    description: "Accept, edit or dismiss the suggested time entries.",
  },
  {
    title: "Bill your clients",
    description: "Report hours by client and project, and export them.",
  },
];

function LandingPage() {
  return (
    <div {...stylex.props(styles.page)}>
      <header {...stylex.props(styles.header)}>
        <a href="/" {...stylex.props(styles.brand)}>
          <Icons.Logo size={20} />
          Recount
        </a>
        <div {...stylex.props(styles.headerActions)}>
          <Button
            variant="ghost"
            nativeButton={false}
            render={<a href={env.VITE_WEB_APP_URL}>Sign in</a>}
          />
          <Button
            nativeButton={false}
            render={
              <a href={new URL("/signup", env.VITE_WEB_APP_URL).href}>
                Sign up
              </a>
            }
          />
        </div>
      </header>

      <main>
        <section {...stylex.props(styles.hero)}>
          <h1 {...stylex.props(styles.title)}>
            Time tracking that enters itself
          </h1>
          <p {...stylex.props(styles.lead)}>
            <span {...stylex.props(styles.leadSentence)}>
              Recount notes what you work on and suggests time entries.
            </span>
            <span {...stylex.props(styles.leadSentence)}>
              You review them once a day and bill your clients.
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
              render={<a href={env.VITE_WEB_APP_URL}>Open web app</a>}
            />
          </div>
        </section>

        <section
          aria-labelledby="how-it-works"
          {...stylex.props(styles.section)}
        >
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
    </div>
  );
}

const styles = stylex.create({
  page: {
    marginInline: "auto",
    paddingInline: {
      default: $spacing[8],
      [$breakpoint.mobile]: $spacing[4],
    },
    maxWidth: "1120px",
  },
  header: {
    alignItems: "center",
    backgroundColor: $color.background,
    display: "flex",
    insetBlockStart: 0,
    justifyContent: "space-between",
    position: "sticky",
    // Above the hero buttons, which are positioned.
    zIndex: 1,
    height: "64px",
  },
  headerActions: {
    gap: $spacing[2],
    display: "flex",
  },
  brand: {
    gap: $spacing[2],
    textDecoration: "none",
    alignItems: "center",
    color: $color.foreground,
    display: "inline-flex",
    fontWeight: $fontWeight.semibold,
  },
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
