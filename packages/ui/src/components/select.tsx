import { Select as SelectPrimitive } from "@base-ui/react/select";

export function Select<Value>(props: SelectPrimitive.Root.Props<Value>) {
  return <SelectPrimitive.Root {...props} />;
}

export function SelectLabel(props: SelectPrimitive.Label.Props) {
  return <SelectPrimitive.Label {...props} />;
}

export function SelectTrigger(props: SelectPrimitive.Trigger.Props) {
  return <SelectPrimitive.Trigger {...props} />;
}

export function SelectValue(props: SelectPrimitive.Value.Props) {
  return <SelectPrimitive.Value {...props} />;
}

export function SelectIcon(props: SelectPrimitive.Icon.Props) {
  return <SelectPrimitive.Icon {...props} />;
}

export function SelectBackdrop(props: SelectPrimitive.Backdrop.Props) {
  return <SelectPrimitive.Backdrop {...props} />;
}

export function SelectPortal(props: SelectPrimitive.Portal.Props) {
  return <SelectPrimitive.Portal {...props} />;
}

export function SelectPositioner(props: SelectPrimitive.Positioner.Props) {
  return <SelectPrimitive.Positioner {...props} />;
}

export function SelectPopup(props: SelectPrimitive.Popup.Props) {
  return <SelectPrimitive.Popup {...props} />;
}

export function SelectList(props: SelectPrimitive.List.Props) {
  return <SelectPrimitive.List {...props} />;
}

export function SelectArrow(props: SelectPrimitive.Arrow.Props) {
  return <SelectPrimitive.Arrow {...props} />;
}

export function SelectItem(props: SelectPrimitive.Item.Props) {
  return <SelectPrimitive.Item {...props} />;
}

export function SelectItemText(props: SelectPrimitive.ItemText.Props) {
  return <SelectPrimitive.ItemText {...props} />;
}

export function SelectItemIndicator(
  props: SelectPrimitive.ItemIndicator.Props
) {
  return <SelectPrimitive.ItemIndicator {...props} />;
}

export function SelectGroup(props: SelectPrimitive.Group.Props) {
  return <SelectPrimitive.Group {...props} />;
}

export function SelectGroupLabel(props: SelectPrimitive.GroupLabel.Props) {
  return <SelectPrimitive.GroupLabel {...props} />;
}

export function SelectScrollUpArrow(
  props: SelectPrimitive.ScrollUpArrow.Props
) {
  return <SelectPrimitive.ScrollUpArrow {...props} />;
}

export function SelectScrollDownArrow(
  props: SelectPrimitive.ScrollDownArrow.Props
) {
  return <SelectPrimitive.ScrollDownArrow {...props} />;
}

export function SelectSeparator(props: SelectPrimitive.Separator.Props) {
  return <SelectPrimitive.Separator {...props} />;
}

export interface SelectContentProps {
  children: React.ReactNode;
}

export function SelectContent({ children }: SelectContentProps) {
  return (
    <SelectPortal>
      <SelectPositioner>
        <SelectPopup>
          <SelectList>{children}</SelectList>
        </SelectPopup>
      </SelectPositioner>
    </SelectPortal>
  );
}

export { Select as SelectPrimitive } from "@base-ui/react/select";
