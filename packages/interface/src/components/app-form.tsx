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
    Switch: FormSwitch,
  },
  formComponents: {},
  fieldContext,
  formContext,
});
