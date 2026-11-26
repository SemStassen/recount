import * as action from "@recount/domain/action";
import * as activity from "@recount/domain/activity";
import * as billing from "@recount/domain/billing";
import * as budget from "@recount/domain/budget";
import * as client from "@recount/domain/client";
import * as command from "@recount/domain/command";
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
import * as user from "@recount/domain/user";
import * as workspace from "@recount/domain/workspace";
import * as workspaceInvitation from "@recount/domain/workspace-invitation";
import * as workspaceMember from "@recount/domain/workspace-member";

export const domainEntryPoints = {
  "@recount/domain/action": action,
  "@recount/domain/activity": activity,
  "@recount/domain/billing": billing,
  "@recount/domain/budget": budget,
  "@recount/domain/client": client,
  "@recount/domain/command": command,
  "@recount/domain/connector": connector,
  "@recount/domain/file": file,
  "@recount/domain/identity": identity,
  "@recount/domain/import": importDomain,
  "@recount/domain/integration": integration,
  "@recount/domain/project": project,
  "@recount/domain/spend": spend,
  "@recount/domain/support": support,
  "@recount/domain/sync": syncDomain,
  "@recount/domain/time-entry": timeEntry,
  "@recount/domain/user": user,
  "@recount/domain/workspace": workspace,
  "@recount/domain/workspace-invitation": workspaceInvitation,
  "@recount/domain/workspace-member": workspaceMember,
};
