import * as Cloudflare from "@alchemy.run/cloudflare";

/** People who may open preview web apps; previews seed each as a Workspace owner. */
export const previewViewers = [
  { email: "semstassen@gmail.com", fullName: "Sem Stassen" },
];

// Cloudflare Access protects preview web apps. Viewers sign in with a
// one-time PIN sent to their email. The API stays open, because the app calls
// it cross-site and it requires a Recount session. The web Worker enrolls in
// this application. The preview comment waits for it.
export const previewAccess = Cloudflare.Access.Application("PreviewAccess", {
  type: "self_hosted",
  policies: [
    {
      decision: "allow",
      include: previewViewers.map(({ email }) => ({ email })),
    },
  ],
});
