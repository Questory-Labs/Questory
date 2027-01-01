import { letterArt } from "../art";
import { button, fallbackLink, footer, paragraph, title } from "../components";
import type { MailTemplate } from "../types";
import { SAMPLE_SITE } from "./samples";

export type VerifyEmailMailProps = { url: string };

export const verifyEmailMail: MailTemplate<VerifyEmailMailProps> = {
  name: "Confirm email",
  samples: {
    Default: {
      url: `${SAMPLE_SITE}/notifications/verify/sample-token-not-valid-0000000000000000000`,
    },
  },
  render({ url }) {
    return {
      subject: "Confirm this email address",
      preheader: "The link works for 24 hours.",
      art: { svg: letterArt(url), alt: "" },
      body: [
        title("Confirm this email address"),
        paragraph("Questory will send your notifications here once you confirm."),
        ...button("Confirm email", url),
        fallbackLink(url),
      ],
      footer: footer("Didn't add this address to Questory? You can ignore this email."),
    };
  },
};
