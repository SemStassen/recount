import { HourlyRateTarget } from "@recount/domain/billing";
import { getRouteApi } from "@tanstack/react-router";

import { AppPageContent } from "#components/app-page.tsx";
import { HourlyRateSchedule } from "#features/billing/hourly-rate-schedule.tsx";

const clientRoute = getRouteApi(
  "/_authenticated/_profile-complete/_workspace/$workspaceSlug/_app/clients/$clientId"
);

export function ClientRatesPage() {
  const { clientId } = clientRoute.useParams();

  return (
    <AppPageContent width="narrow">
      <HourlyRateSchedule
        target={HourlyRateTarget.cases.Client.make({ clientId })}
      />
    </AppPageContent>
  );
}
