import { fireEvent, render, screen } from "@testing-library/react";
import { describe, expect, it, vi } from "vitest";

import {
  DataStatePanel,
  DataStatusBadge,
  DataStatusBanner,
  type ViewDataState,
} from "@/components/DataStatusState";

const ALL_STATES: ViewDataState[] = ["live", "stale", "demo", "unavailable", "loading", "error"];

describe("DataStatus UI components", () => {
  it("renders badges for all six supported UI states", () => {
    const { container } = render(
      <div>
        {ALL_STATES.map((status) => (
          <DataStatusBadge key={status} status={status} />
        ))}
      </div>,
    );

    for (const status of ALL_STATES) {
      expect(container.querySelector(`[data-status="${status}"]`)).toBeInTheDocument();
    }
    expect(screen.getByText("DEMO DATA — NOT LIVE")).toBeInTheDocument();
  });

  it("uses prominent demo labeling and proper ARIA roles on banners", () => {
    render(
      <div>
        <DataStatusBanner status="demo" />
        <DataStatusBanner status="error" />
        <DataStatusBanner status="live" />
      </div>,
    );

    expect(screen.getByText("DEMO DATA — NOT LIVE")).toBeInTheDocument();
    expect(screen.getByRole("alert")).toHaveAttribute("data-status", "error");
    expect(screen.getAllByRole("status").length).toBe(2);
  });

  it("renders retry action for error panel and handles loading/stale/unavailable panels", () => {
    const onRetry = vi.fn();
    render(
      <div>
        <DataStatePanel status="loading" />
        <DataStatePanel status="stale" />
        <DataStatePanel status="unavailable" />
        <DataStatePanel status="error" onRetry={onRetry} />
      </div>,
    );

    const retryButton = screen.getByRole("button", { name: "మళ్లీ ప్రయత్నించండి" });
    fireEvent.click(retryButton);
    expect(onRetry).toHaveBeenCalledTimes(1);
  });
});
