import { Option } from "effect";

import { ActionButton } from "#action/action-button.tsx";
import { getOauthClientQuery } from "#atoms/oauth-client.ts";
import { listOauthConsentsQuery } from "#atoms/oauth-consent.ts";
import type { OauthConsentView } from "#atoms/oauth-consent.ts";
import { useQueryOption } from "#atoms/use-query-option.ts";
import { useQuerySuspense } from "#atoms/use-query-suspense.ts";
import { listWorkspacesQuery } from "#atoms/workspace.ts";
import { AppAvatar } from "#components/app-avatar.tsx";
import { QueryResult } from "#components/query-result.tsx";

import { SettingsGroup, SettingsGroupRow } from "../settings-group.tsx";
import { SettingsSection } from "../settings-section.tsx";
import { revokeOauthConsentAction } from "./revoke-oauth-consent-action.ts";

interface OauthConsentRowProps {
  consent: OauthConsentView;
}

function OauthConsentRow({ consent }: OauthConsentRowProps) {
  const client = Option.getOrNull(
    useQueryOption(getOauthClientQuery(consent.clientId))
  );

  const workspace = useQuerySuspense(listWorkspacesQuery).find(
    ({ id }) => id === consent.referenceId
  );

  const name =
    client?.client_name ??
    URL.parse(consent.clientId)?.host ??
    consent.clientId;

  return (
    <SettingsGroupRow
      icon={
        <AppAvatar
          name={name}
          imageUrl={client?.logo_uri ?? null}
          shape="square"
          size="lg"
        />
      }
      label={name}
      description={
        <>
          {consent.scopes.join(", ")}
          {workspace != null && ` · ${workspace.name}`}
        </>
      }
    >
      <ActionButton
        action={revokeOauthConsentAction}
        subject={consent}
        variant="ghost"
      />
    </SettingsGroupRow>
  );
}

export function OauthConsentSettingsSection() {
  return (
    <SettingsSection
      title="Authorized applications"
      description="Applications you’ve approved to access your account."
    >
      <QueryResult
        query={listOauthConsentsQuery}
        failureTitle="Couldn't load authorized applications"
      >
        {(consents) => (
          <SettingsGroup>
            {consents.length === 0 ? (
              <SettingsGroupRow
                label="No authorized applications"
                description="Applications appear here after you approve access to Recount."
              />
            ) : (
              consents.map((consent) => (
                <OauthConsentRow key={consent.id} consent={consent} />
              ))
            )}
          </SettingsGroup>
        )}
      </QueryResult>
    </SettingsSection>
  );
}
