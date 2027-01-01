import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { createMailPreview } from "./mail-preview.lib.mjs";
import { createMailSender } from "./mail-preview.send.mjs";

describe("mail preview server", () => {
  const images = [{ cid: "a@q", type: "svg", svg: "<svg/>" }];
  const renderMail = vi.fn((id, props) => ({ subject: `${id}:${props.title}`, preheader: "", html: '<img src="cid:a@q">', text: "", images }));
  const loadMail = vi.fn();
  const sendMail = vi.fn();
  let preview;
  let base;

  beforeEach(async () => {
    loadMail.mockReset();
    sendMail.mockReset();
    loadMail.mockReturnValue({
      MAIL_TEMPLATES: { hello: { name: "Hello", samples: { One: { title: "a" } } } },
      renderMail,
    });
    preview = createMailPreview(loadMail, { send: sendMail, problem: null });
    await new Promise((resolve) => preview.server.listen(0, "127.0.0.1", resolve));
    base = `http://127.0.0.1:${preview.server.address().port}`;
  });
  afterEach(() => preview.close());

  it("serves the page and lists templates with their samples", async () => {
    const page = await fetch(base);
    expect(page.headers.get("content-type")).toContain("text/html");
    expect(await (await fetch(`${base}/api/mails`)).json()).toEqual([
      { id: "hello", name: "Hello", samples: ["One"] },
    ]);
  });

  it("renders a sample with its images inlined", async () => {
    const res = await fetch(`${base}/api/render?id=hello&sample=One`);
    expect(await res.json()).toEqual({
      subject: "hello:a",
      preheader: "",
      html: `<img src="data:image/svg+xml;base64,${Buffer.from("<svg/>").toString("base64")}">`,
      text: "",
    });
  });

  it("returns 404 for unknown templates, samples and inherited keys", async () => {
    for (const query of ["id=nope&sample=One", "id=hello&sample=nope", "id=constructor&sample=name"]) {
      expect((await fetch(`${base}/api/render?${query}`)).status).toBe(404);
    }
  });

  it("reports template errors and recovers", async () => {
    loadMail.mockImplementationOnce(() => {
      throw new Error("broken template");
    });
    const failed = await fetch(`${base}/api/mails`);
    expect(failed.status).toBe(500);
    expect(await failed.json()).toEqual({ error: "broken template" });
    expect((await fetch(`${base}/api/mails`)).status).toBe(200);
  });

  const post = (body, origin = base) =>
    fetch(`${base}/api/send`, { method: "POST", headers: { Origin: origin }, body: JSON.stringify(body) });
  const valid = { id: "hello", sample: "One", to: " me@example.com " };

  it("sends the rendered sample to one address", async () => {
    expect((await post(valid)).status).toBe(200);
    expect(sendMail).toHaveBeenCalledExactlyOnceWith(
      "me@example.com",
      expect.objectContaining({ subject: "hello:a", html: '<img src="cid:a@q">', images }),
    );
  });

  it("rejects other origins, bad addresses, unknown samples and oversized bodies", async () => {
    expect((await post(valid, "https://evil.example")).status).toBe(403);
    for (const to of ["", "nope", "a@b.co,c@d.co", "a@b.co\r\nBcc: c@d.co", null]) {
      expect((await post({ ...valid, to })).status).toBe(400);
    }
    expect((await post({ ...valid, sample: "nope" })).status).toBe(404);
    expect((await post({ ...valid, pad: "x".repeat(5000) })).status).toBe(400);
    expect(sendMail).not.toHaveBeenCalled();
  });

  it("surfaces SMTP failures", async () => {
    sendMail.mockRejectedValueOnce(new Error("Invalid login"));
    const res = await post(valid);
    expect(res.status).toBe(500);
    expect(await res.json()).toEqual({ error: "Invalid login" });
  });

  it("pushes reload events", async () => {
    const res = await fetch(`${base}/events`);
    const reader = res.body.getReader();
    await reader.read();
    preview.reload();
    expect(new TextDecoder().decode((await reader.read()).value)).toBe("data: reload\n\n");
    await reader.cancel();
  });
});

describe("createMailSender", () => {
  it("is unavailable without SMTP_URL", () => {
    expect(createMailSender({}, {})).toMatchObject({ send: null, problem: expect.stringContaining("Set SMTP_URL") });
  });

  it("reports an unparseable SMTP_URL without exposing it", () => {
    const { send, problem } = createMailSender({}, { SMTP_URL: "smtps://key:s3cr/et@smtp.example.com:465" });
    expect(send).toBeNull();
    expect(problem).toContain("Percent-encode");
    expect(problem).not.toContain("s3cr");
  });

  it("sends through the configured transport with inline PNGs", async () => {
    const chain = { resize: () => chain, png: () => chain, toBuffer: async () => Buffer.from("art") };
    const sharp = () => chain;
    const sendMail = vi.fn();
    const createTransport = vi.fn(() => ({ sendMail }));
    const { send } = createMailSender({ nodemailer: { createTransport }, sharp }, { SMTP_URL: "smtp://host", SMTP_FROM: "Q <q@host>" });
    await send("me@example.com", { subject: "s", preheader: "p", text: "t", html: "h", images: [{ cid: "art@q", type: "svg", svg: "<svg/>" }, { cid: "logo@q", type: "png", base64: "bG9nbw==" }] });
    expect(createTransport).toHaveBeenCalledWith(expect.objectContaining({ url: "smtp://host" }));
    expect(sendMail).toHaveBeenCalledWith({
      from: "Q <q@host>",
      to: "me@example.com",
      subject: "s",
      text: "t",
      html: "h",
      attachments: [
        { filename: "art.png", cid: "art@q", content: Buffer.from("art"), contentType: "image/png", contentDisposition: "inline" },
        { filename: "logo.png", cid: "logo@q", content: Buffer.from("logo"), contentType: "image/png", contentDisposition: "inline" },
      ],
    });
  });
});
