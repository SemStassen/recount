import type { OAuthConsent } from "@better-auth/oauth-provider";
import type { WorkspaceView } from "@recount/protocol/rpc/workspace";
import * as stylex from "@stylexjs/stylex";
import { Option } from "effect";

import { ActionButton } from "#action/action-button.tsx";
import { getOauthClientQuery } from "#atoms/oauth-client.ts";
import { listOauthConsentsQuery } from "#atoms/oauth-consent.ts";
import { useQuerySuspense } from "#atoms/use-query-suspense.ts";
import { useQueryValue } from "#atoms/use-query-value.ts";
import { listWorkspacesQuery } from "#atoms/workspace.ts";
import { AppAvatar } from "#components/app-avatar.tsx";
import { QueryResult } from "#components/query-result.tsx";

import { SettingsGroup, SettingsGroupRow } from "../settings-group.tsx";
import { SettingsSection } from "../settings-section.tsx";
import { revokeOauthConsentAction } from "./revoke-oauth-consent-action.ts";

const styles = stylex.create({
  details: {
    overflowWrap: "anywhere",
  },
});

interface OauthConsentRowProps {
  consent: OAuthConsent<ReadonlyArray<string>>;
  workspaces: ReadonlyArray<WorkspaceView>;
}

function OauthConsentRow({ consent, workspaces }: OauthConsentRowProps) {
  const client = Option.getOrNull(
    useQueryValue(getOauthClientQuery(consent.clientId))
  );

  const workspace = workspaces.find(({ id }) => id === consent.referenceId);

  const name =
    client?.client_name ??
    URL.parse(consent.clientId)?.host ??
    consent.clientId;

  const description = [consent.scopes.join(", "), workspace?.name]
    .filter((part) => part != null && part !== "")
    .join(" · ");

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
      description={<span {...stylex.props(styles.details)}>{description}</span>}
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
  const workspaces = useQuerySuspense(listWorkspacesQuery);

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
                <OauthConsentRow
                  key={consent.id}
                  consent={consent}
                  workspaces={workspaces}
                />
              ))
            )}
          </SettingsGroup>
        )}
      </QueryResult>
    </SettingsSection>
  );
}
