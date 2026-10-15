import { Text } from "react-email";

import { EmailLayout } from "./email-layout.tsx";
import { emailTokens } from "./email-tokens.ts";

interface OtpEmailProps {
  readonly title: string;
  readonly instruction: string;
  readonly otp: string;
}

export function OtpEmail({ title, instruction, otp }: OtpEmailProps) {
  return (
    <EmailLayout title={title}>
      <Text>{instruction}</Text>
      <Text
        style={{
          backgroundColor: emailTokens.color.muted,
          borderRadius: emailTokens.radius.md,
          fontFamily: emailTokens.fontFamily.monospace,
          fontSize: emailTokens.fontSize.xl,
          letterSpacing: emailTokens.spacing[1],
          padding: emailTokens.spacing[4],
          textAlign: "center",
        }}
      >
        {otp}
      </Text>
      <Text>If you didn't request this code, you can ignore this email.</Text>
    </EmailLayout>
  );
}
