import { HexColor } from "@recount/kernel";
import { Button } from "@recount/ui/button";
import { FieldControl } from "@recount/ui/field";
import { Icons } from "@recount/ui/icons";
import { Popover, PopoverContent, PopoverTrigger } from "@recount/ui/popover";
import { TogglePrimitive } from "@recount/ui/toggle";
import { ToggleGroupPrimitive } from "@recount/ui/toggle-group";
import { $boxShadow, $radius, $spacing } from "@recount/ui/tokens.stylex";
import { Tooltip, TooltipContent, TooltipTrigger } from "@recount/ui/tooltip";
import * as stylex from "@stylexjs/stylex";
import * as colorPicker from "@zag-js/color-picker";
import { mergeProps, normalizeProps, useMachine } from "@zag-js/react";
import { useId, useState } from "react";
import type { HTMLAttributes } from "react";

const colorPresets = [
  { color: HexColor.make("#A2A6AC"), label: "Grey" },
  { color: HexColor.make("#95A2B3"), label: "Dark Grey" },
  { color: HexColor.make("#5E6AD2"), label: "Purple" },
  { color: HexColor.make("#26B5CE"), label: "Teal" },
  { color: HexColor.make("#4CB782"), label: "Green" },
  { color: HexColor.make("#F0BF00"), label: "Yellow" },
  { color: HexColor.make("#E78F41"), label: "Orange" },
  { color: HexColor.make("#C79B94"), label: "Pink" },
  { color: HexColor.make("#EB5757"), label: "Red" },
] as const;

export interface ColorPickerPopoverProps {
  value: HexColor;
  onValueChange: (value: HexColor) => void;
  /** A drag changes the value many times, so a caller that saves listens for the close. */
  onOpenChange?: (isOpen: boolean) => void;
}

export function ColorPickerPopover({
  value,
  onValueChange,
  onOpenChange,
}: ColorPickerPopoverProps) {
  const [editingColor, setEditingColor] = useState(() =>
    colorPicker.parse(value).toFormat("hsba")
  );

  // Keep hue/saturation through achromatic edits; only replace state for an external change.
  if (editingColor.toString("hex").toLowerCase() !== value.toLowerCase()) {
    setEditingColor(colorPicker.parse(value).toFormat("hsba"));
  }

  const service = useMachine(colorPicker.machine, {
    id: useId(),
    inline: true,
    value: editingColor,
    defaultFormat: "hsba",
    onValueChange: ({ value: nextValue }) => {
      setEditingColor(nextValue.toFormat("hsba"));
      onValueChange(HexColor.make(nextValue.toString("hex")));
    },
  });

  const picker = colorPicker.connect(service, normalizeProps);
  const color = picker.value.toString("hex");

  const selectedPreset = colorPresets.find(
    (preset) => preset.color.toLowerCase() === value.toLowerCase()
  );

  const hueSlider = { channel: "hue", orientation: "vertical" } as const;

  return (
    <Popover onOpenChange={onOpenChange}>
      <FieldControl
        value={value}
        render={
          <PopoverTrigger
            render={
              <Button type="button" variant="ghost" size="xl">
                <div {...stylex.props(styles.valueSwatch(color))} />
              </Button>
            }
          />
        }
      />
      <PopoverContent xstyle={styles.popoverContent}>
        <ToggleGroupPrimitive
          value={selectedPreset ? [selectedPreset.color] : []}
          multiple={false}
          onValueChange={([nextColor]) => {
            if (nextColor !== undefined) {
              picker.setValue(nextColor);
            }
          }}
          {...stylex.props(styles.swatchGroup)}
        >
          {colorPresets.map((preset) => (
            <Tooltip key={preset.color}>
              <TooltipTrigger
                render={
                  <TogglePrimitive
                    value={preset.color}
                    render={(props, state) => (
                      <button type="button" {...props}>
                        {state.pressed ? <Icons.Check /> : null}
                      </button>
                    )}
                  />
                }
                xstyle={styles.swatchTrigger(preset.color)}
              />
              <TooltipContent>{preset.label}</TooltipContent>
            </Tooltip>
          ))}
        </ToggleGroupPrimitive>
        <div {...stylex.props(styles.controlsLayout)}>
          <div
            {...mergeProps(picker.getAreaProps(), stylex.props(styles.area))}
          >
            <div
              {...mergeProps(
                picker.getAreaBackgroundProps(),
                stylex.props(styles.areaBackground)
              )}
            />
            <div
              {...mergeProps(
                allowPopoverEscape(picker.getAreaThumbProps()),
                stylex.props(styles.thumbBase, styles.areaThumb)
              )}
            />
          </div>
          <div
            {...mergeProps(
              picker.getChannelSliderProps(hueSlider),
              stylex.props(styles.channelSlider)
            )}
          >
            <div
              {...mergeProps(
                picker.getChannelSliderTrackProps(hueSlider),
                stylex.props(styles.channelSliderTrack)
              )}
            />
            <div
              {...mergeProps(
                allowPopoverEscape(
                  picker.getChannelSliderThumbProps(hueSlider)
                ),
                stylex.props(styles.thumbBase, styles.channelSliderThumb)
              )}
            />
          </div>
        </div>
      </PopoverContent>
    </Popover>
  );
}

function allowPopoverEscape(
  props: HTMLAttributes<HTMLElement>
): HTMLAttributes<HTMLElement> {
  return {
    ...props,
    onKeyDown: (event: React.KeyboardEvent<HTMLElement>) => {
      if (event.key !== "Escape") {
        props.onKeyDown?.(event);
      }
    },
  };
}

const styles = stylex.create({
  valueSwatch: (color: string) => ({
    borderRadius: $radius.full,
    backgroundColor: color,
    height: 24,
    width: 24,
  }),
  popoverContent: {
    gap: $spacing[2],
    display: "flex",
    flexDirection: "column",
  },
  swatchGroup: {
    gap: $spacing[2],
    display: "flex",
    justifyContent: "space-between",
  },
  swatchTrigger: (color: HexColor) => ({
    borderRadius: $radius.full,
    outline: { default: "none", ":focus-visible": `2px solid ${color}` },
    alignItems: "center",
    backgroundColor: color,
    color: "white",
    display: "flex",
    justifyContent: "center",
    outlineOffset: 1,
    height: 24,
    width: 24,
  }),
  controlsLayout: {
    gap: $spacing[4],
    display: "flex",
    height: 100,
  },
  area: {
    flex: 1,
  },
  areaBackground: {
    borderRadius: $radius.md,
    height: "100%",
    width: "100%",
  },
  channelSlider: {
    width: 8,
  },
  channelSliderTrack: {
    borderRadius: $radius.full,
    height: "100%",
    width: "100%",
  },
  thumbBase: {
    borderColor: "white",
    borderStyle: "solid",
    borderWidth: 1,
    outline: { default: "none", ":focus-visible": "2px solid currentColor" },
    boxShadow: $boxShadow.md,
    outlineOffset: 1,
  },
  areaThumb: {
    borderRadius: $radius.full,
    height: 14,
    width: 14,
  },
  channelSliderThumb: {
    borderRadius: $radius.sm,
    transform: "translate(-50%, -50%)",
    height: 10,
    width: 20,
  },
});
