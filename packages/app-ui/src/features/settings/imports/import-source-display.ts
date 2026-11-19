import type { ImportSource } from "@recount/domain/connector";

import earlyIcon from "./icons/early.svg";
import floatIcon from "./icons/float.svg";
import harvestIcon from "./icons/harvest.svg";
import togglIcon from "./icons/toggl.svg";

export const importSourceDisplay = {
  float: { label: "Float", icon: floatIcon },
  early: { label: "Early", icon: earlyIcon },
  toggl: { label: "Toggl", icon: togglIcon },
  harvest: { label: "Harvest", icon: harvestIcon },
} satisfies Record<ImportSource, { label: string; icon: string }>;
