import { button, fallbackLink, footnote, paragraph } from "../components";
import type { MailTemplate } from "../types";

export type VerifyEmailMailProps = { url: string };

export const verifyEmailMail: MailTemplate<VerifyEmailMailProps> = {
  name: "Confirm email",
  samples: {
    Default: {
      url: "https://questory.example/notifications/verify/sample-token-not-valid-0000000000000000000",
    },
  },
  render({ url }) {
    return {
      subject: "Questory: Confirm your email for notifications",
      preheader: "Confirm this address to start receiving notifications. The link expires in 24 hours.",
      heading: "Confirm your email for notifications",
      body: [
        paragraph(
          "Open this link and press Confirm to start receiving Questory notifications here. The link expires in 24 hours.",
        ),
        button("Confirm email", url),
        fallbackLink(url),
      ],
      footer: [footnote("If you did not add this address, ignore this email.")],
    };
  },
};
