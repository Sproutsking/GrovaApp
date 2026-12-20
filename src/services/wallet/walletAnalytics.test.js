import { getWalletAnalytics } from "./walletAnalytics";

describe("getWalletAnalytics", () => {
  const now = new Date("2026-12-20T12:00:00.000Z");
  const transactions = [
    { amount: 12, change_type: "credit", displayCurrency: "EP", created_at: "2026-12-20T10:00:00.000Z" },
    { amount: 5, change_type: "debit", displayCurrency: "EP", created_at: "2026-12-19T10:00:00.000Z" },
    { amount: 3, change_type: "credit", displayCurrency: "XEV", created_at: "2026-12-19T10:00:00.000Z" },
    { amount: 99, change_type: "credit", displayCurrency: "EP", created_at: "2026-11-01T10:00:00.000Z" },
  ];

  it("calculates income, expenses, and net only for the selected currency and period", () => {
    expect(getWalletAnalytics(transactions, { currency: "EP", rangeDays: 7, now })).toMatchObject({
      income: 12,
      expenses: 5,
      net: 7,
      count: 2,
    });
  });

  it("aggregates XEV separately from EP", () => {
    expect(getWalletAnalytics(transactions, { currency: "XEV", rangeDays: 30, now })).toMatchObject({
      income: 3,
      expenses: 0,
      net: 3,
      count: 1,
    });
  });

  it("returns a fixed number of chart buckets for each time range", () => {
    expect(getWalletAnalytics([], { rangeDays: 7, now }).buckets).toHaveLength(7);
    expect(getWalletAnalytics([], { rangeDays: 90, now }).buckets).toHaveLength(6);
  });
});
