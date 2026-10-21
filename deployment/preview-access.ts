import type * as Cloudflare from "alchemy/Cloudflare";

const previewViewers = ["semstassen@gmail.com"];

// Cloudflare Access gates preview web apps; viewers sign in with a one-time
// PIN sent to their email. The API stays open: the app calls it cross-site,
// and it requires a Recount session anyway.
export const previewAccess = {
  policies: [
    {
      decision: "allow",
      include: previewViewers.map((email) => ({ email })),
    },
  ],
} satisfies Cloudflare.WorkerAccessConfig;
