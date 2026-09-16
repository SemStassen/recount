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
  input: Omit<InputProps, "name" | "onBlur" | "onChange" | "value">;
}

function FormInput({ input, ...props }: FormInputProps) {
  const field = useFieldContext<string>();

  return (
    <FormField {...props}>
      <Input
        {...input}
        name={field.name}
        value={field.state.value}
        onBlur={field.handleBlur}
        onChange={(event) => {
          field.handleChange(event.target.value);
        }}
      />
    </FormField>
  );
}

export const { useAppForm, withForm } = createFormHook({
  fieldComponents: {
    Input: FormInput,
  },
  formComponents: {},
  fieldContext,
  formContext,
});
