import type { CurrencyCode } from "@recount/domain/billing";
import { HexColor } from "@recount/kernel";
import { Button } from "@recount/ui/button";
import type { ComboboxProps, ComboboxTriggerProps } from "@recount/ui/combobox";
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
import type {
  FieldDescriptionProps,
  FieldErrorProps,
  FieldLabelProps,
  FieldProps,
} from "@recount/ui/field";
import {
  Field,
  FieldDescription,
  FieldError,
  FieldLabel,
} from "@recount/ui/field";
import { Input } from "@recount/ui/input";
import type { InputProps } from "@recount/ui/input";
import {
  InputGroup,
  InputGroupAddon,
  InputGroupInput,
  InputGroupText,
} from "@recount/ui/input-group";
import type {
  SelectItemProps,
  SelectProps,
  SelectValueProps,
} from "@recount/ui/select";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectItemIndicator,
  SelectItemText,
  SelectTrigger,
  SelectValue,
} from "@recount/ui/select";
import { Spinner } from "@recount/ui/spinner";
import type { SwitchProps } from "@recount/ui/switch";
import { Switch } from "@recount/ui/switch";
import { Textarea } from "@recount/ui/textarea";
import type { TextareaProps } from "@recount/ui/textarea";
import * as stylex from "@stylexjs/stylex";
import { createFormHook, createFormHookContexts } from "@tanstack/react-form";
import { DateTime, Option, Schema } from "effect";
import type { ComponentProps, KeyboardEvent, PropsWithChildren } from "react";

import { zonedFromMillis } from "#lib/utils/date-time.ts";
import { currencySymbol } from "#lib/utils/money-format.ts";

import { ColorPickerPopover } from "./color-picker-popover.tsx";
import { TimeCombobox } from "./time-combobox.tsx";
import type { TimeComboboxProps } from "./time-combobox.tsx";

const { fieldContext, formContext, useFieldContext, useFormContext } =
  createFormHookContexts();

const ValidationError = Schema.Struct({ message: Schema.String });

interface FieldLayoutProps extends PropsWithChildren {
  layout?: FieldProps["layout"];
  field?: Omit<FieldProps, "layout">;
  label: Omit<FieldLabelProps, "children"> & { children: React.ReactNode };
  description?: FieldDescriptionProps;
}

/** The label and control of a field, also for a value that the form does not hold. */
export function FieldLayout({
  layout = "vertical",
  field,
  label,
  description,
  children,
}: FieldLayoutProps) {
  const labelContent = (
    <>
      <FieldLabel {...label} />
      {description && <FieldDescription {...description} />}
    </>
  );

  return (
    <Field
      {...field}
      layout={layout}
      xstyle={[
        layout === "horizontal" && styles.horizontalField,
        field?.xstyle,
      ]}
    >
      {layout === "horizontal" ? (
        <>
          <div {...stylex.props(styles.horizontalContent)}>{labelContent}</div>
          <div {...stylex.props(styles.horizontalContent)}>{children}</div>
        </>
      ) : (
        <>
          {labelContent}
          {children}
        </>
      )}
    </Field>
  );
}

export interface FormFieldProps extends Omit<FieldLayoutProps, "field"> {
  field?: Omit<FieldProps, "dirty" | "invalid" | "layout" | "name" | "touched">;
  error?: Omit<FieldErrorProps, "children">;
}

export function FormField({
  field: fieldProps,
  error,
  children,
  ...props
}: FormFieldProps) {
  const field = useFieldContext<unknown>();

  const { errors } = field.state.meta;

  const validationError = Schema.decodeUnknownOption(ValidationError)(
    errors.at(0)
  );

  const validationMessage = Option.match(validationError, {
    onSome: ({ message }) => message,
    onNone: () => "Invalid value",
  });

  return (
    <FieldLayout
      {...props}
      field={{
        ...fieldProps,
        dirty: field.state.meta.isDirty,
        invalid: errors.length > 0,
        name: field.name,
        touched: field.state.meta.isTouched,
      }}
    >
      {children}
      {/* Base UI shows a Field error only for its own validity, so match the form's errors. */}
      <FieldError {...error} match={errors.length > 0}>
        {errors.length === 0 ? null : validationMessage}
      </FieldError>
    </FieldLayout>
  );
}

/**
 * Keys of a text field that commits by itself, which is a field outside a submit form: Enter
 * commits a single-line field, and Escape puts back the committed value.
 */
function useCommitKeys() {
  const field = useFieldContext<unknown>();

  return (event: KeyboardEvent<HTMLInputElement | HTMLTextAreaElement>) => {
    const control = event.currentTarget;

    if (control.form !== null) {
      return;
    }

    if (event.key === "Escape") {
      field.form.resetField(field.name);
      control.blur();
    }

    if (event.key === "Enter" && control instanceof HTMLInputElement) {
      control.blur();
    }
  };
}

interface FormInputProps extends FormFieldProps {
  input: Omit<InputProps, "name" | "value" | "onChange" | "onBlur">;
}

function FormInput({ input, ...props }: FormInputProps) {
  const field = useFieldContext<string>();
  const handleCommitKeys = useCommitKeys();

  return (
    <FormField {...props}>
      <Input
        {...input}
        name={field.name}
        value={field.state.value}
        onChange={(event) => {
          field.handleChange(event.target.value);
        }}
        onBlur={field.handleBlur}
        onKeyDown={(event) => {
          input.onKeyDown?.(event);
          handleCommitKeys(event);
        }}
      />
    </FormField>
  );
}

interface FormTextareaProps extends FormFieldProps {
  textarea: Omit<TextareaProps, "name" | "value" | "onChange" | "onBlur">;
}

function FormTextarea({ textarea, ...props }: FormTextareaProps) {
  const field = useFieldContext<string>();
  const handleCommitKeys = useCommitKeys();

  return (
    <FormField {...props}>
      <Textarea
        {...textarea}
        name={field.name}
        value={field.state.value}
        onChange={(event) => {
          field.handleChange(event.target.value);
        }}
        onBlur={field.handleBlur}
        onKeyDown={(event) => {
          textarea.onKeyDown?.(event);
          handleCommitKeys(event);
        }}
      />
    </FormField>
  );
}

interface FormSelectProps<
  Value extends string | number | null,
  Multiple extends boolean | undefined = false,
> extends FormFieldProps {
  select: Omit<
    SelectProps<Value, Multiple>,
    "name" | "value" | "onValueChange" | "items"
  > & {
    items: ReadonlyArray<
      Omit<SelectItemProps, "value" | "children"> & {
        value: Value;
        label: React.ReactNode;
      }
    >;
    placeholder?: SelectValueProps["placeholder"];
  };
}

function FormSelect<
  Value extends string | number | null,
  Multiple extends boolean | undefined = false,
>({
  select: { items, placeholder, ...select },
  ...props
}: FormSelectProps<Value, Multiple>) {
  const field = useFieldContext<SelectProps<Value, Multiple>["value"]>();

  return (
    <FormField {...props}>
      <Select
        {...select}
        items={items}
        name={field.name}
        value={field.state.value}
        onValueChange={(nextValue) => {
          field.handleChange(nextValue);
          field.handleBlur();
        }}
      >
        <SelectTrigger onBlur={field.handleBlur}>
          <SelectValue placeholder={placeholder} />
        </SelectTrigger>
        <SelectContent>
          {items.map(({ label, ...item }) => (
            <SelectItem key={JSON.stringify(item.value)} {...item}>
              <SelectItemText>{label}</SelectItemText>
              <SelectItemIndicator />
            </SelectItem>
          ))}
        </SelectContent>
      </Select>
    </FormField>
  );
}

interface FormSwitchProps extends FormFieldProps {
  switch?: Omit<SwitchProps, "name" | "checked" | "onCheckedChange" | "onBlur">;
}

type FormComboboxValue = string | number | bigint | null;

interface FormComboboxItem<Value extends FormComboboxValue> {
  value: Value;
  label: React.ReactNode;
}

interface FormComboboxProps<
  Value extends FormComboboxValue,
> extends FormFieldProps {
  combobox: Omit<
    ComboboxProps<FormComboboxItem<Value>, false, FormComboboxItem<Value>>,
    "value" | "onValueChange" | "children" | "items"
  > & {
    items: ReadonlyArray<FormComboboxItem<Value>>;
  };
  trigger?: ComboboxTriggerProps;
}

function FormCombobox<Value extends FormComboboxValue>({
  combobox: { items, ...combobox },
  trigger,
  ...props
}: FormComboboxProps<Value>) {
  const field = useFieldContext<Value | null>();

  const itemsByValue = new Map<Value | null, FormComboboxItem<Value>>(
    items.map((item) => [item.value, item])
  );

  return (
    <FormField {...props}>
      <Combobox
        {...combobox}
        items={items}
        value={itemsByValue.get(field.state.value) ?? null}
        onValueChange={(item) => {
          // Selecting the item object lets a null-valued row behave like every other option.
          field.handleChange(item?.value ?? null);
        }}
        onOpenChange={(open, eventDetails) => {
          if (!open) {
            field.handleBlur();
          }

          combobox.onOpenChange?.(open, eventDetails);
        }}
      >
        <ComboboxTrigger {...trigger}>
          <ComboboxValue />
        </ComboboxTrigger>
        <ComboboxContent>
          <ComboboxInput />
          <ComboboxEmpty>No results found</ComboboxEmpty>
          <ComboboxList>
            {(item: FormComboboxItem<Value>) => (
              <ComboboxItem key={String(item.value)} value={item}>
                {item.label}
              </ComboboxItem>
            )}
          </ComboboxList>
        </ComboboxContent>
      </Combobox>
    </FormField>
  );
}

interface FormTimeComboboxProps extends FormFieldProps {
  /** The field stores epoch milliseconds. The zone turns them into the times that are shown. */
  zone: DateTime.TimeZone;
  timeCombobox: Omit<TimeComboboxProps, "value" | "onValueChange">;
}

function FormTimeCombobox({
  zone,
  timeCombobox,
  ...props
}: FormTimeComboboxProps) {
  const field = useFieldContext<number>();

  return (
    <FormField {...props}>
      <TimeCombobox
        {...timeCombobox}
        value={zonedFromMillis(field.state.value, zone)}
        onValueChange={(time) => {
          field.handleChange(DateTime.toEpochMillis(time));
        }}
        onOpenChange={(open, eventDetails) => {
          if (!open) {
            field.handleBlur();
          }

          timeCombobox.onOpenChange?.(open, eventDetails);
        }}
      />
    </FormField>
  );
}

interface FormHourlyRateProps extends FormFieldProps {
  currency: CurrencyCode;
  /** The rate that applies while the field is empty. */
  placeholder?: string | undefined;
}

function FormHourlyRate({
  currency,
  placeholder,
  ...props
}: FormHourlyRateProps) {
  const field = useFieldContext<string>();
  const handleCommitKeys = useCommitKeys();

  return (
    <FormField {...props}>
      <InputGroup>
        <InputGroupAddon>
          <InputGroupText>{currencySymbol(currency)}</InputGroupText>
        </InputGroupAddon>
        <InputGroupInput
          name={field.name}
          placeholder={placeholder}
          value={field.state.value}
          onChange={(event) => {
            field.handleChange(event.target.value);
          }}
          onBlur={field.handleBlur}
          onKeyDown={handleCommitKeys}
        />
        <InputGroupAddon align="inlineEnd">
          <InputGroupText>per hour</InputGroupText>
        </InputGroupAddon>
      </InputGroup>
    </FormField>
  );
}

function FormSwitch({ switch: switchProps, ...props }: FormSwitchProps) {
  const field = useFieldContext<boolean>();

  return (
    <FormField {...props}>
      <Switch
        {...switchProps}
        name={field.name}
        checked={field.state.value}
        onCheckedChange={(checked) => {
          field.handleChange(checked);
          field.handleBlur();
        }}
        onBlur={field.handleBlur}
      />
    </FormField>
  );
}

type FormColorPickerProps = FormFieldProps;

function FormColorPicker(props: FormColorPickerProps) {
  const field = useFieldContext<string>();

  return (
    <FormField {...props}>
      <ColorPickerPopover
        value={HexColor.make(field.state.value)}
        onValueChange={field.handleChange}
        onOpenChange={(open) => {
          if (!open) {
            field.handleBlur();
          }
        }}
      />
    </FormField>
  );
}

type FormSubmitButtonProps = Omit<ComponentProps<typeof Button>, "type">;

function FormSubmitButton({
  children,
  disabled = false,
  ...props
}: FormSubmitButtonProps) {
  const form = useFormContext();

  return (
    <form.Subscribe selector={(state) => state.isSubmitting}>
      {(isSubmitting) => (
        <Button
          {...props}
          type="submit"
          disabled={disabled || isSubmitting}
          aria-busy={isSubmitting}
        >
          <span
            {...stylex.props(
              styles.submitLabel,
              isSubmitting && styles.hiddenSubmitLabel
            )}
          >
            {children}
          </span>
          {isSubmitting ? (
            <span {...stylex.props(styles.submitSpinner)}>
              <Spinner size="sm" />
            </span>
          ) : null}
        </Button>
      )}
    </form.Subscribe>
  );
}

export const { useAppForm, withForm } = createFormHook({
  fieldComponents: {
    Input: FormInput,
    Textarea: FormTextarea,
    Select: FormSelect,
    Combobox: FormCombobox,
    TimeCombobox: FormTimeCombobox,
    HourlyRate: FormHourlyRate,
    Switch: FormSwitch,
    ColorPicker: FormColorPicker,
  },
  formComponents: { SubmitButton: FormSubmitButton },
  fieldContext,
  formContext,
});

const styles = stylex.create({
  submitLabel: {
    gap: "inherit",
    alignItems: "center",
    display: "inline-flex",
    justifyContent: "center",
  },
  hiddenSubmitLabel: {
    opacity: 0,
  },
  submitSpinner: {
    inset: 0,
    alignItems: "center",
    display: "flex",
    justifyContent: "center",
    pointerEvents: "none",
    position: "absolute",
  },
  horizontalField: {
    width: "100%",
  },
  horizontalContent: {
    display: "flex",
    flexDirection: "column",
  },
});
