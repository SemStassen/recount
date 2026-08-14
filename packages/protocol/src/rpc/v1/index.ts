import { ProjectsRpcs } from "./projects.ts";
import { TimeTrackingRpcs } from "./time-tracking.ts";

export { ProjectsRpcs } from "./projects.ts";
export { TimeTrackingRpcs } from "./time-tracking.ts";

export class AppRpcs extends ProjectsRpcs.merge(TimeTrackingRpcs) {}
