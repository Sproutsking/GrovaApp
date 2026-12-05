export const getCallQualityLevel = ({
  connectionState,
  rttMs = null,
  packetLossPercent = null,
  jitterSeconds = null,
}) => {
  if (connectionState === "failed") return 0;
  if (connectionState === "disconnected") return 1;
  if (connectionState !== "connected") return 0;

  const measurements = [rttMs, packetLossPercent, jitterSeconds].filter(Number.isFinite);
  if (!measurements.length) return null;

  if (rttMs >= 500 || packetLossPercent >= 8 || jitterSeconds >= 0.15) return 1;
  if (rttMs >= 350 || packetLossPercent >= 5 || jitterSeconds >= 0.1) return 2;
  if (rttMs >= 200 || packetLossPercent >= 2.5 || jitterSeconds >= 0.05) return 3;
  if (rttMs >= 120 || packetLossPercent >= 1 || jitterSeconds >= 0.03) return 4;
  return 5;
};
