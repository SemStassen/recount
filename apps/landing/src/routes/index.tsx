import { Button } from "@recount/ui/button";
import { Icons } from "@recount/ui/icons";
import {
  $boxShadow,
  $breakpoint,
  $color,
  $fontSize,
  $fontWeight,
  $radius,
  $spacing,
} from "@recount/ui/tokens.stylex";
import * as stylex from "@stylexjs/stylex";
import { createFileRoute } from "@tanstack/react-router";

import { env } from "../env.ts";

export const Route = createFileRoute("/")({
  component: LandingPage,
});

const macDownloadUrl = "https://releases.recount.dev/mac";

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
        <Button
          variant="ghost"
          nativeButton={false}
          render={<a href={env.VITE_WEB_APP_URL}>Sign in</a>}
        />
      </header>

      <main>
        <section {...stylex.props(styles.hero)}>
          <h1 {...stylex.props(styles.title)}>
            Time tracking that fills itself in
          </h1>
          <p {...stylex.props(styles.lead)}>
            Recount notes what you work on and suggests time entries. You review
            them once a day and bill your clients.
          </p>
          <div {...stylex.props(styles.actions)}>
            <Button
              size="xl"
              nativeButton={false}
              render={<a href={macDownloadUrl}>Download for Mac</a>}
            />
            <Button
              size="xl"
              variant="secondary"
              nativeButton={false}
              render={<a href={env.VITE_WEB_APP_URL}>Open web app</a>}
            />
          </div>
        </section>

        <figure {...stylex.props(styles.screenshot)}>
          <picture>
            <source
              srcSet="/calendar-dark.webp"
              media="(prefers-color-scheme: dark)"
            />
            <img
              src="/calendar-light.webp"
              alt="A week of time entries in the Recount calendar"
              width={2880}
              height={1240}
              {...stylex.props(styles.screenshotImage)}
            />
          </picture>
        </figure>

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
    display: "flex",
    justifyContent: "space-between",
    height: "64px",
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
    textWrap: "balance",
    maxWidth: "14ch",
  },
  lead: {
    color: $color.mutedForeground,
    fontSize: $fontSize.xl,
    marginBlockStart: $spacing[6],
    textWrap: "pretty",
    maxWidth: "44ch",
  },
  actions: {
    gap: $spacing[3],
    display: "flex",
    flexWrap: "wrap",
    justifyContent: "center",
    marginBlockStart: $spacing[10],
  },
  screenshot: {
    borderColor: $color.border,
    borderRadius: $radius.xl,
    borderStyle: "solid",
    borderWidth: 1,
    overflow: "hidden",
    boxShadow: $boxShadow.lg,
  },
  screenshotImage: {
    display: "block",
    height: "auto",
    width: "100%",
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
