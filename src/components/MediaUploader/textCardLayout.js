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

export const getAutoFontSize = (text = "") => {
  const { fontSize } = getAutoTypo(text);
  const chars = text.trim().length;

  if (chars <= 10) return "clamp(20px, 5.4cqi, 53px)";
  if (chars <= 22) return "clamp(19px, 5.1cqi, 41px)";
  if (chars <= 40) return "clamp(18px, 4.8cqi, 33px)";
  if (chars <= 65) return "clamp(17px, 4.5cqi, 29px)";
  if (chars <= 100) return "clamp(16px, 4.2cqi, 25px)";
  if (chars <= 160) return "clamp(16px, 3.9cqi, 22px)";
  if (chars <= 240) return "clamp(15px, 3.6cqi, 20px)";
  return `clamp(15px, 3.4cqi, ${fontSize + 3}px)`;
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
  if (words <= 3) return "clamp(18px, 5cqi, 30px) clamp(20px, 7cqi, 40px)";
  if (words <= 8) return "clamp(17px, 4.5cqi, 28px) clamp(18px, 6cqi, 36px)";
  return "clamp(16px, 4cqi, 24px) clamp(16px, 5cqi, 30px)";
};
