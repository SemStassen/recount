import * as Cloudflare from "alchemy/Cloudflare";

/** The stack-owned Hyperdrive resource bound by the backend Worker. */
export const Hyperdrive = Cloudflare.Hyperdrive.Connection.ref("hyperdrive");
