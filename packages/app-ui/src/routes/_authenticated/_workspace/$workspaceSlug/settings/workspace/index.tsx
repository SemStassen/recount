import { CurrencyCode } from "@recount/domain/billing";
import { Workspace } from "@recount/domain/workspace";
import type { WorkspacePatch } from "@recount/domain/workspace";
import { Slug } from "@recount/kernel";
import { Form } from "@recount/ui/form";
import {
  InputGroup,
  InputGroupAddon,
  InputGroupInput,
  InputGroupText,
} from "@recount/ui/input-group";
import { useToastManager } from "@recount/ui/toast";
import { revalidateLogic } from "@tanstack/react-form";
import { createFileRoute, useRouter } from "@tanstack/react-router";
import { Exit, Schema } from "effect";

import { updateWorkspaceMutation } from "#atoms/workspaces.ts";
import { FormField, useAppForm } from "#components/app-form.tsx";
import { AppPage, AppPageContent } from "#components/app-page.tsx";
import { HourlyRateInput } from "#features/billing/hourly-rate-input.ts";
import { useWorkspaceAtomSet } from "#hooks/workspace-atoms.ts";
import { failureMessage } from "#lib/failure-message.ts";
import { changedValues } from "#lib/utils/changed-values.ts";
import { appRuntime } from "#runtime/runtime.ts";

import { SettingsContent } from "../-components/settings-content.tsx";
import {
  SettingsGroup,
  SettingsGroupRow,
} from "../-components/settings-group.tsx";
import { SettingsSection } from "../-components/settings-section.tsx";

export const Route = createFileRoute(
  "/_authenticated/_profileComplete/_workspace/$workspaceSlug/settings/workspace/"
)({
  component: RouteComponent,
});

const UpdateWorkspaceSchema = Schema.Struct({
  name: Workspace.fields.name,
  slug: Slug,
});

const UpdateBillingSchema = Schema.Struct({
  currency: Workspace.fields.currency,
  hourlyRate: HourlyRateInput,
});

const currencyNames = new Intl.DisplayNames(undefined, { type: "currency" });

const currencyItems = Intl.supportedValuesOf("currency").map((code) => {
  const currency = CurrencyCode.make(code);

  return {
    value: currency,
    label: `${currencyNames.of(currency) ?? currency} (${currency})`,
  };
});

function RouteComponent() {
  const { workspace } = Route.useRouteContext();
  const router = useRouter();
  const toastManager = useToastManager();

  const updateWorkspace = useWorkspaceAtomSet(updateWorkspaceMutation, {
    mode: "promiseExit",
  });

  const saveWorkspace = async (patch: WorkspacePatch) => {
    const exit = await updateWorkspace(changedValues(workspace, patch));

    Exit.match(exit, {
      onSuccess: () => {
        void router.invalidate();

        toastManager.add({
          type: "success",
          title: "Workspace updated",
        });
      },
      onFailure: (cause) => {
        toastManager.add({
          type: "error",
          title: "Couldn't update workspace",
          description: failureMessage(cause, {
            "rpc/v1/WorkspaceNotFoundError": "This workspace no longer exists.",
          }),
        });
      },
    });
  };

  const defaultValues: typeof UpdateWorkspaceSchema.Encoded = {
    name: workspace.name,
    slug: workspace.slug,
  };

  const form = useAppForm({
    formId: "update-workspace",
    defaultValues,
    validationLogic: revalidateLogic(),
    validators: {
      onDynamic: Schema.toStandardSchemaV1(UpdateWorkspaceSchema),
    },
    onSubmit: async ({ value }) => {
      // The slug cannot change yet.
      const { slug: _slug, ...input } = await appRuntime.runPromise(
        Schema.decodeEffect(UpdateWorkspaceSchema)(value)
      );

      await saveWorkspace(input);
    },
  });

  const billingDefaultValues: typeof UpdateBillingSchema.Encoded = {
    currency: workspace.currency,
    hourlyRate: Schema.encodeSync(HourlyRateInput)(workspace.hourlyRate),
  };

  const billingForm = useAppForm({
    formId: "update-workspace-billing",
    defaultValues: billingDefaultValues,
    validationLogic: revalidateLogic(),
    validators: {
      onDynamic: Schema.toStandardSchemaV1(UpdateBillingSchema),
    },
    onSubmit: async ({ value }) => {
      await saveWorkspace(
        await appRuntime.runPromise(
          Schema.decodeEffect(UpdateBillingSchema)(value)
        )
      );
    },
  });

  return (
    <AppPage>
      <AppPageContent width="narrow">
        <SettingsContent title="Workspace">
          <SettingsSection title="Details">
            <SettingsGroup>
              <Form
                onSubmit={(e) => {
                  e.preventDefault();
                  void form.handleSubmit();
                }}
              >
                <SettingsGroupRow>
                  <form.AppField
                    name="name"
                    children={(field) => (
                      <field.Input
                        layout="horizontal"
                        label={{ children: "Name" }}
                        input={{
                          type: "text",
                        }}
                      />
                    )}
                  />
                </SettingsGroupRow>
                <SettingsGroupRow>
                  <form.AppField
                    name="slug"
                    children={(field) => (
                      <FormField
                        layout="horizontal"
                        label={{
                          children: "Slug",
                        }}
                      >
                        <InputGroup>
                          <InputGroupAddon>
                            <InputGroupText>recount.dev/</InputGroupText>
                          </InputGroupAddon>
                          <InputGroupInput
                            disabled={true}
                            name={field.name}
                            value={field.state.value}
                            onChange={(e) => {
                              field.handleChange(e.target.value);
                            }}
                            onBlur={field.handleBlur}
                          />
                        </InputGroup>
                      </FormField>
                    )}
                  />
                </SettingsGroupRow>
                <SettingsGroupRow>
                  <form.AppForm>
                    <form.SubmitButton>Save</form.SubmitButton>
                  </form.AppForm>
                </SettingsGroupRow>
              </Form>
            </SettingsGroup>
          </SettingsSection>
          <SettingsSection title="Billing">
            <SettingsGroup>
              <Form
                onSubmit={(e) => {
                  e.preventDefault();
                  void billingForm.handleSubmit();
                }}
              >
                <SettingsGroupRow>
                  <billingForm.AppField
                    name="currency"
                    children={(field) => (
                      <field.Combobox
                        layout="horizontal"
                        label={{ children: "Currency" }}
                        combobox={{ items: currencyItems }}
                      />
                    )}
                  />
                </SettingsGroupRow>
                <SettingsGroupRow>
                  <billingForm.Subscribe
                    selector={(state) => state.values.currency}
                    children={(currency) => (
                      <billingForm.AppField
                        name="hourlyRate"
                        children={(field) => (
                          <field.HourlyRate
                            layout="horizontal"
                            label={{ children: "Default rate" }}
                            description={{
                              children:
                                "Applies to clients and projects without a rate of their own.",
                            }}
                            currency={CurrencyCode.make(currency)}
                          />
                        )}
                      />
                    )}
                  />
                </SettingsGroupRow>
                <SettingsGroupRow>
                  <billingForm.AppForm>
                    <billingForm.SubmitButton>Save</billingForm.SubmitButton>
                  </billingForm.AppForm>
                </SettingsGroupRow>
              </Form>
            </SettingsGroup>
          </SettingsSection>
        </SettingsContent>
      </AppPageContent>
    </AppPage>
  );
}
