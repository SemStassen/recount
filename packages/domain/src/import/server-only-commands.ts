import {
  IntegrationId,
  workspaceMembersWith,
  WorkspaceCommand,
} from "@recount/kernel";
import { Schema } from "effect";

import { ClientNotFoundError } from "#client";
import {
  ImportSourceCredentials,
  ProviderCredentialsRejectedError,
  ProviderUnavailableError,
} from "#connector";
import { IntegrationNotFoundError } from "#integration";
import { ClientNotAssignableError } from "#project";

import { ImportClientChoiceMissingError } from "./import-errors.ts";
import { ImportSelection } from "./import-selection.ts";

const ImportResult = Schema.Struct({
  imported: Schema.Int.check(Schema.isGreaterThanOrEqualTo(0)),
});

const IntegrationImportResult = Schema.Struct({
  imported: Schema.Int.check(Schema.isGreaterThanOrEqualTo(0)),
  skipped: Schema.Int.check(Schema.isGreaterThanOrEqualTo(0)),
});

// Each Import also needs the permissions of the Commands it dispatches.
export const ApplyIntegrationImportCommand = WorkspaceCommand(
  "import/ApplyIntegrationImport",
  {
    integrationId: IntegrationId,
  },
  {
    lane: "server-only",
    access: workspaceMembersWith("manageImports", "manageProjects"),
    rejects: [
      IntegrationNotFoundError,
      ProviderCredentialsRejectedError,
      ProviderUnavailableError,
    ],
    success: IntegrationImportResult,
  }
);

export type ApplyIntegrationImportCommand =
  typeof ApplyIntegrationImportCommand.Type;

export const ApplyImportCommand = WorkspaceCommand(
  "import/ApplyImport",
  {
    credentials: ImportSourceCredentials,
    ...ImportSelection.fields,
  },
  {
    lane: "server-only",
    access: workspaceMembersWith(
      "manageImports",
      "manageClients",
      "manageProjects"
    ),
    rejects: [
      ProviderCredentialsRejectedError,
      ProviderUnavailableError,
      ImportClientChoiceMissingError,
      ClientNotFoundError,
      ClientNotAssignableError,
    ],
    success: ImportResult,
  }
);

export type ApplyImportCommand = typeof ApplyImportCommand.Type;
