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
import type { PropsWithChildren } from "react";

const { fieldContext, formContext, useFieldContext } = createFormHookContexts();

function formatValidationError(error: unknown): string {
  if (typeof error === "string") {
    return error;
  }

  if (error instanceof Error) {
    return error.message;
  }

  if (
    typeof error === "object" &&
    error !== null &&
    "message" in error &&
    typeof error.message === "string"
  ) {
    return error.message;
  }

  return "Invalid value";
}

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
  const validationError: unknown = errors.at(0);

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
        {validationError === undefined
          ? null
          : formatValidationError(validationError)}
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
