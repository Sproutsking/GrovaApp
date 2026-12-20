export const getAutoTypo = (text = "") => {
  const trimmedText = text.trim();
  const chars = trimmedText.length;
  const words = trimmedText.split(/\s+/).filter(Boolean).length;

  if (words <= 2 && chars <= 10) {
    return { fontSize: 52, lineHeight: "1.0", letterSpacing: "-0.03em", fontWeight: 900 };
  }
  if (words <= 3 && chars <= 22) {
    return { fontSize: 40, lineHeight: "1.08", letterSpacing: "-0.02em", fontWeight: 900 };
  }
  if (words <= 6 && chars <= 40) {
    return { fontSize: 32, lineHeight: "1.15", letterSpacing: "-0.015em", fontWeight: 800 };
  }
  if (words <= 10 && chars <= 65) {
    return { fontSize: 25, lineHeight: "1.22", letterSpacing: "-0.01em", fontWeight: 800 };
  }
  if (chars <= 100) {
    return { fontSize: 21, lineHeight: "1.3", letterSpacing: "-0.01em", fontWeight: 700 };
  }
  if (chars <= 160) {
    return { fontSize: 18, lineHeight: "1.35", letterSpacing: "-0.005em", fontWeight: 700 };
  }
  if (chars <= 240) {
    return { fontSize: 16, lineHeight: "1.4", letterSpacing: "0", fontWeight: 650 };
  }
  return { fontSize: 15, lineHeight: "1.45", letterSpacing: "0", fontWeight: 600 };
};

export const getLockedTypo = (fontSize) => {
  if (fontSize >= 56) return { lineHeight: "1.05", letterSpacing: "-0.04em", fontWeight: 900 };
  if (fontSize >= 40) return { lineHeight: "1.1", letterSpacing: "-0.03em", fontWeight: 900 };
  if (fontSize >= 30) return { lineHeight: "1.15", letterSpacing: "-0.025em", fontWeight: 800 };
  if (fontSize >= 22) return { lineHeight: "1.25", letterSpacing: "-0.02em", fontWeight: 800 };
  if (fontSize >= 16) return { lineHeight: "1.35", letterSpacing: "-0.01em", fontWeight: 700 };
  return { lineHeight: "1.5", letterSpacing: "0", fontWeight: 600 };
};

export const getAutoPadding = (text = "") => {
  const words = text.trim().split(/\s+/).filter(Boolean).length;
  if (words <= 3) return "30px 40px";
  if (words <= 8) return "30px 36px";
  return "30px 28px";
};
