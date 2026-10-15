import type { ReactNode } from "react";
import {
  Body,
  Container,
  Head,
  Heading,
  Html,
  Preview,
  Text,
} from "react-email";

import { emailTokens } from "./email-tokens.ts";

interface EmailLayoutProps {
  readonly title: string;
  readonly children: ReactNode;
}

export function EmailLayout({ title, children }: EmailLayoutProps) {
  return (
    <Html dir="ltr" lang="en">
      <Head />
      <Preview>{title}</Preview>
      <Body
        dir="ltr"
        lang="en"
        style={{
          backgroundColor: emailTokens.color.muted,
          color: emailTokens.color.foreground,
          fontFamily: emailTokens.fontFamily.sans,
          fontSize: emailTokens.fontSize.md,
        }}
      >
        <Container
          style={{
            backgroundColor: emailTokens.color.background,
            marginBottom: emailTokens.spacing[10],
            marginLeft: "auto",
            marginRight: "auto",
            marginTop: emailTokens.spacing[10],
            maxWidth: "560px",
            padding: emailTokens.spacing[8],
          }}
        >
          <Text
            style={{
              color: emailTokens.color.mutedForeground,
              fontWeight: emailTokens.fontWeight.bold,
            }}
          >
            Recount
          </Text>
          <Heading
            as="h1"
            style={{ fontSize: emailTokens.fontSize.xl, lineHeight: "1.5" }}
          >
            {title}
          </Heading>
          {children}
        </Container>
      </Body>
    </Html>
  );
}
