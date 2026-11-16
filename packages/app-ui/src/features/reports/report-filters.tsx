import type { WorkspaceMemberId } from "@recount/kernel";
import { Button } from "@recount/ui/button";
import {
  Select,
  SelectContent,
  SelectGroup,
  SelectGroupLabel,
  SelectItem,
  SelectItemIndicator,
  SelectItemText,
  SelectTrigger,
  SelectValue,
} from "@recount/ui/select";
import { $spacing } from "@recount/ui/tokens.stylex";
import * as stylex from "@stylexjs/stylex";
import { Array, Option, Order } from "effect";

import { listClientsQuery } from "#atoms/clients.ts";
import { listProjectsQuery } from "#atoms/projects.ts";
import { getSelfWorkspaceMemberQuery } from "#atoms/workspace-members.ts";
import type { WorkspaceMemberView } from "#atoms/workspace-members.ts";
import {
  useWorkspaceAtomSuspense,
  useWorkspaceAtom,
} from "#hooks/workspace-atoms.ts";

import { isReportFiltered, noReportFilter } from "./report-filter.ts";
import {
  getReportWorkspaceMembersQuery,
  reportFilterAtom,
} from "./report-state.ts";

const styles = stylex.create({
  root: {
    gap: $spacing[2],
    alignItems: "center",
    display: "flex",
    flexWrap: "wrap",
  },
});

interface FilterOption<Value> {
  readonly value: Value;
  readonly label: string;
}

const byLabel = Order.mapInput(
  Order.String,
  (option: FilterOption<unknown>) => option.label
);

export function ReportFilters() {
  const [filter, setFilter] = useWorkspaceAtom(reportFilterAtom);
  const self = useWorkspaceAtomSuspense(getSelfWorkspaceMemberQuery);

  const workspaceMembers = useWorkspaceAtomSuspense(
    getReportWorkspaceMembersQuery
  );

  const clients = useWorkspaceAtomSuspense(listClientsQuery);
  const projects = useWorkspaceAtomSuspense(listProjectsQuery);

  return (
    <div {...stylex.props(styles.root)}>
      <MultiSelectFilter
        label="Member"
        everything="Everyone"
        countNoun="members"
        groups={[
          {
            label: null,
            options: [
              { value: self.id, label: "Me" },
              ...memberOptions(workspaceMembers, self.id, "active"),
            ],
          },
          {
            label: "Inactive",
            options: memberOptions(workspaceMembers, self.id, "inactive"),
          },
        ]}
        value={filter.workspaceMemberIds}
        onValueChange={(workspaceMemberIds) => {
          setFilter({ ...filter, workspaceMemberIds });
        }}
      />
      <MultiSelectFilter
        label="Client"
        everything="All clients"
        countNoun="clients"
        groups={[
          {
            label: null,
            options: Array.sort(
              clients.map((client) => ({
                value: client.id,
                label: client.name,
              })),
              byLabel
            ),
          },
        ]}
        value={filter.clientIds}
        onValueChange={(clientIds) => {
          setFilter({ ...filter, clientIds });
        }}
      />
      <MultiSelectFilter
        label="Project"
        everything="All projects"
        countNoun="projects"
        groups={[
          {
            label: null,
            options: Array.sort(
              projects.map((project) => ({
                value: project.id,
                label: project.name,
              })),
              byLabel
            ),
          },
        ]}
        value={filter.projectIds}
        onValueChange={(projectIds) => {
          setFilter({ ...filter, projectIds });
        }}
      />
      {isReportFiltered(filter) && (
        <Button
          size="sm"
          variant="ghost"
          onClick={() => {
            setFilter(noReportFilter);
          }}
        >
          Clear filters
        </Button>
      )}
    </div>
  );
}

// A Member without the permission sees no colleagues, so only "Me" is offered.
function memberOptions(
  workspaceMembers: Option.Option<ReadonlyArray<WorkspaceMemberView>>,
  selfId: WorkspaceMemberId,
  status: WorkspaceMemberView["status"]
): ReadonlyArray<FilterOption<WorkspaceMemberId>> {
  return Array.sort(
    Option.getOrElse(workspaceMembers, () => [])
      .filter((member) => member.id !== selfId && member.status === status)
      .map((member) => ({ value: member.id, label: member.username })),
    byLabel
  );
}

interface MultiSelectFilterProps<Value extends string> {
  readonly label: string;
  /** Shown when nothing is picked, which matches everything. */
  readonly everything: string;
  readonly countNoun: string;
  readonly groups: ReadonlyArray<{
    readonly label: string | null;
    readonly options: ReadonlyArray<FilterOption<Value>>;
  }>;
  readonly value: ReadonlyArray<Value>;
  readonly onValueChange: (value: ReadonlyArray<Value>) => void;
}

function MultiSelectFilter<Value extends string>({
  label,
  everything,
  countNoun,
  groups,
  value,
  onValueChange,
}: MultiSelectFilterProps<Value>) {
  const options = groups.flatMap((group) => group.options);

  return (
    <Select
      multiple
      items={options}
      value={[...value]}
      onValueChange={(next) => {
        onValueChange(next);
      }}
    >
      <SelectTrigger aria-label={label}>
        <SelectValue>
          {(picked: ReadonlyArray<Value>) => {
            const [first] = picked;

            if (first === undefined) {
              return everything;
            }

            if (picked.length > 1) {
              return `${picked.length} ${countNoun}`;
            }

            return options.find((option) => option.value === first)?.label;
          }}
        </SelectValue>
      </SelectTrigger>
      <SelectContent>
        {groups
          .filter((group) => group.options.length > 0)
          .map((group) => (
            <SelectGroup key={group.label ?? label}>
              {group.label != null && (
                <SelectGroupLabel>{group.label}</SelectGroupLabel>
              )}
              {group.options.map((option) => (
                <SelectItem key={option.value} value={option.value}>
                  <SelectItemText>{option.label}</SelectItemText>
                  <SelectItemIndicator />
                </SelectItem>
              ))}
            </SelectGroup>
          ))}
      </SelectContent>
    </Select>
  );
}
