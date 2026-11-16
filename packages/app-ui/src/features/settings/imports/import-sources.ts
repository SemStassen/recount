import type { ImportSource } from "@recount/domain/connector";
import type {
  ExternalScopeListCredentials,
  ImportSourceCredentials,
} from "@recount/protocol/rpc/v1";

import earlyIcon from "./icons/early.svg";
import floatIcon from "./icons/float.svg";
import harvestIcon from "./icons/harvest.svg";
import togglIcon from "./icons/toggl.svg";

/** What each import step needs from one source. A step the source skips is null or false. */
interface ImportSourceConfig<Source extends ImportSource> {
  readonly label: string;
  readonly icon: string;
  readonly intro: string;
  readonly connect: {
    /** How the copy names the secrets, such as "API key and secret". */
    readonly secretsName: string;
    readonly fields: Record<
      keyof Extract<
        ImportSourceCredentials,
        { readonly provider: Source }
      >["secrets"],
      string
    >;
  };
  readonly externalScope: Source extends ExternalScopeListCredentials["provider"]
    ? {
        /** The source's own word for its external scope, such as "Workspace". */
        readonly label: string;
      }
    : null;
  readonly clients: boolean;
}

export const importSources = {
  float: {
    label: "Float",
    icon: floatIcon,
    intro:
      "Connect Float, pick the projects you want, and match their clients to yours. Nothing changes in Float.",
    connect: {
      secretsName: "API key",
      fields: { apiKey: "API key" },
    },
    externalScope: null,
    clients: true,
  },
  early: {
    label: "Early",
    icon: earlyIcon,
    intro:
      "Connect Early and pick the activities you want as projects. Nothing changes in Early.",
    connect: {
      secretsName: "API key and secret",
      fields: { apiKey: "API key", apiSecret: "API secret" },
    },
    externalScope: null,
    // Early has no clients, so its activities import as projects without one.
    clients: false,
  },
  toggl: {
    label: "Toggl",
    icon: togglIcon,
    intro:
      "Connect Toggl, pick the projects you want, and match their clients to yours. Nothing changes in Toggl.",
    connect: {
      secretsName: "API token",
      fields: { apiKey: "API token" },
    },
    externalScope: { label: "Workspace" },
    clients: true,
  },
  harvest: {
    label: "Harvest",
    icon: harvestIcon,
    intro:
      "Connect Harvest, pick the projects you want, and match their clients to yours. Nothing changes in Harvest.",
    connect: {
      secretsName: "personal access token",
      fields: { accessToken: "Personal access token" },
    },
    externalScope: { label: "Account" },
    clients: true,
  },
} satisfies { readonly [Source in ImportSource]: ImportSourceConfig<Source> };
