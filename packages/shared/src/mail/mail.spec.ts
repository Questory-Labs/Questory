import { describe, expect, it } from "vitest";
import { html } from "./html";
import { MAIL_TEMPLATES, renderMail, type MailTemplateId } from "./index";

const settingsUrl = "https://app.test/settings/profile";

describe("html", () => {
  it("escapes interpolated values and keeps nested html", () => {
    const evil = `<img src=x onerror='a'> & "b"`;
    expect(html`<p title="${evil}">${html`<b>${evil}</b>`}</p>`.value).toBe(
      `<p title="&lt;img src=x onerror=&#39;a&#39;&gt; &amp; &quot;b&quot;"><b>&lt;img src=x onerror=&#39;a&#39;&gt; &amp; &quot;b&quot;</b></p>`,
    );
  });

  it("drops empty values, keeps zero and joins arrays", () => {
    expect(html`${null}${undefined}${false}${0}${["<", html`<i>`]}`.value).toBe("0&lt;<i>");
  });
});

describe("renderMail", () => {
  const samples = Object.entries(MAIL_TEMPLATES).flatMap(([id, template]) =>
    Object.entries(template.samples).map(([sample, props]) => ({ id, sample, props })),
  );

  it.each(samples)("renders $id / $sample as html and text", ({ id, props }) => {
    const mail = renderMail(id as MailTemplateId, props as never);
    expect(mail.subject).toMatch(/^Questory: /);
    expect(mail.html).toMatch(/^<!DOCTYPE html>/);
    expect(mail.html).not.toMatch(/undefined|\[object Object\]/);
    expect(mail.text).not.toMatch(/undefined|\[object Object\]/);
    const { url } = props as { url: string | null };
    if (url) {
      expect(mail.html).toContain(`href="${url}"`);
      expect(mail.text).toContain(url);
    }
  });

  it("escapes notification content in html and leaves it literal in text", () => {
    const mail = renderMail("notification", {
      type: "deal",
      title: "<script>x</script>",
      body: "a & b",
      url: "https://app.test/w?a=1&b=2",
      settingsUrl,
    });
    expect(mail.html).not.toContain("<script>");
    expect(mail.html).toContain('href="https://app.test/w?a=1&amp;b=2"');
    expect(mail.text).toContain("<script>x</script>\n\na & b");
    expect(mail.text).toContain("https://app.test/w?a=1&b=2");
  });

  it("uses the type's action and falls back for unknown types", () => {
    const base = { title: "T", body: null, url: "https://app.test/x", settingsUrl };
    expect(renderMail("notification", { ...base, type: "sync-failed" }).text).toContain(
      "Check connections: https://app.test/x",
    );
    expect(renderMail("notification", { ...base, type: "other" }).text).toContain(
      "Open in Questory: https://app.test/x",
    );
  });

  it("omits the button without a url and caps the subject", () => {
    const mail = renderMail("notification", {
      type: "deal",
      title: "t".repeat(300),
      body: null,
      url: null,
      settingsUrl,
    });
    expect(mail.html).not.toContain("View wishlist");
    expect(mail.subject).toHaveLength(200);
  });
});
