import type { ClientId, WorkspaceMemberId } from "@recount/kernel";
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
      {Option.match(workspaceMembers, {
        onNone: () => (
          <OwnTimeSelect
            isOwn={filter.workspaceMemberIds.includes(self.id)}
            onIsOwnChange={(isOwn) => {
              setFilter({
                ...filter,
                workspaceMemberIds: isOwn ? [self.id] : [],
              });
            }}
          />
        ),
        onSome: (members) => {
          const others = members.filter((member) => member.id !== self.id);

          return (
            <MultiSelectFilter
              label="Member"
              everything="Everyone"
              countNoun="members"
              groups={[
                {
                  label: null,
                  options: [
                    { value: self.id, label: "Me" },
                    ...Array.sort(
                      others
                        .filter((member) => member.status === "active")
                        .map(toMemberOption),
                      byLabel
                    ),
                  ],
                },
                {
                  label: "Inactive",
                  options: Array.sort(
                    others
                      .filter((member) => member.status === "inactive")
                      .map(toMemberOption),
                    byLabel
                  ),
                },
              ]}
              value={filter.workspaceMemberIds}
              onValueChange={(workspaceMemberIds) => {
                setFilter({ ...filter, workspaceMemberIds });
              }}
            />
          );
        },
      })}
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
          setFilter({
            ...filter,
            clientIds,
            projectIds: filter.projectIds.filter((projectId) =>
              projects.some(
                (project) =>
                  project.id === projectId &&
                  isOfPickedClient(project, clientIds)
              )
            ),
          });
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
              projects
                .filter((project) =>
                  isOfPickedClient(project, filter.clientIds)
                )
                .map((project) => ({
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

// With Clients picked, only their Projects can match.
function isOfPickedClient(
  project: { readonly clientId: ClientId | null },
  clientIds: ReadonlyArray<ClientId>
) {
  return (
    clientIds.length === 0 ||
    (project.clientId !== null && clientIds.includes(project.clientId))
  );
}

function toMemberOption(member: {
  readonly id: WorkspaceMemberId;
  readonly username: string;
}): FilterOption<WorkspaceMemberId> {
  return { value: member.id, label: member.username };
}

const ownTimeItems = [
  { value: "everyone", label: "Everyone" },
  { value: "own", label: "Me" },
] as const;

interface OwnTimeSelectProps {
  readonly isOwn: boolean;
  readonly onIsOwnChange: (isOwn: boolean) => void;
}

function OwnTimeSelect({ isOwn, onIsOwnChange }: OwnTimeSelectProps) {
  return (
    <Select
      items={ownTimeItems}
      value={isOwn ? "own" : "everyone"}
      onValueChange={(next) => {
        if (next !== null) {
          onIsOwnChange(next === "own");
        }
      }}
    >
      <SelectTrigger aria-label="Member">
        <SelectValue />
      </SelectTrigger>
      <SelectContent>
        {ownTimeItems.map((item) => (
          <SelectItem key={item.value} value={item.value}>
            <SelectItemText>{item.label}</SelectItemText>
            <SelectItemIndicator />
          </SelectItem>
        ))}
      </SelectContent>
    </Select>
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
