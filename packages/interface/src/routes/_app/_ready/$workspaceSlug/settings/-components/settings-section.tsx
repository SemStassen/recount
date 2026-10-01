import type { BaseProps, StyleXProps } from "@recount/ui/base-props";
import {
  colorVars,
  fontSizeVars,
  fontWeightVars,
  spacingVars,
} from "@recount/ui/tokens.stylex";
import * as stylex from "@stylexjs/stylex";
import { useId } from "react";
import type { ComponentProps, ReactNode } from "react";

type SettingsSectionProps = BaseProps<ComponentProps<"section">> &
  StyleXProps & {
    title: ReactNode;
    description?: ReactNode;
  };

export function SettingsSection({
  title,
  description,
  children,
  xstyle,
  ...props
}: SettingsSectionProps) {
  const headingId = useId();

  return (
    <section
      aria-labelledby={headingId}
      {...props}
      {...stylex.props(styles.section, xstyle)}
    >
      <header {...stylex.props(styles.header)}>
        <h2 id={headingId} {...stylex.props(styles.title)}>
          {title}
        </h2>
        {description != null && (
          <p {...stylex.props(styles.description)}>{description}</p>
        )}
      </header>
      {children}
    </section>
  );
}

const styles = stylex.create({
  section: {
    gap: spacingVars[4],
    display: "flex",
    flexDirection: "column",
  },
  header: {
    gap: spacingVars[1],
    display: "flex",
    flexDirection: "column",
  },
  title: {
    margin: 0,
    fontSize: fontSizeVars.md,
    fontWeight: fontWeightVars.medium,
    lineHeight: 1.4,
  },
  description: {
    margin: 0,
    color: colorVars.mutedForeground,
    fontSize: fontSizeVars.sm,
    lineHeight: 1.5,
  },
});
