import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { createMailPreview } from "./mail-preview.lib.mjs";

describe("mail preview server", () => {
  const renderMail = vi.fn((id, props) => ({ subject: `${id}:${props.title}`, preheader: "", html: "<p>", text: "" }));
  const loadMail = vi.fn();
  let preview;
  let base;

  beforeEach(async () => {
    loadMail.mockReset();
    loadMail.mockReturnValue({
      MAIL_TEMPLATES: { hello: { name: "Hello", samples: { One: { title: "a" } } } },
      renderMail,
    });
    preview = createMailPreview(loadMail);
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

  it("renders a sample through the shared renderer", async () => {
    const res = await fetch(`${base}/api/render?id=hello&sample=One`);
    expect(await res.json()).toMatchObject({ subject: "hello:a", html: "<p>" });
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

  it("pushes reload events", async () => {
    const res = await fetch(`${base}/events`);
    const reader = res.body.getReader();
    await reader.read();
    preview.reload();
    expect(new TextDecoder().decode((await reader.read()).value)).toBe("data: reload\n\n");
    await reader.cancel();
  });
});
