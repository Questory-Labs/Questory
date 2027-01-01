const TIMEOUT_MS = 10_000;

const ART_SIZE = { width: 1200, height: 600 };
const SVG_DENSITY = 144;

const toPng = (sharp, image) =>
  image.type === "png"
    ? Buffer.from(image.base64, "base64")
    : sharp(Buffer.from(image.svg), { density: SVG_DENSITY })
        .resize(ART_SIZE.width, ART_SIZE.height)
        .png({ palette: true })
        .toBuffer();

export function createMailSender({ nodemailer, sharp }, env) {
  const url = (env.SMTP_URL || "").trim();
  if (!url) return { send: null, problem: "Set SMTP_URL in .env and restart to send tests" };
  if (!URL.canParse(url)) {
    return {
      send: null,
      problem: "SMTP_URL is not a valid URL. Percent-encode special characters in the password, such as / as %2F",
    };
  }
  const from = (env.SMTP_FROM || "").trim() || "Questory <no-reply@localhost>";
  const transporter = nodemailer.createTransport({
    url,
    connectionTimeout: TIMEOUT_MS,
    greetingTimeout: TIMEOUT_MS,
    socketTimeout: TIMEOUT_MS,
  });
  const send = async (to, { subject, text, html, images }) => {
    const attachments = await Promise.all(
      images.map(async (image) => ({
        filename: `${image.cid.split("@")[0]}.png`,
        cid: image.cid,
        content: await toPng(sharp, image),
        contentType: "image/png",
        contentDisposition: "inline",
      })),
    );
    await transporter.sendMail({ from, to, subject, text, html, attachments });
  };
  return { send, problem: null };
}
