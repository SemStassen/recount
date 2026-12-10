import type { OAuthConsent } from "@better-auth/oauth-provider";
import { Icons } from "@recount/ui/icons";

import { defineAction } from "#action/action.ts";
import { revokeOauthConsentRequest } from "#atoms/oauth-consent.ts";
import { withExitToast } from "#runtime/with-exit-toast.ts";

export const revokeOauthConsentAction = defineAction<
  OAuthConsent<ReadonlyArray<string>>
>({
  id: "oauth-consent.revoke",
  label: { short: "Revoke", full: "Revoke application access" },
  icon: Icons.Logout,
  isAvailable: () => true,
  confirmation: () => ({
    title: "Revoke application access?",
    description:
      "This application will lose the access you approved. You can connect it again by approving a new connection.",
    confirmLabel: "Revoke access",
  }),
  run: (consent) =>
    withExitToast(revokeOauthConsentRequest(consent.id), {
      success: "Application access revoked",
      failure: "Couldn't revoke application access",
    }),
});
