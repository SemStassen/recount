import type { StyleXProps } from "@recount/ui/base-props";
import { Kbd, KbdGroup } from "@recount/ui/kbd";
import { $color, $fontSize, $spacing } from "@recount/ui/tokens.stylex";
import * as stylex from "@stylexjs/stylex";
import { useFormatForDisplay } from "@tanstack/react-hotkeys";
import type { Hotkey } from "@tanstack/react-hotkeys";
import { Fragment } from "react";

const styles = stylex.create({
  root: {
    gap: $spacing[1],
    alignItems: "center",
    display: "inline-flex",
    flexShrink: 0,
  },
  separator: {
    fontSize: $fontSize.xs,
  },
  separatorMenu: {
    color: $color.mutedForeground,
  },
  separatorTooltip: {
    opacity: 0.7,
  },
  kbdTooltip: {
    borderColor: "color-mix(in oklch, currentColor 25%, transparent)",
    color: "inherit",
    height: 16,
    minWidth: 16,
  },
});

interface ActionShortcutProps extends StyleXProps {
  readonly hotkey: Hotkey;
  readonly variant: "command-menu" | "menu" | "tooltip";
}

export function ActionShortcut({
  hotkey,
  variant,
  xstyle,
}: ActionShortcutProps) {
  const formatForDisplay = useFormatForDisplay();
  const steps = formatForDisplay([hotkey].flat(), { parts: true });

  return (
    <span
      aria-label={formatForDisplay(hotkey, { sequenceSeparator: " then " })}
      {...stylex.props(styles.root, xstyle)}
    >
      {steps.map((keys, step) => (
        // oxlint-disable-next-line react/no-array-index-key -- A shortcut's steps are fixed and can repeat, such as G then G; position is their identity.
        <Fragment key={step}>
          {step > 0 && (
            <span
              aria-hidden={true}
              {...stylex.props(
                styles.separator,
                variant === "tooltip"
                  ? styles.separatorTooltip
                  : styles.separatorMenu
              )}
            >
              then
            </span>
          )}
          <KbdGroup aria-hidden={true}>
            {keys.map((key) => (
              <Kbd
                key={key}
                variant={variant === "menu" ? "ghost" : "outline"}
                xstyle={variant === "tooltip" ? styles.kbdTooltip : undefined}
              >
                {key}
              </Kbd>
            ))}
          </KbdGroup>
        </Fragment>
      ))}
    </span>
  );
}
