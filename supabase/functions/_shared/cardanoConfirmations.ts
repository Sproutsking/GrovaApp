export const CARDANO_MIN_CONFIRMATIONS = 15;

export function getCardanoConfirmations(
  transactionBlockHeight: unknown,
  latestBlockHeight: unknown,
): number | null {
  if (
    !Number.isSafeInteger(transactionBlockHeight) ||
    !Number.isSafeInteger(latestBlockHeight) ||
    Number(transactionBlockHeight) < 1 ||
    Number(latestBlockHeight) < 1
  ) {
    return null;
  }

  return Math.max(0, Number(latestBlockHeight) - Number(transactionBlockHeight) + 1);
}
