import { TaggedCommand } from "@recount/kernel";
import { Schema } from "effect";

import { SetHourlyRateCommand } from "#billing";
import { UpdateProjectCommand } from "#project";

/** The owner Commands that SaveProjectSettings expands into. */
export const SaveProjectSettingsPart = Schema.Union([
  UpdateProjectCommand,
  SetHourlyRateCommand,
]).pipe(Schema.toTaggedUnion("_tag"));

export type SaveProjectSettingsPart = typeof SaveProjectSettingsPart.Type;

/** Saves the Project page: the Project fields and, when it changed, the Project's Hourly Rate. */
export const SaveProjectSettingsCommand = TaggedCommand(
  "compositions/SaveProjectSettings",
  {
    project: UpdateProjectCommand,
    hourlyRate: Schema.optional(SetHourlyRateCommand),
  },
  {
    rejects: [...UpdateProjectCommand.rejects, ...SetHourlyRateCommand.rejects],
  }
);

export type SaveProjectSettingsCommand = typeof SaveProjectSettingsCommand.Type;

export const planSaveProjectSettings = ({
  input,
}: SaveProjectSettingsCommand): ReadonlyArray<SaveProjectSettingsPart> =>
  input.hourlyRate === undefined
    ? [input.project]
    : [input.project, input.hourlyRate];
