import type { StyleXProps } from "@recount/ui/base-props";
import { Kbd, KbdGroup } from "@recount/ui/kbd";
import { a11yStyles } from "@recount/ui/mixins.stylex";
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
  separatorMuted: {
    color: $color.mutedForeground,
  },
  separatorInverted: {
    opacity: 0.7,
  },
  kbdInverted: {
    borderColor: "color-mix(in oklch, currentColor 25%, transparent)",
    color: "inherit",
    height: $spacing[4],
    minWidth: $spacing[4],
  },
});

interface ShortcutKeysProps extends StyleXProps {
  readonly hotkey: Hotkey;
  readonly variant: "outline" | "ghost" | "inverted";
}

export function ShortcutKeys({ hotkey, variant, xstyle }: ShortcutKeysProps) {
  const formatForDisplay = useFormatForDisplay();

  // A shortcut's steps can repeat, such as G then G, so position is part of their identity.
  const steps = formatForDisplay([hotkey].flat(), { parts: true }).map(
    (keys, position) => ({ key: `${keys.join("+")}:${position}`, keys })
  );

  return (
    <span {...stylex.props(styles.root, xstyle)}>
      <span {...stylex.props(a11yStyles.visuallyHidden)}>
        {formatForDisplay(hotkey, { sequenceSeparator: " then " })}
      </span>
      {steps.map((step, position) => (
        <Fragment key={step.key}>
          {position > 0 && (
            <span
              aria-hidden={true}
              {...stylex.props(
                styles.separator,
                variant === "inverted"
                  ? styles.separatorInverted
                  : styles.separatorMuted
              )}
            >
              then
            </span>
          )}
          <KbdGroup aria-hidden={true}>
            {step.keys.map((key) => (
              <Kbd
                key={key}
                variant={variant === "ghost" ? "ghost" : "outline"}
                xstyle={variant === "inverted" ? styles.kbdInverted : undefined}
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
