import { AppPage, AppPageContent } from "#components/app-page.tsx";

import { SettingsContent } from "../settings-content.tsx";
import { OauthConsentSettingsSection } from "./oauth-consent-settings-section.tsx";
import { SessionSettingsSection } from "./session-settings-section.tsx";

export function SecuritySettingsPage() {
  return (
    <AppPage>
      <AppPageContent width="narrow">
        <SettingsContent title="Security & access">
          <SessionSettingsSection />
          <OauthConsentSettingsSection />
        </SettingsContent>
      </AppPageContent>
    </AppPage>
  );
}
