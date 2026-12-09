import {
  $color,
  $fontSize,
  $fontWeight,
  $radius,
  $spacing,
} from "@recount/ui/tokens.stylex";
import * as stylex from "@stylexjs/stylex";

const styles = stylex.create({
  card: {
    padding: $spacing[4],
    borderColor: $color.border,
    borderRadius: $radius.xl,
    borderStyle: "solid",
    borderWidth: 1,
    gap: $spacing[4],
    backgroundColor: $color.card,
    color: $color.cardForeground,
    display: "flex",
    flexDirection: "column",
  },
  header: {
    gap: $spacing[2],
    alignItems: "center",
    display: "flex",
    justifyContent: "space-between",
    minHeight: $spacing[6],
  },
  title: {
    margin: 0,
    gap: $spacing[2],
    alignItems: "center",
    display: "flex",
    fontSize: $fontSize.md,
    fontWeight: $fontWeight.medium,
  },
  meta: {
    color: $color.mutedForeground,
    fontSize: $fontSize.sm,
  },
});

interface ProjectCardProps {
  readonly title: React.ReactNode;
  readonly meta?: React.ReactNode;
  readonly children: React.ReactNode;
}

export function ProjectCard({ title, meta, children }: ProjectCardProps) {
  return (
    <section {...stylex.props(styles.card)}>
      <div {...stylex.props(styles.header)}>
        <h2 {...stylex.props(styles.title)}>{title}</h2>
        {meta !== undefined && (
          <span {...stylex.props(styles.meta)}>{meta}</span>
        )}
      </div>
      {children}
    </section>
  );
}
