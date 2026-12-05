import { getCallQualityLevel } from "./callQuality";

describe("call quality estimates", () => {
  it("does not claim a quality level until connected stats are available", () => {
    expect(getCallQualityLevel({ connectionState: "connecting", rttMs: 40 })).toBe(0);
    expect(getCallQualityLevel({ connectionState: "connected" })).toBeNull();
  });

  it("maps measured latency, packet loss, and jitter to a conservative level", () => {
    expect(getCallQualityLevel({
      connectionState: "connected",
      rttMs: 80,
      packetLossPercent: 0,
      jitterSeconds: 0.01,
    })).toBe(5);
    expect(getCallQualityLevel({
      connectionState: "connected",
      rttMs: 220,
    })).toBe(3);
    expect(getCallQualityLevel({
      connectionState: "connected",
      packetLossPercent: 9,
    })).toBe(1);
  });

  it("shows a reconnecting connection below a usable connected signal", () => {
    expect(getCallQualityLevel({ connectionState: "disconnected" })).toBe(1);
    expect(getCallQualityLevel({ connectionState: "failed" })).toBe(0);
  });
});
