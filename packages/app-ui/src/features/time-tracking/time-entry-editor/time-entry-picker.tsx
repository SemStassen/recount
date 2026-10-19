import {
  Combobox,
  ComboboxContent,
  ComboboxEmpty,
  ComboboxInput,
  ComboboxItem,
  ComboboxList,
  ComboboxTrigger,
  ComboboxValue,
} from "@recount/ui/combobox";
import type { ComboboxTriggerProps } from "@recount/ui/combobox";
import type { FieldProps } from "@recount/ui/field";
import { Field, FieldLabel } from "@recount/ui/field";
import { a11yStyles } from "@recount/ui/mixins.stylex";
import type { ReactNode } from "react";

interface Item<Value> {
  readonly value: Value;
  readonly label: ReactNode;
}

/** A controlled picker: selection belongs to the editor actor, popup/search to Base UI. */
export function TimeEntryPicker<Value extends string | number | null>({
  name,
  label,
  value,
  items,
  isDisabled,
  onChange,
  trigger,
  xstyle,
  itemToStringLabel,
}: {
  readonly name: string;
  readonly label: string;
  readonly value: Value;
  readonly items: ReadonlyArray<Item<Value>>;
  readonly isDisabled: boolean;
  readonly onChange: (value: Value | null) => void;
  readonly trigger?: ComboboxTriggerProps;
  readonly xstyle?: FieldProps["xstyle"];
  readonly itemToStringLabel?: (item: Item<Value>) => string;
}) {
  return (
    <Field name={name} xstyle={xstyle}>
      <FieldLabel xstyle={a11yStyles.visuallyHidden}>{label}</FieldLabel>
      <Combobox
        items={items}
        itemToStringLabel={itemToStringLabel}
        value={items.find((item) => item.value === value) ?? null}
        disabled={isDisabled}
        onValueChange={(item) => {
          onChange(item?.value ?? null);
        }}
      >
        <ComboboxTrigger {...trigger}>
          <ComboboxValue />
        </ComboboxTrigger>
        <ComboboxContent>
          <ComboboxInput />
          <ComboboxEmpty>No results found</ComboboxEmpty>
          <ComboboxList>
            {(item: Item<Value>) => (
              <ComboboxItem key={String(item.value)} value={item}>
                {item.label}
              </ComboboxItem>
            )}
          </ComboboxList>
        </ComboboxContent>
      </Combobox>
    </Field>
  );
}
