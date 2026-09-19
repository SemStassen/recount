import {
  colorVars,
  fontSizeVars,
  fontWeightVars,
  radiusVars,
  spacingVars,
} from "@recount/ui/tokens.stylex";
import * as stylex from "@stylexjs/stylex";
import { createFileRoute } from "@tanstack/react-router";

import { useAppPlatform } from "#/platform/app-platform.tsx";

import { TrackerControls } from "./-components/tracker-controls.tsx";

export const Route = createFileRoute("/_app/_ready/observation/")({
  component: RouteComponent,
});

function RouteComponent() {
  const { screenObservation } = useAppPlatform();

  return (
    <main {...stylex.props(styles.page)}>
      <div {...stylex.props(styles.content)}>
        <p {...stylex.props(styles.eyebrow)}>Desktop settings</p>
        <h1 {...stylex.props(styles.title)}>Screen observation</h1>
        <p {...stylex.props(styles.description)}>
          Recount can observe on-screen activity locally to help reconstruct
          your work.
        </p>
        {screenObservation.kind === "supported" ? (
          <TrackerControls />
        ) : (
          <section {...stylex.props(styles.card)}>
            <h2 {...stylex.props(styles.cardTitle)}>Desktop app required</h2>
            <p {...stylex.props(styles.muted)}>
              Screen observation is available in the Recount desktop app.
            </p>
          </section>
        )}
      </div>
    </main>
  );
}

const styles = stylex.create({
  card: {
    display: "flex",
    flexDirection: "column",
    gap: spacingVars[3],
    padding: spacingVars[4],
    borderWidth: 1,
    borderStyle: "solid",
    borderColor: colorVars.border,
    borderRadius: radiusVars.xl,
    backgroundColor: colorVars.card,
  },
  cardTitle: {
    marginBlock: 0,
    fontSize: fontSizeVars.md,
    fontWeight: fontWeightVars.medium,
  },
  muted: {
    marginBlock: 0,
    color: colorVars.mutedForeground,
    fontSize: fontSizeVars.sm,
  },
  page: {
    minHeight: "100svh",
    padding: spacingVars[6],
  },
  content: {
    width: "100%",
    maxWidth: "640px",
    marginInline: "auto",
  },
  eyebrow: {
    marginBlock: 0,
    color: colorVars.mutedForeground,
    fontSize: fontSizeVars.sm,
    fontWeight: fontWeightVars.semibold,
    textTransform: "uppercase",
  },
  title: {
    marginBlockStart: spacingVars[2],
    marginBlockEnd: 0,
    fontSize: fontSizeVars.lg,
    fontWeight: fontWeightVars.semibold,
  },
  description: {
    marginBlockStart: spacingVars[2],
    marginBlockEnd: spacingVars[6],
    color: colorVars.mutedForeground,
  },
});
