import { describe, expect, it } from "@effect/vitest";
import * as activity from "@recount/domain/activity";
import * as billing from "@recount/domain/billing";
import * as budget from "@recount/domain/budget";
import * as client from "@recount/domain/client";
import * as connector from "@recount/domain/connector";
import * as file from "@recount/domain/file";
import * as identity from "@recount/domain/identity";
import * as importDomain from "@recount/domain/import";
import * as integration from "@recount/domain/integration";
import * as project from "@recount/domain/project";
import * as spend from "@recount/domain/spend";
import * as support from "@recount/domain/support";
import * as syncDomain from "@recount/domain/sync";
import * as timeEntry from "@recount/domain/time-entry";
import * as workspace from "@recount/domain/workspace";
import * as workspaceInvitation from "@recount/domain/workspace-invitation";
import * as workspaceMember from "@recount/domain/workspace-member";
import * as syncContract from "@recount/sync/contract";

const clientSafeExports: ReadonlyArray<
  readonly [string, ReadonlyArray<string>]
> = [
  ["@recount/domain/activity", Object.keys(activity)],
  ["@recount/domain/billing", Object.keys(billing)],
  ["@recount/domain/budget", Object.keys(budget)],
  ["@recount/domain/client", Object.keys(client)],
  ["@recount/domain/connector", Object.keys(connector)],
  ["@recount/domain/file", Object.keys(file)],
  ["@recount/domain/identity", Object.keys(identity)],
  ["@recount/domain/import", Object.keys(importDomain)],
  ["@recount/domain/integration", Object.keys(integration)],
  ["@recount/domain/project", Object.keys(project)],
  ["@recount/domain/spend", Object.keys(spend)],
  ["@recount/domain/support", Object.keys(support)],
  ["@recount/domain/sync", Object.keys(syncDomain)],
  ["@recount/domain/time-entry", Object.keys(timeEntry)],
  ["@recount/domain/workspace", Object.keys(workspace)],
  ["@recount/domain/workspace-invitation", Object.keys(workspaceInvitation)],
  ["@recount/domain/workspace-member", Object.keys(workspaceMember)],
  ["@recount/sync/contract", Object.keys(syncContract)],
];

describe("client bundle module isolation", () => {
  it.each(clientSafeExports)(
    "%s exports no Operations or Repository services",
    (_specifier, exportedNames) => {
      const leakedNames = exportedNames.filter((name) =>
        /(?:Operations|Repository|Handlers)$/u.test(name)
      );

      expect(leakedNames).toStrictEqual([]);
    }
  );
});
