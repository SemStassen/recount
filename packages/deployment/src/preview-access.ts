import type * as Cloudflare from "alchemy/Cloudflare";

/** People who may open preview web apps; previews seed each as a Workspace owner. */
export const previewViewers = [
  { email: "semstassen@gmail.com", fullName: "Sem Stassen" },
];

// Cloudflare Access protects preview web apps. Viewers sign in with a
// one-time PIN sent to their email. The API stays open, because the app calls
// it cross-site and it requires a Recount session.
export const previewAccess = {
  policies: [
    {
      decision: "allow",
      include: previewViewers.map(({ email }) => ({ email })),
    },
  ],
} satisfies Cloudflare.WorkerAccessConfig;
