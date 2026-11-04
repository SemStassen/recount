import { ImportSource } from "@recount/domain/integrations";
import { Button } from "@recount/ui/button";
import { Link } from "@tanstack/react-router";

import { AppPage, AppPageContent } from "#components/app-page.tsx";
import { importSourceDisplay } from "#features/settings/imports/import-assistant/import-source-display.ts";
import { SettingsContent } from "#features/settings/settings-content.tsx";
import {
  SettingsGroup,
  SettingsGroupRow,
} from "#features/settings/settings-group.tsx";

export function ImportsSettingsPage() {
  return (
    <AppPage>
      <AppPageContent width="narrow">
        <SettingsContent title="Imports">
          <SettingsGroup>
            {ImportSource.literals.map((source) => (
              <SettingsGroupRow
                key={source}
                label={importSourceDisplay[source].label}
                description={importSourceDisplay[source].description}
              >
                <Button
                  nativeButton={false}
                  variant="secondary"
                  render={
                    <Link
                      from="/$workspaceSlug"
                      to="/$workspaceSlug/settings/imports/$source"
                      params={{ source }}
                    >
                      Import
                    </Link>
                  }
                />
              </SettingsGroupRow>
            ))}
          </SettingsGroup>
        </SettingsContent>
      </AppPageContent>
    </AppPage>
  );
}
