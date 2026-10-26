import type { BaseProps, StyleXProps } from "@recount/ui/base-props";
import {
  $color,
  $fontSize,
  $fontWeight,
  $spacing,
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

type SettingsSubsectionProps = BaseProps<ComponentProps<"section">> &
  StyleXProps & {
    title: ReactNode;
    description?: ReactNode;
  };

export function SettingsSubsection({
  title,
  description,
  children,
  xstyle,
  ...props
}: SettingsSubsectionProps) {
  const headingId = useId();

  return (
    <section
      aria-labelledby={headingId}
      {...props}
      {...stylex.props(styles.subsection, xstyle)}
    >
      <header {...stylex.props(styles.header)}>
        <h3 id={headingId} {...stylex.props(styles.subsectionTitle)}>
          {title}
        </h3>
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
    gap: $spacing[4],
    display: "flex",
    flexDirection: "column",
  },
  subsection: {
    gap: $spacing[3],
    display: "flex",
    flexDirection: "column",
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
  subsectionTitle: {
    fontSize: $fontSize.sm,
    fontWeight: $fontWeight.medium,
    lineHeight: 1.4,
  },
  description: {
    color: $color.mutedForeground,
    fontSize: $fontSize.sm,
    lineHeight: 1.5,
  },
});
