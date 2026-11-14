import type { ImportSource } from "@recount/domain/connector";
import type {
  ExternalScopeListCredentials,
  ImportSourceCredentials,
} from "@recount/protocol/rpc/v1";

import earlyIcon from "./icons/early.svg";
import floatIcon from "./icons/float.svg";
import harvestIcon from "./icons/harvest.svg";
import togglIcon from "./icons/toggl.svg";

interface ImportSourceConfig<Source extends ImportSource> {
  readonly label: string;
  readonly icon: string;
  readonly description: string;
  /** How the connect step names the secrets, such as "API key and secret". */
  readonly secretsName: string;
  readonly secretLabels: Record<
    keyof Extract<
      ImportSourceCredentials,
      { readonly provider: Source }
    >["secrets"],
    string
  >;
  readonly importsClients: boolean;
  /** The source's own word for its external scope, such as "Workspace", or null when its credentials reach only one. */
  readonly externalScopeLabel: Source extends ExternalScopeListCredentials["provider"]
    ? string
    : null;
}

export const importSources = {
  float: {
    label: "Float",
    icon: floatIcon,
    description:
      "Connect Float, pick the projects you want, and match their clients to yours. Nothing changes in Float.",
    secretsName: "API key",
    secretLabels: { apiKey: "API key" },
    importsClients: true,
    externalScopeLabel: null,
  },
  early: {
    label: "Early",
    icon: earlyIcon,
    description:
      "Connect Early and pick the activities you want as projects. Nothing changes in Early.",
    secretsName: "API key and secret",
    secretLabels: { apiKey: "API key", apiSecret: "API secret" },
    // Early has no clients, so its activities import as projects without one.
    importsClients: false,
    externalScopeLabel: null,
  },
  toggl: {
    label: "Toggl",
    icon: togglIcon,
    description:
      "Connect Toggl, pick the projects you want, and match their clients to yours. Nothing changes in Toggl.",
    secretsName: "API token",
    secretLabels: { apiKey: "API token" },
    importsClients: true,
    externalScopeLabel: "Workspace",
  },
  harvest: {
    label: "Harvest",
    icon: harvestIcon,
    description:
      "Connect Harvest, pick the projects you want, and match their clients to yours. Nothing changes in Harvest.",
    secretsName: "personal access token",
    secretLabels: { accessToken: "Personal access token" },
    importsClients: true,
    externalScopeLabel: "Account",
  },
} satisfies { readonly [Source in ImportSource]: ImportSourceConfig<Source> };
