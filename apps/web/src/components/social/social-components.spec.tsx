import { afterEach, describe, expect, it, vi } from "vitest";
import { cleanup, fireEvent, render, screen } from "@testing-library/react";
import { friendProfile } from "@/test/social-fixtures";
import { PillToggle } from "./PillToggle";
import { ProfileBody } from "./ProfileBody";
import { ProfileHeader } from "./ProfileHeader";
import { SocialAvatar } from "./SocialAvatar";
import { yearCells, YearDots } from "./YearDots";

const now = new Date("2027-01-01T12:00:00.000Z");

describe("social components", () => {
  afterEach(cleanup);

  it("falls back to an initial without a picture", () => {
    render(<SocialAvatar name=" noor" src={null} />);
    expect(screen.getByText("N")).toBeInTheDocument();
  });

  it("marks the chosen option and reports changes", () => {
    const onChange = vi.fn();
    render(
      <PillToggle
        label="Time span"
        value="year"
        options={[
          { value: "year", label: "Past year" },
          { value: "all", label: "All time" },
        ]}
        onChange={onChange}
      />,
    );
    expect(screen.getByRole("button", { name: "Past year" })).toHaveAttribute("aria-pressed", "true");
    fireEvent.click(screen.getByRole("button", { name: "All time" }));
    expect(onChange).toHaveBeenCalledWith("all");
  });

  it("lays out a year that ends today", () => {
    const cells = yearCells([{ date: "2027-01-01", domain: "games", level: 3 }], now);
    expect(cells.at(-1)).toMatchObject({ date: "2027-01-01", day: { level: 3 } });
    expect(new Date(`${cells[0]!.date}T00:00:00Z`).getUTCDay()).toBe(0);
    expect(cells.length).toBeGreaterThan(364);
  });

  it("draws dots only when there is something to draw", () => {
    const { container } = render(<YearDots days={[]} now={now} />);
    expect(container).toBeEmptyDOMElement();
    render(<YearDots days={[{ date: "2026-12-30", domain: "music", level: 1 }]} now={now} />);
    expect(screen.getByRole("img", { name: "Active on 1 day in the past year" })).toBeInTheDocument();
  });

  it("lists shared sections and the wishlist", () => {
    render(<ProfileBody profile={friendProfile} empty="Nothing" />);
    expect(screen.getByText("612 hours in the past year")).toBeInTheDocument();
    expect(screen.getByText("You too")).toBeInTheDocument();
    expect(screen.getByText("40% off")).toBeInTheDocument();
    expect(screen.queryByText("Nothing")).not.toBeInTheDocument();
  });

  it("explains a profile with nothing shared", () => {
    render(<ProfileBody profile={{ ...friendProfile, sections: [], wishlist: null }} empty="Nothing" />);
    expect(screen.getByText("Nothing")).toBeInTheDocument();
  });

  it("shows activity, or since when they have been here", () => {
    const { rerender } = render(<ProfileHeader profile={friendProfile} />);
    expect(screen.getByText("Playing Hades II")).toBeInTheDocument();
    rerender(<ProfileHeader profile={{ ...friendProfile, activity: null }} />);
    expect(screen.getByText("On Questory since 2025")).toBeInTheDocument();
  });
});
