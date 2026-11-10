import { ImportSource } from "@recount/domain/connector";
import { Avatar, AvatarImage } from "@recount/ui/avatar";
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
                icon={
                  <Avatar shape="square" size="md">
                    <AvatarImage
                      fit="contain"
                      src={importSourceDisplay[source].icon}
                      alt=""
                    />
                  </Avatar>
                }
                label={importSourceDisplay[source].label}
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
