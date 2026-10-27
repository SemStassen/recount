import { Button } from "@recount/ui/button";
import { Link, createFileRoute } from "@tanstack/react-router";

import { AppPage, AppPageContent } from "#components/app-page.tsx";

import { SettingsContent } from "../-components/settings-content.tsx";
import {
  SettingsGroup,
  SettingsGroupRow,
} from "../-components/settings-group.tsx";

export const Route = createFileRoute(
  "/_authenticated/_profileComplete/_workspace/$workspaceSlug/settings/imports/"
)({
  component: RouteComponent,
});

function RouteComponent() {
  return (
    <AppPage>
      <AppPageContent width="narrow">
        <SettingsContent title="Imports">
          <SettingsGroup>
            <SettingsGroupRow
              label="Float"
              description="Import projects and clients."
            >
              <Button
                nativeButton={false}
                variant="secondary"
                render={
                  <Link
                    from="/$workspaceSlug"
                    to="/$workspaceSlug/settings/imports/float"
                  >
                    Import
                  </Link>
                }
              />
            </SettingsGroupRow>
          </SettingsGroup>
        </SettingsContent>
      </AppPageContent>
    </AppPage>
  );
}
