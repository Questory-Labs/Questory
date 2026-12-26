import { readFileSync } from "node:fs";
import { createServer } from "node:http";

const page = new URL("./mail-preview.html", import.meta.url);

export function createMailPreview(loadMail) {
  const clients = new Set();

  const json = (res, status, body) => {
    res.writeHead(status, { "Content-Type": "application/json", "Cache-Control": "no-store" });
    res.end(JSON.stringify(body));
  };

  const server = createServer((req, res) => {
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
        const { MAIL_TEMPLATES, renderMail } = loadMail();
        const id = url.searchParams.get("id") ?? "";
        const sample = url.searchParams.get("sample") ?? "";
        if (!Object.hasOwn(MAIL_TEMPLATES, id) || !Object.hasOwn(MAIL_TEMPLATES[id].samples, sample)) {
          json(res, 404, { error: "Unknown template or sample" });
          return;
        }
        json(res, 200, renderMail(id, MAIL_TEMPLATES[id].samples[sample]));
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
