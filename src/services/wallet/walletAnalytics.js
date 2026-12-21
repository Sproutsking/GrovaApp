const DAY_MS = 24 * 60 * 60 * 1000;

export function getWalletAnalytics(
  transactions,
  { rangeDays = 30, currency = "EP", now = new Date() } = {},
) {
  const bucketCount = rangeDays === 7 ? 7 : 6;
  const bucketDays = rangeDays / bucketCount;
  const start = new Date(now);
  start.setHours(0, 0, 0, 0);
  start.setDate(start.getDate() - rangeDays + 1);

  const buckets = Array.from({ length: bucketCount }, (_, index) => {
    const date = new Date(start.getTime() + index * bucketDays * DAY_MS);
    return {
      label: rangeDays === 7
        ? date.toLocaleDateString(undefined, { weekday: "short" })
        : date.toLocaleDateString(undefined, { month: "short", day: "numeric" }),
      income: 0,
      expenses: 0,
    };
  });

  let income = 0;
  let expenses = 0;
  let count = 0;

  (transactions || []).forEach((transaction) => {
    const transactionCurrency =
      transaction.displayCurrency || transaction.metadata?.currency || "EP";
    const timestamp = Date.parse(transaction.created_at);
    if (
      transactionCurrency !== currency
      || !Number.isFinite(timestamp)
      || timestamp < start.getTime()
      || timestamp >= start.getTime() + rangeDays * DAY_MS
    ) return;

    const amount = Math.abs(Number(transaction.amount) || 0);
    if (transaction.change_type === "credit") {
      income += amount;
      count += 1;
    } else if (transaction.change_type === "debit") {
      expenses += amount;
      count += 1;
    } else {
      return;
    }

    const dayIndex = (timestamp - start.getTime()) / DAY_MS;
    const bucketIndex = Math.min(bucketCount - 1, Math.floor(dayIndex / bucketDays));
    if (transaction.change_type === "credit") buckets[bucketIndex].income += amount;
    else buckets[bucketIndex].expenses += amount;
  });

  return {
    income,
    expenses,
    net: income - expenses,
    count,
    buckets,
  };
}
