import type { WorkspaceActorShape } from "@recount/kernel";

const SHAPE_NAMES = ["projects", "time_entries"] as const;

export type ShapeName = (typeof SHAPE_NAMES)[number];

interface ShapeDefinition {
  readonly table: string;
  readonly columns: ReadonlyArray<string>;
  readonly where: (actor: WorkspaceActorShape) => {
    readonly text: string;
    readonly params: ReadonlyArray<string>;
  };
}

const shapes: Record<ShapeName, ShapeDefinition> = {
  projects: {
    table: "projects",
    columns: ["id", "workspace_id", "name", "is_billable", "notes"],
    where: (actor) => ({
      text: '"workspace_id" = $1',
      params: [actor.workspaceId],
    }),
  },
  time_entries: {
    table: "time_entries",
    columns: [
      "id",
      "workspace_id",
      "workspace_member_id",
      "project_id",
      "started_at",
      "stopped_at",
    ],
    where: (actor) => ({
      text: '"workspace_id" = $1',
      params: [actor.workspaceId],
    }),
  },
};

export const isShapeName = (value: string | null): value is ShapeName =>
  value !== null && SHAPE_NAMES.some((shape) => shape === value);

export const getShape = (shape: ShapeName): ShapeDefinition => shapes[shape];
