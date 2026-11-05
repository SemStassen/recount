import { useAtomValue } from "@effect/atom-react";
import { Button } from "@recount/ui/button";
import { Logo } from "@recount/ui/logo";
import { Spinner } from "@recount/ui/spinner";
import { $spacing } from "@recount/ui/tokens.stylex";
import * as stylex from "@stylexjs/stylex";
import { getRouteApi, Link, useLocation } from "@tanstack/react-router";
import { Cause, Option, Predicate } from "effect";
import { AsyncResult } from "effect/reactivity";

import { isProfileComplete } from "#atoms/session.ts";
import { getWorkspaceInvitationQuery } from "#atoms/workspace-invitations.ts";
import { AppEmptyState } from "#components/app-empty-state.tsx";

import { AcceptInvitationButton } from "./accept-invitation-button.tsx";
import { InvitationDetails } from "./invitation-details.tsx";

const invitationRoute = getRouteApi("/invite/$invitationId/accept");

const styles = stylex.create({
  root: {
    paddingBlock: $spacing[12],
    paddingInline: $spacing[4],
    display: "flex",
    justifyContent: "center",
    height: "100%",
    overflowY: "auto",
    width: "100%",
  },
  content: {
    gap: $spacing[6],
    alignItems: "center",
    display: "flex",
    flexDirection: "column",
    textAlign: "center",
    marginTop: "max(0px, 50svh - 240px)",
    maxWidth: "32rem",
  },
});

export function AcceptInvitationPage() {
  const { invitationId } = invitationRoute.useParams();
  const { auth } = invitationRoute.useRouteContext();
  const navigate = invitationRoute.useNavigate();
  const returnTo = useLocation({ select: (location) => location.href });

  const invitationResult = useAtomValue(
    getWorkspaceInvitationQuery({ id: invitationId })
  );

  return (
    <main {...stylex.props(styles.root)}>
      <div {...stylex.props(styles.content)}>
        <Logo size={80} />
        {AsyncResult.match(invitationResult, {
          onInitial: () => <Spinner aria-label="Loading invitation" />,
          onFailure: ({ cause }) => (
            <AppEmptyState
              title={Cause.findErrorOption(cause).pipe(
                Option.filter(
                  Predicate.isTagged("rpc/v1/WorkspaceInvitationNotFoundError")
                ),
                Option.match({
                  onSome: () => "Invitation not found",
                  onNone: () => "Couldn't load invitation",
                })
              )}
            />
          ),
          onSuccess: ({ value: invitation, timestamp }) => (
            <InvitationDetails
              invitation={invitation}
              checkedAt={timestamp}
              user={auth?.user ?? null}
            >
              {auth ? (
                <AcceptInvitationButton
                  invitationId={invitation.id}
                  onAccepted={(workspaceSlug) => {
                    void navigate({
                      to: "/$workspaceSlug",
                      params: { workspaceSlug },
                    });
                  }}
                  onBeforeAccept={() => {
                    if (isProfileComplete(auth.user)) {
                      return true;
                    }

                    void navigate({
                      to: "/user",
                      search: { redirect: returnTo },
                    });

                    return false;
                  }}
                />
              ) : (
                <Button
                  size="xl"
                  nativeButton={false}
                  render={
                    <Link
                      to="/login"
                      search={{ redirect: returnTo, email: invitation.email }}
                    />
                  }
                >
                  Sign in
                </Button>
              )}
            </InvitationDetails>
          ),
        })}
      </div>
    </main>
  );
}
