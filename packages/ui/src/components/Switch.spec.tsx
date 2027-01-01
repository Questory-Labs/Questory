import { fireEvent, render, screen } from "@testing-library/react";
import { describe, expect, it, vi } from "vitest";
import { Switch } from "./Switch";

describe("Switch", () => {
  it("exposes its state and toggles on click", () => {
    const onToggle = vi.fn();
    const { rerender } = render(<Switch on={false} onToggle={onToggle} aria-label="Emails" />);
    const control = screen.getByRole("switch", { name: "Emails" });
    expect(control).not.toBeChecked();
    fireEvent.click(control);
    expect(onToggle).toHaveBeenCalledTimes(1);
    rerender(<Switch on onToggle={onToggle} aria-label="Emails" />);
    expect(screen.getByRole("switch", { name: "Emails" })).toBeChecked();
  });

  it("does not toggle while disabled", () => {
    const onToggle = vi.fn();
    render(<Switch on disabled size="sm" onToggle={onToggle} aria-label="Locked" />);
    fireEvent.click(screen.getByRole("switch", { name: "Locked" }));
    expect(onToggle).not.toHaveBeenCalled();
  });

  it("can be named by another element", () => {
    render(
      <>
        <p id="recap-label">Monthly recap</p>
        <Switch on={false} onToggle={() => undefined} aria-labelledby="recap-label" />
      </>,
    );
    expect(screen.getByRole("switch", { name: "Monthly recap" })).toBeInTheDocument();
  });
});
