import { Spinner } from "@recount/ui/spinner";
import { Switch } from "@recount/ui/switch";
import { $color, $fontSize } from "@recount/ui/tokens.stylex";
import * as stylex from "@stylexjs/stylex";
import { DateTime } from "effect";

import { listProjectsQuery } from "#atoms/project.ts";
import { useWorkspaceQuerySuspense } from "#atoms/use-workspace-query.ts";
import { AgentRepoMappingSelect } from "#components/agent-repo-mapping-select.tsx";
import {
  SettingsGroup,
  SettingsGroupRow,
} from "#features/settings/settings-group.tsx";
import {
  SettingsSection,
  SettingsSubsection,
} from "#features/settings/settings-section.tsx";
import {
  useAgentActivitySettings,
  useAgentRepositories,
} from "#hooks/use-agent-activity.ts";
import { AgentRepoMappingTarget } from "#host/agent-activity.ts";
import type { AgentActivity } from "#host/agent-activity.ts";

const styles = stylex.create({
  error: {
    color: $color.destructive,
    fontSize: $fontSize.sm,
  },
  empty: {
    margin: 0,
    color: $color.mutedForeground,
    fontSize: $fontSize.sm,
  },
});

interface LocalRepositoriesSubsectionProps {
  readonly operations: AgentActivity;
}

function LocalRepositoriesSubsection({
  operations,
}: LocalRepositoriesSubsectionProps) {
  const projects = useWorkspaceQuerySuspense(listProjectsQuery);

  const {
    repositories,
    mappings,
    isLoading,
    isWaiting,
    hasError,
    isPending: isSaving,
    setMapping,
  } = useAgentRepositories(operations);

  if (hasError) {
    return (
      <SettingsSubsection title="Local repositories">
        <p role="alert" {...stylex.props(styles.error)}>
          Local repositories could not be read. Try again or restart Recount.
        </p>
      </SettingsSubsection>
    );
  }

  if (isLoading || (isWaiting && repositories.length === 0)) {
    return (
      <SettingsSubsection title="Local repositories">
        <output aria-label="Loading local repositories">
          <Spinner size="sm" />
        </output>
      </SettingsSubsection>
    );
  }

  if (repositories.length === 0) {
    return (
      <SettingsSubsection title="Local repositories">
        <p {...stylex.props(styles.empty)}>
          No Claude Code or Codex repositories found from the last 30 days.
        </p>
      </SettingsSubsection>
    );
  }

  const projectIds = new Set(projects.map(({ id }) => id));

  const mappingByRepoKey = new Map(
    mappings.map(({ repoKey, target }) => [repoKey, target])
  );

  return (
    <SettingsSubsection title="Local repositories">
      <SettingsGroup>
        {repositories.map((repository) => {
          const rawMapping = mappingByRepoKey.get(repository.repoKey) ?? null;

          const validMapping =
            rawMapping !== null &&
            AgentRepoMappingTarget.isAnyOf(["Project"])(rawMapping) &&
            !projectIds.has(rawMapping.projectId)
              ? null
              : rawMapping;

          return (
            <SettingsGroupRow
              key={repository.repoKey}
              label={repository.name}
              description={`Last seen ${DateTime.formatLocal(
                repository.lastSeenAt,
                {
                  month: "short",
                  day: "numeric",
                  year: "numeric",
                }
              )}`}
            >
              <AgentRepoMappingSelect
                repoName={repository.name}
                value={validMapping}
                disabled={isSaving}
                onChange={(target) => {
                  setMapping(repository.repoKey, target);
                }}
              />
            </SettingsGroupRow>
          );
        })}
      </SettingsGroup>
    </SettingsSubsection>
  );
}

interface AgentActivitySettingsSectionProps {
  readonly operations: AgentActivity;
}

export function AgentActivitySettingsSection({
  operations,
}: AgentActivitySettingsSectionProps) {
  const { settings, isLoading, hasError, isPending, setEnabled } =
    useAgentActivitySettings(operations);

  if (isLoading) {
    return (
      <SettingsSection title="Coding agents">
        <output aria-label="Loading coding agent settings">
          <Spinner size="sm" />
        </output>
      </SettingsSection>
    );
  }

  if (hasError || settings === null) {
    return (
      <SettingsSection title="Coding agents">
        <p role="alert" {...stylex.props(styles.error)}>
          Coding agent settings could not be read. Restart Recount and try
          again.
        </p>
      </SettingsSection>
    );
  }

  return (
    <SettingsSection title="Coding agents">
      <SettingsSubsection title="Sessions">
        <SettingsGroup>
          <SettingsGroupRow
            label="Read coding agent sessions"
            description="Recount reads Claude Code and Codex session logs on this device. It uses times, repositories, models and token counts. It does not keep or send your prompts or code."
          >
            <Switch
              aria-label="Read coding agent sessions"
              checked={settings.enabled}
              disabled={isPending}
              onCheckedChange={setEnabled}
            />
          </SettingsGroupRow>
        </SettingsGroup>
      </SettingsSubsection>

      {settings.enabled && (
        <LocalRepositoriesSubsection operations={operations} />
      )}
    </SettingsSection>
  );
}
