import { describe, expect, it } from "vitest";
import { html } from "./html";
import { MAIL_TEMPLATES, renderMail, renderNotificationMail, type MailTemplateId } from "./index";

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
    expect(mail.subject).toMatch(/\S/);
    expect(mail.html).toMatch(/^<!DOCTYPE html>/);
    expect(mail.html).not.toMatch(/undefined|\[object Object\]/);
    expect(mail.text).not.toMatch(/undefined|\[object Object\]/);
    for (const { cid } of mail.images) expect(mail.html).toContain(`src="cid:${cid}"`);
    expect(mail.html.match(/cid:/g)).toHaveLength(mail.images.length);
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
      "Open Questory: https://app.test/x",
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
    expect(mail.html).not.toContain("Open wishlist");
    expect(mail.subject).toHaveLength(200);
  });

  const links = { url: "https://app.test/x", settingsUrl };
  const deal = {
    reason: "target",
    game: "Hades",
    imageUrl: "https://img.test/hades.jpg",
    currency: "USD",
    price: 9.99,
    targetPrice: 10,
    lowestPrice: null,
  } as const;
  const dealMail = (patch: object) =>
    renderNotificationMail({ id: "deal", data: { ...deal, ...patch } }, links);

  it("puts the price and target in the deal email", () => {
    const mail = dealMail({});
    expect(mail.subject).toBe("Hades is $9.99, under your target");
    expect(mail.text).toContain("Your target: $10");
    expect(mail.text).not.toContain("Lowest");
    expect(mail.html).toContain('src="https://img.test/hades.jpg"');
    expect(dealMail({ price: 10 }).subject).toBe("Hades is $10, your target price");
    expect(dealMail({ price: 499, currency: "INR" }).subject).toContain("₹499,");
    expect(dealMail({ currency: "??" }).subject).toContain("9.99");
  });

  it("draws art when the game picture is missing or not https", () => {
    for (const imageUrl of [null, "http://img.test/a.jpg", "javascript:alert(1)"]) {
      const mail = dealMail({ imageUrl });
      expect(mail.html).toContain('src="cid:art@questory"');
      expect(mail.html).not.toContain(imageUrl ?? "null");
    }
  });

  const recap = (patch: object) =>
    renderNotificationMail(
      {
        id: "monthly-recap",
        data: {
          period: "2026-11",
          person: "u1",
          festivals: ["diwali"],
          country: "IN",
          days: Array.from({ length: 30 }, (_, i) => (i === 7 ? 2 : i < 3 ? 1 : 0)),
          stats: [
            { domain: "games", value: 42, unit: "hours", top: "Hades" },
            { domain: "music", value: 1284, unit: "plays", top: null },
            { domain: "read", value: 3, unit: "chapters", top: null },
          ],
          ...patch,
        },
      },
      links,
    );

  it("sums up the month", () => {
    const mail = recap({});
    expect(mail.subject).toBe("Your November: 42 hours, 1,284 plays");
    expect(mail.text).toContain(
      "You did something on 4 of 30 days. Sunday, November 8 was your busiest.",
    );
    expect(mail.text).toContain("Games: 42 hours, mostly Hades\nMusic: 1,284 plays");
    expect(mail.html.match(/height="44"/g)).toHaveLength(30);
  });

  it("leaves out the day strip when no days are known", () => {
    const mail = recap({ days: Array(30).fill(0) });
    expect(mail.html).not.toContain('height="44"');
    expect(mail.text).toContain("Here's how your month went.");
  });

  it("only claims a backlog count that was reached", () => {
    const goal = (patch: object) =>
      renderNotificationMail(
        {
          id: "goal-completed",
          data: {
            goalId: "g",
            person: "u1",
            name: "Clear 12",
            backlog: true,
            progress: 12,
            target: 12,
            startedAt: "2026-10-01T00:00:00Z",
            finishedAt: "2026-12-28T00:00:00Z",
            ...patch,
          },
        },
        links,
      );
    expect(goal({}).subject).toBe("You cleared 12 backlog games");
    expect(goal({}).text).toContain("12 of 12");
    expect(goal({ progress: 4 }).subject).toBe("You finished “Clear 12”");
    expect(goal({ progress: 4 }).text).not.toContain(" of 12");
  });

  it("escapes names and notes from friends", () => {
    const mail = renderNotificationMail(
      {
        id: "friend-recommendation",
        data: {
          friendId: "f",
          friendName: "<i>Eve</i>\r\nBcc: x",
          domain: "watch",
          item: "Show",
          imageUrl: "https://img.test/poster.jpg",
          note: "<script>1</script>",
        },
      },
      links,
    );
    expect(mail.html).not.toMatch(/<script>|<i>/);
    expect(mail.subject).not.toMatch(/[\r\n]/);
    expect(mail.html).not.toContain("poster.jpg");
  });
});
