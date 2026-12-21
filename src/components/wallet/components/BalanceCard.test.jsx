import React from "react";
import { fireEvent, render, screen } from "@testing-library/react";
import "@testing-library/jest-dom";
import BalanceCard from "./BalanceCard";

describe("BalanceCard deposit action", () => {
  it("shows a gold Deposit shortcut and invokes its handler", () => {
    const onDeposit = jest.fn();
    render(
      <BalanceCard
        balance={{ points: 0 }}
        loading={false}
        hideBalance={false}
        onToggleHide={jest.fn()}
        onDeposit={onDeposit}
      />,
    );

    fireEvent.click(screen.getByRole("button", { name: "Deposit" }));

    expect(onDeposit).toHaveBeenCalledTimes(1);
  });

  it("does not show the shortcut when no deposit handler is provided", () => {
    render(
      <BalanceCard
        balance={{ points: 0 }}
        loading={false}
        hideBalance={false}
        onToggleHide={jest.fn()}
      />,
    );

    expect(screen.queryByRole("button", { name: "Deposit" })).not.toBeInTheDocument();
  });
});
