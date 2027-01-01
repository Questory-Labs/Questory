import type { MailImage } from "@questorylabs/shared/mail";
import sharp from "sharp";

const ART_SIZE = { width: 1200, height: 600 } as const;
const SVG_DENSITY = 144;

const toPng = (image: MailImage): Promise<Buffer> | Buffer =>
  image.type === "png"
    ? Buffer.from(image.base64, "base64")
    : sharp(Buffer.from(image.svg), { density: SVG_DENSITY })
        .resize(ART_SIZE.width, ART_SIZE.height)
        .png({ palette: true })
        .toBuffer();

export async function mailAttachments(images: MailImage[]) {
  return Promise.all(
    images.map(async (image) => ({
      filename: `${image.cid.split("@")[0]}.png`,
      cid: image.cid,
      content: await toPng(image),
      contentType: "image/png",
      contentDisposition: "inline" as const,
    })),
  );
}
