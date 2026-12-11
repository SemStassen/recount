import { HourlyRateTarget } from "@recount/domain/billing";
import { getRouteApi } from "@tanstack/react-router";

import { AppPage } from "#components/app-page.tsx";
import { HourlyRateSchedule } from "#features/billing/hourly-rate-schedule.tsx";

import { ClientPageHeader } from "./client-page-header.tsx";

const clientRoute = getRouteApi(
  "/_authenticated/_profile-complete/_workspace/$workspaceSlug/_app/clients/$clientId"
);

export function ClientRatesPage() {
  const { clientId } = clientRoute.useParams();
  const target = HourlyRateTarget.cases.Client.make({ clientId });

  return (
    <AppPage>
      <ClientPageHeader />
      <HourlyRateSchedule target={target} />
    </AppPage>
  );
}
