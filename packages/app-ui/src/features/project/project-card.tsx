import { Card, CardContent } from "@recount/ui/card";
import {
  $color,
  $fontSize,
  $fontWeight,
  $spacing,
} from "@recount/ui/tokens.stylex";
import * as stylex from "@stylexjs/stylex";

const styles = stylex.create({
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
    <Card render={<section />}>
      <CardContent>
        <div {...stylex.props(styles.header)}>
          <h2 {...stylex.props(styles.title)}>{title}</h2>
          {meta !== undefined && (
            <span {...stylex.props(styles.meta)}>{meta}</span>
          )}
        </div>
        {children}
      </CardContent>
    </Card>
  );
}
