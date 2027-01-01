import { readFileSync } from "node:fs";
import { createServer } from "node:http";

const page = new URL("./mail-preview.html", import.meta.url);

const LOCAL_HOSTS = new Set(["localhost", "127.0.0.1"]);
const MAX_BODY_BYTES = 4096;
const ADDRESS = /^[^\s@,;<>"()]+@[^\s@,;<>"()]+$/;

function isOwnPage(req) {
  const host = req.headers.host ?? "";
  return LOCAL_HOSTS.has(host.split(":")[0]) && req.headers.origin === `http://${host}`;
}

async function readJson(req) {
  const chunks = [];
  let size = 0;
  for await (const chunk of req) {
    size += chunk.length;
    if (size > MAX_BODY_BYTES) return null;
    chunks.push(chunk);
  }
  try {
    return JSON.parse(Buffer.concat(chunks).toString("utf8"));
  } catch {
    return null;
  }
}

const dataUri = (image) =>
  image.type === "png"
    ? `data:image/png;base64,${image.base64}`
    : `data:image/svg+xml;base64,${Buffer.from(image.svg).toString("base64")}`;

const withInlineImages = ({ images, ...mail }) => ({
  ...mail,
  html: images.reduce((html, image) => html.replaceAll(`cid:${image.cid}`, dataUri(image)), mail.html),
});

export function createMailPreview(loadMail, sender) {
  const clients = new Set();

  const json = (res, status, body) => {
    res.writeHead(status, { "Content-Type": "application/json", "Cache-Control": "no-store" });
    res.end(JSON.stringify(body));
  };

  const renderSample = (id, sample) => {
    const { MAIL_TEMPLATES, renderMail } = loadMail();
    if (!Object.hasOwn(MAIL_TEMPLATES, id) || !Object.hasOwn(MAIL_TEMPLATES[id].samples, sample)) {
      return null;
    }
    return renderMail(id, MAIL_TEMPLATES[id].samples[sample]);
  };

  const send = async (req, res) => {
    if (!isOwnPage(req)) {
      json(res, 403, { error: "Send from the preview page" });
      return;
    }
    if (!sender.send) {
      json(res, 503, { error: sender.problem });
      return;
    }
    const body = await readJson(req);
    const to = typeof body?.to === "string" ? body.to.trim() : "";
    if (to.length > 254 || !ADDRESS.test(to)) {
      json(res, 400, { error: "Enter one email address" });
      return;
    }
    const mail = renderSample(String(body.id), String(body.sample));
    if (!mail) {
      json(res, 404, { error: "Unknown template or sample" });
      return;
    }
    await sender.send(to, mail);
    json(res, 200, { ok: true });
  };

  const server = createServer(async (req, res) => {
    const url = new URL(req.url, "http://localhost");
    try {
      if (url.pathname === "/") {
        const body = readFileSync(page);
        res.writeHead(200, { "Content-Type": "text/html; charset=utf-8", "Cache-Control": "no-store" });
        res.end(body);
        return;
      }
      if (url.pathname === "/events") {
        res.writeHead(200, { "Content-Type": "text/event-stream", "Cache-Control": "no-store" });
        res.write("retry: 1000\n\n");
        clients.add(res);
        req.on("close", () => clients.delete(res));
        return;
      }
      if (url.pathname === "/api/mails") {
        const { MAIL_TEMPLATES } = loadMail();
        json(
          res,
          200,
          Object.entries(MAIL_TEMPLATES).map(([id, template]) => ({
            id,
            name: template.name,
            samples: Object.keys(template.samples),
          })),
        );
        return;
      }
      if (url.pathname === "/api/render") {
        const mail = renderSample(url.searchParams.get("id") ?? "", url.searchParams.get("sample") ?? "");
        json(res, mail ? 200 : 404, mail ? withInlineImages(mail) : { error: "Unknown template or sample" });
        return;
      }
      if (url.pathname === "/api/config") {
        json(res, 200, { sendProblem: sender.problem });
        return;
      }
      if (url.pathname === "/api/send" && req.method === "POST") {
        await send(req, res);
        return;
      }
      json(res, 404, { error: "Not found" });
    } catch (err) {
      json(res, 500, { error: err instanceof Error ? err.message : String(err) });
    }
  });

  return {
    server,
    reload() {
      for (const client of clients) client.write("data: reload\n\n");
    },
    close() {
      for (const client of clients) client.end();
      server.close();
    },
  };
}
