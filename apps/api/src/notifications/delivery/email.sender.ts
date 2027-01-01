import nodemailer, { type Transporter } from "nodemailer";
import type { EmailChannelConfig } from "@questorylabs/shared";
import { renderMail, renderNotificationMail } from "@questorylabs/shared/mail";
import { mailAttachments } from "./mail-images";
import {
  NOTIFICATION_DELIVERY_TIMEOUT_MS,
  absoluteHref,
  publicWebUrl,
  type DeliveryMessage,
} from "./notification-delivery.constants";

let transporter: Transporter | null = null;
let transporterUrl = "";

function getTransporter(): Transporter {
  const url = (process.env.SMTP_URL || "").trim();
  if (!url) throw new Error("SMTP_URL is not configured");
  if (!transporter || transporterUrl !== url) {
    transporter = nodemailer.createTransport({
      url,
      connectionTimeout: NOTIFICATION_DELIVERY_TIMEOUT_MS,
      greetingTimeout: NOTIFICATION_DELIVERY_TIMEOUT_MS,
      socketTimeout: NOTIFICATION_DELIVERY_TIMEOUT_MS,
    });
    transporterUrl = url;
  }
  return transporter;
}

function renderMessage(message: DeliveryMessage) {
  const url = absoluteHref(message.href);
  if (message.type === "verify" && url) return renderMail("verify-email", { url });
  const settingsUrl = `${publicWebUrl()}/settings/profile`;
  if (message.mail) return renderNotificationMail(message.mail, { url, settingsUrl });
  return renderMail("notification", {
    type: message.type,
    title: message.title,
    body: message.body,
    url,
    settingsUrl,
  });
}

export async function emailMessage(config: EmailChannelConfig, message: DeliveryMessage) {
  const { subject, text, html, images } = renderMessage(message);
  return {
    from: (process.env.SMTP_FROM || "").trim() || "Questory <no-reply@localhost>",
    to: config.address,
    subject,
    text,
    html,
    attachments: await mailAttachments(images),
  };
}

export async function sendEmail(
  config: EmailChannelConfig,
  message: DeliveryMessage,
): Promise<void> {
  await getTransporter().sendMail(await emailMessage(config, message));
}
