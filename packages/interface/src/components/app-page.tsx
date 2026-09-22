import {
  colorVars,
  fontFamilyVars,
  fontSizeVars,
  fontWeightVars,
  spacingVars,
} from "@recount/ui/tokens.stylex";
import * as stylex from "@stylexjs/stylex";

interface AppPageProps {
  actions?: React.ReactNode;
  children: React.ReactNode;
  description?: React.ReactNode;
  title: React.ReactNode;
}

export function AppPage({
  actions,
  children,
  description,
  title,
}: AppPageProps) {
  return (
    <section {...stylex.props(styles.root)}>
      <header {...stylex.props(styles.header)}>
        <div>
          <h1 {...stylex.props(styles.title)}>{title}</h1>
          {description != null && (
            <p {...stylex.props(styles.description)}>{description}</p>
          )}
        </div>
        {actions != null && (
          <div {...stylex.props(styles.actions)}>{actions}</div>
        )}
      </header>
      <div {...stylex.props(styles.content)}>{children}</div>
    </section>
  );
}

const styles = stylex.create({
  root: {
    padding: spacingVars[6],
    gap: spacingVars[6],
    display: "flex",
    flexDirection: "column",
  },
  header: {
    borderColor: colorVars.border,
    borderStyle: "solid",
    borderWidth: 0,
    gap: spacingVars[4],
    alignItems: "end",
    display: "flex",
    justifyContent: "space-between",
    borderBottomWidth: 1,
    paddingBottom: spacingVars[3],
  },
  eyebrow: {
    margin: 0,
    color: colorVars.mutedForeground,
    fontFamily: fontFamilyVars.monospace,
    fontSize: fontSizeVars.xs,
    fontWeight: fontWeightVars.medium,
    textTransform: "uppercase",
  },
  title: {
    margin: 0,
    color: colorVars.foreground,
    fontSize: fontSizeVars.lg,
    fontWeight: fontWeightVars.semibold,
    lineHeight: 1.25,
  },
  description: {
    marginBlock: spacingVars[1],
    marginInline: 0,
    color: colorVars.mutedForeground,
    fontSize: fontSizeVars.sm,
  },
  actions: { gap: spacingVars[2], display: "flex", flexShrink: 0 },
  content: { minWidth: 0 },
});
