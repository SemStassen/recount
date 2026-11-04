import { ImportSource } from "@recount/domain/connector";
import { Button } from "@recount/ui/button";
import * as stylex from "@stylexjs/stylex";
import { Link } from "@tanstack/react-router";

import { AppPage, AppPageContent } from "#components/app-page.tsx";
import { importSourceDisplay } from "#features/settings/imports/import-assistant/import-source-display.ts";
import { SettingsContent } from "#features/settings/settings-content.tsx";
import {
  SettingsGroup,
  SettingsGroupRow,
} from "#features/settings/settings-group.tsx";

const styles = stylex.create({
  icon: {
    flexShrink: 0,
    objectFit: "contain",
    height: 28,
    width: 28,
  },
});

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
                  <img
                    src={importSourceDisplay[source].icon}
                    alt=""
                    {...stylex.props(styles.icon)}
                  />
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
