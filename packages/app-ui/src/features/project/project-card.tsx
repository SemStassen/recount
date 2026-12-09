import { Card, CardContent } from "@recount/ui/card";
import {
  Collapsible,
  CollapsiblePanel,
  CollapsibleTrigger,
} from "@recount/ui/collapsible";
import { Icons } from "@recount/ui/icons";
import {
  $color,
  $duration,
  $easing,
  $fontSize,
  $fontWeight,
  $radius,
  $spacing,
} from "@recount/ui/tokens.stylex";
import * as stylex from "@stylexjs/stylex";

const styles = stylex.create({
  collapsibleContent: {
    gap: 0,
  },
  header: {
    gap: $spacing[2],
    alignItems: "center",
    display: "flex",
    justifyContent: "space-between",
    minHeight: $spacing[6],
  },
  heading: {
    margin: 0,
    fontSize: $fontSize.md,
    fontWeight: $fontWeight.medium,
  },
  title: {
    margin: 0,
    gap: $spacing[2],
    alignItems: "center",
    display: "flex",
    fontSize: $fontSize.md,
    fontWeight: $fontWeight.medium,
  },
  trigger: {
    borderRadius: $radius.sm,
    gap: $spacing[2],
    alignItems: "center",
    display: "flex",
    justifyContent: "space-between",
    minHeight: $spacing[6],
    width: "100%",
  },
  chevron: {
    color: $color.mutedForeground,
    flexShrink: 0,
    transform: {
      default: "rotate(-90deg)",
      [stylex.when.ancestor(":is([data-panel-open])")]: "rotate(0deg)",
    },
    transitionDuration: $duration.fast,
    transitionProperty: "transform",
    transitionTimingFunction: $easing.standard,
  },
  body: {
    gap: $spacing[4],
    display: "flex",
    flexDirection: "column",
    paddingBlockStart: $spacing[4],
  },
  meta: {
    color: $color.mutedForeground,
    fontSize: $fontSize.sm,
  },
});

interface ProjectCardProps {
  readonly title: React.ReactNode;
  readonly meta?: React.ReactNode;
  readonly collapsible?: boolean;
  readonly children: React.ReactNode;
}

export function ProjectCard({
  title,
  meta,
  collapsible = false,
  children,
}: ProjectCardProps) {
  if (collapsible) {
    return (
      <Card render={<section />}>
        <Collapsible defaultOpen={true}>
          <CardContent xstyle={styles.collapsibleContent}>
            <h2 {...stylex.props(styles.heading)}>
              <CollapsibleTrigger xstyle={styles.trigger}>
                <span {...stylex.props(styles.title)}>{title}</span>
                <Icons.ChevronDown xstyle={styles.chevron} />
              </CollapsibleTrigger>
            </h2>
            <CollapsiblePanel keepMounted={true}>
              <div {...stylex.props(styles.body)}>{children}</div>
            </CollapsiblePanel>
          </CardContent>
        </Collapsible>
      </Card>
    );
  }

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
