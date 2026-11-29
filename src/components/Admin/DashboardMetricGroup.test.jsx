import React from "react";
import { fireEvent, render, screen, within } from "@testing-library/react";
import "@testing-library/jest-dom";
import { Activity } from "lucide-react";
import DashboardMetricGroup from "./DashboardMetricGroup";

describe("DashboardMetricGroup", () => {
  it("switches between metric cards and a labeled chart without changing values", () => {
    render(
      <DashboardMetricGroup
        title="Platform Activity"
        metrics={[{
          icon: Activity,
          label: "Total Users",
          value: "1,200",
          chartValue: 1200,
          subValue: "+12 today",
          color: "#a3e635",
        }]}
        renderNumbers={(metrics) => (
          <div>{metrics.map((metric) => <div key={metric.label}><span>{metric.label}</span><strong>{metric.value}</strong></div>)}</div>
        )}
      />,
    );

    const displayToggle = screen.getByRole("group", { name: "Platform Activity display" });
    expect(screen.getByText("Total Users")).toBeInTheDocument();
    fireEvent.click(within(displayToggle).getByRole("button", { name: /charts/i }));

    expect(screen.getByRole("meter", { name: "Total Users" })).toHaveAttribute("aria-valuenow", "1200");
    expect(screen.getByText(/Current snapshot only.*not a time series/)).toBeInTheDocument();

    fireEvent.click(within(displayToggle).getByRole("button", { name: /numbers/i }));
    expect(screen.getByText("1,200")).toBeInTheDocument();
  });
});
