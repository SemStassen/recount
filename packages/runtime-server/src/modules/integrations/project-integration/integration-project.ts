import {
  IntegrationId,
  ProjectId,
  ProjectIntegrationId,
} from "@recount/kernel";
import * as S from "effect/Schema";

export type ProjectIntegration = typeof ProjectIntegration.Type;
export const ProjectIntegration = S.Struct({
  id: ProjectIntegrationId,
  integrationId: IntegrationId,
  projectId: ProjectId,
  externalProjectId: S.NonEmptyString,
});
