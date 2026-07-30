/* oxlint-disable oxc/no-barrel-file */

import { RpcGroup } from "effect/unstable/rpc";

import { CreateProject, UpdateProject } from "./projects";
import {
  CreateTimeEntry,
  DeleteTimeEntry,
  StartTimer,
  StopTimer,
  UpdateTimeEntry,
} from "./time-tracking";

export * from "./errors";
export * from "./projects";
export * from "./time-tracking";

export class RecountRpcs extends RpcGroup.make(
  CreateProject,
  UpdateProject,
  StartTimer,
  StopTimer,
  CreateTimeEntry,
  UpdateTimeEntry,
  DeleteTimeEntry
) {}
