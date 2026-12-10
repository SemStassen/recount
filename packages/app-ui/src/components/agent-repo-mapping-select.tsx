import { ProjectId } from "@recount/kernel";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectItemIndicator,
  SelectItemText,
  SelectTrigger,
  SelectValue,
} from "@recount/ui/select";

import { listProjectsQuery } from "#atoms/project.ts";
import { useWorkspaceQuerySuspense } from "#atoms/use-workspace-query.ts";
import { AgentRepoMappingTarget } from "#host/agent-activity.ts";

const unmappedValue = "__unmapped__";
const ignoredValue = "__ignored__";
const projectPrefix = "project:";

function toSelectValue(target: AgentRepoMappingTarget | null): string {
  if (target === null) {
    return unmappedValue;
  }

  return AgentRepoMappingTarget.match(target, {
    Project: ({ projectId }) => `${projectPrefix}${projectId}`,
    Ignored: () => ignoredValue,
  });
}

function fromSelectValue(value: string): AgentRepoMappingTarget | null {
  if (value === unmappedValue) {
    return null;
  }

  if (value === ignoredValue) {
    return AgentRepoMappingTarget.cases.Ignored.make({});
  }

  if (value.startsWith(projectPrefix)) {
    return AgentRepoMappingTarget.cases.Project.make({
      projectId: ProjectId.make(value.slice(projectPrefix.length)),
    });
  }

  return null;
}

interface AgentRepoMappingSelectProps {
  readonly repoName: string;
  readonly value: AgentRepoMappingTarget | null;
  readonly disabled?: boolean;
  readonly onChange: (target: AgentRepoMappingTarget | null) => void;
}

export function AgentRepoMappingSelect({
  repoName,
  value,
  disabled = false,
  onChange,
}: AgentRepoMappingSelectProps) {
  const projects = useWorkspaceQuerySuspense(listProjectsQuery);

  const selectedProjectId =
    value !== null && AgentRepoMappingTarget.isAnyOf(["Project"])(value)
      ? value.projectId
      : null;

  const projectItems = projects
    .filter(
      (project) =>
        project.archivedAt === null || project.id === selectedProjectId
    )
    .map((project) => ({
      value: `${projectPrefix}${project.id}`,
      label: project.name,
    }));

  const items = [
    { value: unmappedValue, label: "Choose a project" },
    ...projectItems,
    { value: ignoredValue, label: "Not work (ignore)" },
  ];

  return (
    <Select
      items={items}
      value={toSelectValue(value)}
      disabled={disabled}
      onValueChange={(next) => {
        if (next !== null) {
          onChange(fromSelectValue(next));
        }
      }}
    >
      <SelectTrigger aria-label={`Project for ${repoName}`}>
        <SelectValue />
      </SelectTrigger>
      <SelectContent align="end">
        {items.map((item) => (
          <SelectItem key={item.value} value={item.value}>
            <SelectItemText>{item.label}</SelectItemText>
            <SelectItemIndicator />
          </SelectItem>
        ))}
      </SelectContent>
    </Select>
  );
}
