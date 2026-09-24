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
import type { SwitchProps } from "@recount/ui/switch";
import { Switch } from "@recount/ui/switch";
import { createFormHook, createFormHookContexts } from "@tanstack/react-form";
import { Option, Schema } from "effect";
import type { PropsWithChildren } from "react";

const { fieldContext, formContext, useFieldContext } = createFormHookContexts();

const ValidationError = Schema.Struct({ message: Schema.String });

interface FormFieldProps extends PropsWithChildren {
  field?: Omit<FieldProps, "dirty" | "invalid" | "name" | "touched">;
  label: Omit<FieldLabelProps, "children"> & { children: React.ReactNode };
  description?: FieldDescriptionProps;
  error?: Omit<FieldErrorProps, "children">;
}

export function FormField({
  field: fieldProps,
  label,
  description,
  error,
  children,
}: FormFieldProps) {
  const field = useFieldContext<unknown>();

  const { errors, isDirty, isTouched } = field.state.meta;

  const validationError = Schema.decodeUnknownOption(ValidationError)(
    errors.at(0)
  );

  const validationMessage = Option.match(validationError, {
    onSome: ({ message }) => message,
    onNone: () => "Invalid value",
  });

  return (
    <Field
      {...fieldProps}
      dirty={isDirty}
      invalid={errors.length > 0}
      name={field.name}
      touched={isTouched}
    >
      <FieldLabel {...label} />
      {description && <FieldDescription {...description} />}
      {children}
      <FieldError {...error}>
        {errors.length === 0 ? null : validationMessage}
      </FieldError>
    </Field>
  );
}

interface FormInputProps extends FormFieldProps {
  input: Omit<InputProps, "name" | "value" | "onChange" | "onBlur">;
}

function FormInput({ input, ...props }: FormInputProps) {
  const field = useFieldContext<string>();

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
        }}
        onBlur={field.handleBlur}
      />
    </FormField>
  );
}

export const { useAppForm, withForm } = createFormHook({
  fieldComponents: {
    Input: FormInput,
    Select: FormSelect,
    Switch: FormSwitch,
  },
  formComponents: {},
  fieldContext,
  formContext,
});
