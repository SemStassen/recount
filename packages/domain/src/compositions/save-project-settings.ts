import { TaggedCommand } from "@recount/kernel";
import { Schema } from "effect";

import { SetHourlyRateCommand } from "#billing";
import { UpdateProjectCommand } from "#project";

/** Saves the Project page: the Project fields and, when it changed, the Project's Hourly Rate. */
export const SaveProjectSettingsCommand = TaggedCommand(
  "compositions/SaveProjectSettings",
  {
    project: UpdateProjectCommand,
    hourlyRate: Schema.optional(SetHourlyRateCommand),
  }
);

export type SaveProjectSettingsCommand = typeof SaveProjectSettingsCommand.Type;

export const planSaveProjectSettings = (command: SaveProjectSettingsCommand) =>
  command.hourlyRate === undefined
    ? [command.project]
    : [command.project, command.hourlyRate];
