import { describe, expect, it } from "vitest";
import { catchUp } from "@/test/social-fixtures";
import {
  activityText,
  awaySentence,
  behindText,
  catchUpCount,
  catchUpTime,
  commonText,
  compactUnit,
  formatMinutes,
  goalFrom,
  itemDetail,
  relativeDay,
  sectionTotal,
  sinceLabel,
  spreadPositions,
} from "./social";

const now = new Date(2027, 0, 1, 15);
const at = (day: number, month = 11, year = 2026) => new Date(year, month, day, 9).toISOString();
const behind = catchUp.behind[0]!;

describe("amounts", () => {
  it("writes time the way people say it", () => {
    expect(formatMinutes(1)).toBe("1 minute");
    expect(formatMinutes(45)).toBe("45 minutes");
    expect(formatMinutes(60)).toBe("1 hour");
    expect(formatMinutes(150)).toBe("2.5 hours");
    expect(formatMinutes(36_720)).toBe("612 hours");
  });

  it("keeps bar labels short", () => {
    expect(compactUnit(0, "minutes")).toBe("0");
    expect(compactUnit(45, "minutes")).toBe("45m");
    expect(compactUnit(19, "episodes")).toBe("19 ep");
    expect(compactUnit(12_400, "plays")).toBe("12,400");
  });

  it("shows a film's rating instead of its length", () => {
    expect(itemDetail({ value: 124, unit: "minutes", rating: 9 }, "watch")).toBe("Rated 9");
    expect(itemDetail({ value: 124, unit: "minutes", rating: null }, "watch")).toBe("Watched");
    expect(itemDetail({ value: 124, unit: "minutes", rating: null }, "games")).toBe("2.1 hours");
  });

  it("says which period a total covers", () => {
    expect(sectionTotal(12_400, "plays", "year")).toBe("12,400 listens in the past year");
    expect(sectionTotal(1, "chapters", "all")).toBe("1 chapter in total");
  });
});

describe("dates and sentences", () => {
  it("names recent days", () => {
    expect(relativeDay(at(1, 0, 2027), now)).toBe("today");
    expect(relativeDay(at(31), now)).toBe("yesterday");
    expect(relativeDay(at(29), now)).toBe("on Tuesday");
    expect(relativeDay(at(4), now)).toBe("on December 4, 2026");
    expect(sinceLabel(at(29), now)).toBe("Since Tuesday");
    expect(sinceLabel(at(1, 0, 2027), now)).toBe("Since earlier today");
  });

  it("describes activity", () => {
    const activity = { domain: "music", name: "Mitski", imageUrl: null, at: at(31) } as const;
    expect(activityText({ ...activity, live: true }, now)).toBe("Listening to Mitski");
    expect(activityText({ ...activity, live: false }, now)).toBe("Listened to Mitski yesterday");
  });

  it("counts what is shared", () => {
    expect(commonText({ domain: "games", count: 1 })).toBe("1 game in common");
    expect(commonText({ domain: "read", count: 3 })).toBe("3 series in common");
  });

  it("says how far behind you are without spoilers", () => {
    expect(behindText(behind)).toBe("3 episodes behind Saanvi");
    expect(catchUpTime(behind)).toBe("About 2.5 hours to catch up");
    expect(catchUpTime({ ...behind, minutesBehind: null })).toBe("2 left after that");
    expect(catchUpTime({ ...behind, minutesBehind: null, total: null })).toBeNull();
    expect(catchUpCount(catchUp)).toBe(2);
    expect(catchUpCount(undefined)).toBe(0);
  });

  it("turns away facts into one sentence", () => {
    expect(awaySentence(catchUp.away[0]!.facts)).toBe(
      "Played 21 hours of Hades II and watched Perfect Days",
    );
    expect(
      awaySentence([{ domain: "music", name: "Mitski", imageUrl: null, value: 418, unit: "plays" }]),
    ).toBe("Listened 418 times, mostly to Mitski");
  });
});

describe("spreadPositions", () => {
  it("keeps real positions when there is room", () => {
    expect(spreadPositions([25, 75], 100, 15)).toEqual([25, 75]);
  });

  it("separates close values in order and stays on the track", () => {
    const positions = spreadPositions([97, 98, 99, 100], 100, 15);
    expect(positions).toEqual([55, 70, 85, 100]);
  });

  it("copes with an unknown total", () => {
    expect(spreadPositions([0, 0], 0, 15)).toEqual([0, 15]);
  });
});

describe("goalFrom", () => {
  it("maps titles to goal kinds", () => {
    const base = { ref: "x", name: "X" };
    const kind = (source: Parameters<typeof goalFrom>[0]) => goalFrom(source, "UTC").kind;
    expect(kind({ ...base, domain: "games" })).toBe("game");
    expect(kind({ ...base, domain: "music" })).toBe("artist");
    expect(kind({ ...base, domain: "read" })).toBe("manga");
    expect(kind({ ...base, domain: "watch", unit: "minutes" })).toBe("movie");
    expect(goalFrom({ ...base, domain: "watch", unit: "episodes", minutes: 150 }, "UTC")).toEqual({
      kind: "show",
      name: "X",
      domain: "watch",
      targetRef: "show:x",
      estimatedMinutes: 150,
      targetValue: null,
      timeframe: "week",
      tz: "UTC",
    });
  });
});
