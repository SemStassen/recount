import { AppPage, AppPageContent } from "#components/app-page.tsx";
import { SettingsContent } from "#features/settings/settings-content.tsx";
import {
  SettingsGroup,
  SettingsGroupRow,
} from "#features/settings/settings-group.tsx";
import { SettingsSection } from "#features/settings/settings-section.tsx";

import { ClockFormatSelect } from "./clock-format-select.tsx";
import { ThemeSelect } from "./theme-select.tsx";
import { WeekStartSelect } from "./week-start-select.tsx";

export function PreferencesSettingsPage() {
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
          <SettingsSection
            title="Date and time"
            description="Applies in every workspace and on every device."
          >
            <SettingsGroup>
              <SettingsGroupRow label="Week starts on">
                <WeekStartSelect />
              </SettingsGroupRow>
              <SettingsGroupRow label="Time format">
                <ClockFormatSelect />
              </SettingsGroupRow>
            </SettingsGroup>
          </SettingsSection>
        </SettingsContent>
      </AppPageContent>
    </AppPage>
  );
}
