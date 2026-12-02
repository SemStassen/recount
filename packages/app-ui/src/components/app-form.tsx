import type { CurrencyCode, HourlyRateAmount } from "@recount/domain/billing";
import { HexColor } from "@recount/kernel";
import { Button } from "@recount/ui/button";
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
import { Form } from "@recount/ui/form";
import { Input } from "@recount/ui/input";
import type { InputProps } from "@recount/ui/input";
import {
  InputGroup,
  InputGroupAddon,
  InputGroupInput,
  InputGroupText,
} from "@recount/ui/input-group";
import type { InputGroupProps } from "@recount/ui/input-group";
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
import {
  createFormHook,
  createFormHookContexts,
  revalidateLogic,
} from "@tanstack/react-form";
import { DateTime, Effect, Option, Schema } from "effect";
import type { Exit } from "effect";
import type { ComponentProps, PropsWithChildren } from "react";

import { HourlyRateInput } from "#lib/amount-input.ts";
import type { DayRange } from "#lib/date-time-format.ts";
import { makeMoneyFormat } from "#lib/make-money-format.ts";
import type {
  UserUiServices,
  WorkspaceUiServices,
} from "#runtime/ui-services.ts";
import { useUserRunner, useWorkspaceRunner } from "#runtime/use-runner.ts";
import type { ToastedFailure } from "#runtime/with-exit-toast.ts";

import { AppCombobox } from "./app-combobox.tsx";
import type { AppComboboxProps, AppComboboxValue } from "./app-combobox.tsx";
import { ColorPickerPopover } from "./color-picker-popover.tsx";
import { DayRangePicker } from "./day-range-picker.tsx";
import { TimeCombobox } from "./time-combobox.tsx";
import type { TimeComboboxProps } from "./time-combobox.tsx";

const { fieldContext, formContext, useFieldContext, useFormContext } =
  createFormHookContexts();

const ValidationError = Schema.Struct({ message: Schema.String });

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

interface FormFieldProps extends PropsWithChildren {
  layout?: FieldProps["layout"];
  field?: Omit<FieldProps, "dirty" | "invalid" | "layout" | "name" | "touched">;
  label: Omit<FieldLabelProps, "children"> & { children: React.ReactNode };
  description?: FieldDescriptionProps;
  error?: Omit<FieldErrorProps, "children">;
}

export function FormField({
  layout = "vertical",
  field: fieldProps,
  label,
  description,
  error,
  children,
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

  const labelContent = (
    <>
      <FieldLabel {...label} />
      {description && <FieldDescription {...description} />}
    </>
  );

  const controlContent = (
    <>
      {children}
      {/* Base UI shows a Field error only for its own validity, so match the form's errors. */}
      <FieldError {...error} match={errors.length > 0}>
        {errors.length === 0 ? null : validationMessage}
      </FieldError>
    </>
  );

  return (
    <Field
      {...fieldProps}
      dirty={field.state.meta.isDirty}
      invalid={errors.length > 0}
      layout={layout}
      name={field.name}
      touched={field.state.meta.isTouched}
      xstyle={[
        layout === "horizontal" && styles.horizontalField,
        fieldProps?.xstyle,
      ]}
    >
      {layout === "horizontal" ? (
        <>
          <div {...stylex.props(styles.horizontalContent)}>{labelContent}</div>
          <div {...stylex.props(styles.horizontalContent)}>
            {controlContent}
          </div>
        </>
      ) : (
        <>
          {labelContent}
          {controlContent}
        </>
      )}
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

interface FormInputGroupProps extends FormFieldProps {
  inputGroup?: Omit<InputGroupProps, "children">;
  input?: Omit<
    ComponentProps<typeof InputGroupInput>,
    "name" | "value" | "onChange" | "onBlur"
  >;
  prefix?: React.ReactNode;
  suffix?: React.ReactNode;
}

function FormInputGroup({
  inputGroup,
  input,
  prefix,
  suffix,
  ...props
}: FormInputGroupProps) {
  const field = useFieldContext<string>();

  return (
    <FormField {...props}>
      <InputGroup {...inputGroup}>
        {prefix != null && (
          <InputGroupAddon>
            <InputGroupText>{prefix}</InputGroupText>
          </InputGroupAddon>
        )}
        <InputGroupInput
          {...input}
          name={field.name}
          value={field.state.value}
          onChange={(event) => {
            field.handleChange(event.target.value);
          }}
          onBlur={field.handleBlur}
        />
        {suffix != null && (
          <InputGroupAddon align="inlineEnd">
            <InputGroupText>{suffix}</InputGroupText>
          </InputGroupAddon>
        )}
      </InputGroup>
    </FormField>
  );
}

interface FormHourlyRateProps extends FormFieldProps {
  currency: CurrencyCode;
  /** The rate that applies while the field is empty, shown as its placeholder. */
  inheritedHourlyRate: HourlyRateAmount | null;
}

function FormHourlyRate({
  currency,
  inheritedHourlyRate,
  ...props
}: FormHourlyRateProps) {
  return (
    <FormInputGroup
      {...props}
      prefix={makeMoneyFormat(currency).symbol}
      suffix="per hour"
      input={{
        placeholder: Schema.encodeSync(HourlyRateInput)(inheritedHourlyRate),
      }}
    />
  );
}

interface FormTextareaProps extends FormFieldProps {
  textarea: Omit<TextareaProps, "name" | "value" | "onChange" | "onBlur">;
}

function FormTextarea({ textarea, ...props }: FormTextareaProps) {
  const field = useFieldContext<string>();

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

interface FormComboboxProps<
  Value extends AppComboboxValue,
> extends FormFieldProps {
  combobox: Omit<AppComboboxProps<Value>, "value" | "onValueChange">;
}

function FormCombobox<Value extends AppComboboxValue>({
  combobox,
  ...props
}: FormComboboxProps<Value>) {
  const field = useFieldContext<Value | null>();

  return (
    <FormField {...props}>
      <AppCombobox
        {...combobox}
        value={field.state.value}
        onValueChange={field.handleChange}
        onOpenChange={(open, eventDetails) => {
          if (!open) {
            field.handleBlur();
          }

          combobox.onOpenChange?.(open, eventDetails);
        }}
      />
    </FormField>
  );
}

interface FormTimeComboboxProps extends FormFieldProps {
  /** The field stores the instant. The zone turns it into the times that are shown. */
  zone: DateTime.TimeZone;
  timeCombobox: Omit<TimeComboboxProps, "value" | "onValueChange">;
}

function FormTimeCombobox({
  zone,
  timeCombobox,
  ...props
}: FormTimeComboboxProps) {
  const field = useFieldContext<DateTime.Utc>();

  return (
    <FormField {...props}>
      <TimeCombobox
        {...timeCombobox}
        value={DateTime.setZone(field.state.value, zone)}
        onValueChange={(time) => {
          field.handleChange(DateTime.toUtc(time));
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

type FormColorPickerProps = FormFieldProps;

function FormColorPicker(props: FormColorPickerProps) {
  const field = useFieldContext<string>();

  return (
    <FormField {...props}>
      <ColorPickerPopover
        value={HexColor.make(field.state.value)}
        onValueChange={field.handleChange}
      />
    </FormField>
  );
}

type FormDayRangePickerProps = FormFieldProps;

function FormDayRangePicker(props: FormDayRangePickerProps) {
  const field = useFieldContext<DayRange>();

  return (
    <FormField {...props}>
      <DayRangePicker
        value={field.state.value}
        onValueChange={field.handleChange}
        onOpenChange={(isOpen) => {
          if (!isOpen) {
            field.handleBlur();
          }
        }}
      />
    </FormField>
  );
}

type FormRootProps = Omit<ComponentProps<typeof Form>, "onSubmit">;

function FormRoot(props: FormRootProps) {
  const form = useFormContext();

  return (
    <Form
      {...props}
      onSubmit={(event) => {
        event.preventDefault();
        // React bubbles submit through portals, so a dialog form would also submit a form it renders inside.
        event.stopPropagation();

        if (form.state.isSubmitting) {
          return;
        }

        void form.handleSubmit();
      }}
    />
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
          disabled={disabled}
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

const appFormHook = createFormHook({
  fieldComponents: {
    Input: FormInput,
    InputGroup: FormInputGroup,
    HourlyRate: FormHourlyRate,
    Textarea: FormTextarea,
    Select: FormSelect,
    Combobox: FormCombobox,
    TimeCombobox: FormTimeCombobox,
    Switch: FormSwitch,
    ColorPicker: FormColorPicker,
    DayRangePicker: FormDayRangePicker,
  },
  formComponents: { Form: FormRoot, SubmitButton: FormSubmitButton },
  fieldContext,
  formContext,
});

export const { withForm } = appFormHook;

interface UseAppFormWithRunnerOptions<
  S extends Schema.ConstraintDecoder<unknown>,
  A,
  R,
> {
  readonly formId?: string;
  readonly schema: S;
  readonly defaultValues: S["Encoded"];
  readonly onSubmit: (props: {
    readonly value: S["Type"];
  }) => Effect.Effect<A, ToastedFailure, R>;
  readonly onSuccess?:
    | ((props: {
        readonly value: S["Type"];
        readonly result: A;
      }) => Effect.Effect<unknown, ToastedFailure, R> | undefined)
    | ((props: { readonly value: S["Type"]; readonly result: A }) => void);
}

function useAppFormWithRunner<
  S extends Schema.ConstraintDecoder<unknown>,
  A,
  R,
>(
  {
    formId,
    schema,
    defaultValues,
    onSubmit,
    onSuccess,
  }: UseAppFormWithRunnerOptions<S, A, R>,
  runEffect: (
    effect: Effect.Effect<unknown, ToastedFailure, R>
  ) => Promise<Exit.Exit<unknown, ToastedFailure>>
) {
  const options = {
    defaultValues,
    validationLogic: revalidateLogic(),
    validators: {
      // Unwrap to a plain StandardSchemaV1 object so TanStack Form accepts Effect Schema's class wrapper.
      onDynamic: {
        "~standard": Schema.toStandardSchemaV1(schema)["~standard"],
      },
    },
    onSubmit: async ({ value }: { readonly value: S["Encoded"] }) => {
      await runEffect(
        Schema.decodeEffect(schema)(value).pipe(
          Effect.orDie,
          Effect.flatMap((decoded) =>
            onSubmit({ value: decoded }).pipe(
              Effect.flatMap((result) => {
                if (onSuccess === undefined) {
                  return Effect.void;
                }

                const next = onSuccess({ value: decoded, result });

                return Effect.isEffect(next) ? next : Effect.void;
              })
            )
          )
        )
      );
    },
  };

  // exactOptionalPropertyTypes rejects `formId: undefined`.
  return appFormHook.useAppForm(
    formId === undefined ? options : { ...options, formId }
  );
}

export function useWorkspaceForm<
  S extends Schema.ConstraintDecoder<unknown>,
  A = unknown,
>(options: UseAppFormWithRunnerOptions<S, A, WorkspaceUiServices>) {
  const [runEffect] = useWorkspaceRunner();

  return useAppFormWithRunner(options, runEffect);
}

export function useUserForm<
  S extends Schema.ConstraintDecoder<unknown>,
  A = unknown,
>(options: UseAppFormWithRunnerOptions<S, A, UserUiServices>) {
  const [runEffect] = useUserRunner();

  return useAppFormWithRunner(options, runEffect);
}
