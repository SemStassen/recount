import {
  generateUuid,
  ImportId,
  IntegrationId,
  workspaceMembersWith,
  WorkspaceCommand,
} from "@recount/kernel";
import { Effect, Schema } from "effect";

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

const GeneratedImportId = ImportId.pipe(
  Schema.withConstructorDefault(
    Effect.sync(() => ImportId.make(generateUuid()))
  )
);

// Each Import also needs the permissions of the Commands it dispatches.
export const ApplyIntegrationImportCommand = WorkspaceCommand(
  "import/ApplyIntegrationImport",
  {
    importId: GeneratedImportId,
    integrationId: IntegrationId,
  },
  {
    access: workspaceMembersWith("manageImports", "manageProjects"),
    rejects: [
      IntegrationNotFoundError,
      ProviderCredentialsRejectedError,
      ProviderUnavailableError,
    ],
  }
);

export type ApplyIntegrationImportCommand =
  typeof ApplyIntegrationImportCommand.Type;

export const ApplyImportCommand = WorkspaceCommand(
  "import/ApplyImport",
  {
    importId: GeneratedImportId,
    credentials: ImportSourceCredentials,
    ...ImportSelection.fields,
  },
  {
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
  }
);

export type ApplyImportCommand = typeof ApplyImportCommand.Type;
