import {
  ClientId,
  generateUuid,
  ProjectId,
  WorkspaceMemberId,
} from "@recount/kernel";
import { describe, expect, it } from "vite-plus/test";

import { matchesReportFilter, noReportFilter } from "./report-filter.ts";

const self = WorkspaceMemberId.make(generateUuid());
const acme = ClientId.make(generateUuid());
const website = ProjectId.make(generateUuid());
const internal = ProjectId.make(generateUuid());

const projects = [
  { id: website, clientId: acme },
  { id: internal, clientId: null },
];

// A Member sees colleagues' time without names, so their own time is told apart by `isOwn`.
const ownTime = { workspaceMemberId: null, isOwn: true, projectId: website };

const colleagueTime = {
  workspaceMemberId: null,
  isOwn: false,
  projectId: website,
};

const noProjectTime = { workspaceMemberId: null, isOwn: true, projectId: null };

describe("report filter", () => {
  it("picks a Member's own time when colleagues are not named", () => {
    const isShown = matchesReportFilter(
      { ...noReportFilter, workspaceMemberIds: [self] },
      { selfWorkspaceMemberId: self, projects }
    );

    expect([ownTime, colleagueTime].map(isShown)).toStrictEqual([true, false]);
  });

  it("finds a Client through the Project, and leaves out time without one", () => {
    const isShown = matchesReportFilter(
      { ...noReportFilter, clientIds: [acme] },
      { selfWorkspaceMemberId: self, projects }
    );

    expect(
      [ownTime, { ...ownTime, projectId: internal }, noProjectTime].map(isShown)
    ).toStrictEqual([true, false, false]);
  });
});
