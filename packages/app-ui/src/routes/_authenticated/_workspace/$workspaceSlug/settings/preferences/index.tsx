import { createFileRoute } from "@tanstack/react-router";

import { AppPage, AppPageContent } from "#components/app-page.tsx";

import { SettingsContent } from "../-components/settings-content.tsx";
import {
  SettingsGroup,
  SettingsGroupRow,
} from "../-components/settings-group.tsx";
import { SettingsSection } from "../-components/settings-section.tsx";
import { ThemeSelect } from "./-components/theme-select.tsx";
import { WeekStartSelect } from "./-components/week-start-select.tsx";

export const Route = createFileRoute(
  "/_authenticated/_profileComplete/_workspace/$workspaceSlug/settings/preferences/"
)({
  component: RouteComponent,
});

function RouteComponent() {
  return (
    <AppPage>
      <AppPageContent width="narrow">
        <SettingsContent title="Preferences">
          <SettingsSection title="Appearance">
            <SettingsGroup>
              <SettingsGroupRow
                label="Theme"
                description="Choose how Recount looks on this device."
              >
                <ThemeSelect />
              </SettingsGroupRow>
            </SettingsGroup>
          </SettingsSection>
          <SettingsSection title="Calendar">
            <SettingsGroup>
              <SettingsGroupRow
                label="Week starts on"
                description="Applies in every workspace and on every device."
              >
                <WeekStartSelect />
              </SettingsGroupRow>
            </SettingsGroup>
          </SettingsSection>
        </SettingsContent>
      </AppPageContent>
    </AppPage>
  );
}
