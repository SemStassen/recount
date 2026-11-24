import { IntegrationId, WorkspaceCommand } from "@recount/kernel";
import { Schema } from "effect";

import { ClientNotFoundError } from "#client";
import {
  ProviderCredentialsRejectedError,
  ImportSourceCredentials,
} from "#connector";
import { IntegrationNotFoundError } from "#integration";
import { ClientNotAssignableError } from "#project";

import { ImportClientChoiceMissingError } from "./import-errors.ts";
import { ImportSelection } from "./import-selection.ts";

const ImportCount = Schema.Int.check(Schema.isGreaterThanOrEqualTo(0));

// Each Import also needs the permissions of the Commands it dispatches.
export const ApplyIntegrationImportCommand = WorkspaceCommand(
  "import/ApplyIntegrationImport",
  { integrationId: IntegrationId },
  {
    access: ["manageImports", "manageProjects"],
    rejects: [IntegrationNotFoundError, ProviderCredentialsRejectedError],
    success: Schema.Struct({ imported: ImportCount, skipped: ImportCount }),
  }
);

export type ApplyIntegrationImportCommand =
  typeof ApplyIntegrationImportCommand.Type;

export const ApplyImportCommand = WorkspaceCommand(
  "import/ApplyImport",
  { credentials: ImportSourceCredentials, ...ImportSelection.fields },
  {
    access: ["manageImports", "manageClients", "manageProjects"],
    rejects: [
      ProviderCredentialsRejectedError,
      ImportClientChoiceMissingError,
      ClientNotFoundError,
      ClientNotAssignableError,
    ],
    success: Schema.Struct({ imported: ImportCount }),
  }
);

export type ApplyImportCommand = typeof ApplyImportCommand.Type;
