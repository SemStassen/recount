import type { ComboboxProps, ComboboxTriggerProps } from "@recount/ui/combobox";
import {
  Combobox,
  ComboboxCollection,
  ComboboxContent,
  ComboboxEmpty,
  ComboboxGroup,
  ComboboxGroupLabel,
  ComboboxIcon,
  ComboboxInput,
  ComboboxInputGroup,
  ComboboxItem,
  ComboboxItemIcon,
  ComboboxList,
  ComboboxTrigger,
  ComboboxValue,
} from "@recount/ui/combobox";
import { Icons } from "@recount/ui/icons";

export type AppComboboxValue = string | number | bigint | null;

export interface AppComboboxItem<Value extends AppComboboxValue> {
  value: Value;
  /** Plain text, because the search matches against it. */
  label: string;
  icon?: React.ReactNode;
}

export interface AppComboboxGroup<Value extends AppComboboxValue> {
  label: string;
  items: ReadonlyArray<AppComboboxItem<Value>>;
}

export interface AppComboboxProps<Value extends AppComboboxValue> extends Omit<
  ComboboxProps<AppComboboxItem<Value>, false, AppComboboxItem<Value>>,
  "value" | "onValueChange" | "children" | "items"
> {
  value: Value | null;
  onValueChange: (value: Value | null) => void;
  items:
    | ReadonlyArray<AppComboboxItem<Value>>
    | ReadonlyArray<AppComboboxGroup<Value>>;
  placeholder?: string;
  trigger?: ComboboxTriggerProps;
}

interface AppComboboxItemContentProps<Value extends AppComboboxValue> {
  item: AppComboboxItem<Value>;
}

function AppComboboxItemContent<Value extends AppComboboxValue>({
  item,
}: AppComboboxItemContentProps<Value>) {
  return (
    <>
      {item.icon != null && <ComboboxItemIcon>{item.icon}</ComboboxItemIcon>}
      {item.label}
    </>
  );
}

/** A searchable picker of plain values, each shown with an optional icon, flat or in groups. */
export function AppCombobox<Value extends AppComboboxValue>({
  value,
  onValueChange,
  items,
  placeholder,
  trigger,
  ...combobox
}: AppComboboxProps<Value>) {
  const itemsByValue = new Map<Value | null, AppComboboxItem<Value>>(
    items
      .flatMap((entry) => ("items" in entry ? entry.items : [entry]))
      .map((item) => [item.value, item])
  );

  const renderItem = (item: AppComboboxItem<Value>) => (
    <ComboboxItem key={String(item.value)} value={item}>
      <AppComboboxItemContent item={item} />
    </ComboboxItem>
  );

  return (
    <Combobox
      {...combobox}
      items={items}
      value={itemsByValue.get(value) ?? null}
      onValueChange={(item) => {
        // Selecting the item object lets a null-valued row behave like every other option.
        onValueChange(item?.value ?? null);
      }}
    >
      <ComboboxTrigger {...trigger}>
        <ComboboxValue>
          {(item: AppComboboxItem<Value> | null) =>
            item == null ? placeholder : <AppComboboxItemContent item={item} />
          }
        </ComboboxValue>
        <ComboboxIcon />
      </ComboboxTrigger>
      <ComboboxContent>
        <ComboboxInputGroup>
          <Icons.Search />
          <ComboboxInput placeholder="Search..." />
        </ComboboxInputGroup>
        <ComboboxEmpty>No results found</ComboboxEmpty>
        <ComboboxList>
          {(entry: AppComboboxItem<Value> | AppComboboxGroup<Value>) => {
            if (!("items" in entry)) {
              return renderItem(entry);
            }

            return (
              <ComboboxGroup key={entry.label} items={entry.items}>
                <ComboboxGroupLabel>{entry.label}</ComboboxGroupLabel>
                <ComboboxCollection>{renderItem}</ComboboxCollection>
              </ComboboxGroup>
            );
          }}
        </ComboboxList>
      </ComboboxContent>
    </Combobox>
  );
}
