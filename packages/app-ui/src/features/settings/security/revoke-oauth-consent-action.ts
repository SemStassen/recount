import type { OAuthConsent } from "@better-auth/oauth-provider";
import { Icons } from "@recount/ui/icons";

import { defineAction } from "#action/action.ts";
import { revokeOauthConsentRequest } from "#atoms/oauth-consent.ts";
import { withExitToast } from "#runtime/with-exit-toast.ts";

export const revokeOauthConsentAction = defineAction<
  OAuthConsent<ReadonlyArray<string>>
>({
  id: "oauth-consent.revoke",
  label: { short: "Revoke access", full: "Revoke MCP access" },
  icon: Icons.Logout,
  isAvailable: () => true,
  confirmation: () => ({
    title: "Revoke MCP access?",
    description:
      "This app will lose access to this workspace. You can connect it again by approving a new connection.",
    confirmLabel: "Revoke access",
  }),
  run: (consent) =>
    withExitToast(revokeOauthConsentRequest(consent.id), {
      success: "MCP access revoked",
      failure: "Couldn't revoke MCP access",
    }),
});
