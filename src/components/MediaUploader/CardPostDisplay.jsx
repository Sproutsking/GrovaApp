import React from "react";
import LinkifiedText from "../Shared/LinkifiedText";
import { getAutoFontSize, getAutoPadding, getAutoTypo, getLockedTypo } from "./textCardLayout";
import "./CardPost.css";

// ─── EDGE OVERLAYS ────────────────────────────────────────────────────────────
const EDGE_STYLES = {
  none: "",
  soft: "radial-gradient(ellipse at center, transparent 40%, rgba(0,0,0,0.28) 100%)",
  medium:
    "radial-gradient(ellipse at center, transparent 30%, rgba(0,0,0,0.48) 100%)",
  strong:
    "radial-gradient(ellipse at center, transparent 20%, rgba(0,0,0,0.68) 100%)",
  corners:
    "radial-gradient(ellipse at 0% 0%, rgba(0,0,0,0.55) 0%, transparent 50%)," +
    "radial-gradient(ellipse at 100% 0%, rgba(0,0,0,0.55) 0%, transparent 50%)," +
    "radial-gradient(ellipse at 0% 100%, rgba(0,0,0,0.55) 0%, transparent 50%)," +
    "radial-gradient(ellipse at 100% 100%, rgba(0,0,0,0.55) 0%, transparent 50%)",
};

// ─── CARD POST DISPLAY ────────────────────────────────────────────────────────
const CardPostDisplay = ({ post }) => {
  // Extract metadata from the post
  const meta = post?.text_card_metadata || {};
  const background = meta.gradient || "linear-gradient(135deg, #07110d 0%, #10251d 58%, #101a2b 100%)";
  const textColor = meta.textColor || "#ffffff";
  const edgeStyle = meta.edgeStyle || "none";
  const align = meta.align || "center";
  const cardText = post?.content || "";

  // fontSize: null = Auto, number = user's locked size
  const userFontSize = meta.fontSize ?? null;

  // cardHeight: user's custom height or auto-calculated
  const userCardHeight = meta.cardHeight;
  const isSignalDesign = meta.visualStyle === "signal" || !meta.gradient;
  const isAutoFont = userFontSize == null;

  const edgeOverlay = EDGE_STYLES[edgeStyle] ?? EDGE_STYLES.none;
  const isAutoLayout = !userCardHeight;
  const paddingStyle = isAutoLayout ? { "--cp-auto-padding": getAutoPadding(cardText) } : { padding: "30px 28px" };

  // Build the final text style
  let textStyle;
  if (userFontSize !== null && userFontSize !== undefined) {
    // User picked a size — use it exactly
    const locked = getLockedTypo(userFontSize);
    textStyle = {
      fontSize: `calc(${userFontSize}px + 1px)`,
      lineHeight: locked.lineHeight,
      letterSpacing: locked.letterSpacing,
      fontWeight: locked.fontWeight,
      color: textColor,
    };
  } else {
    // Auto — smart responsive scale
    const auto = getAutoTypo(cardText);
    textStyle = {
      lineHeight: auto.lineHeight,
      letterSpacing: auto.letterSpacing,
      fontWeight: auto.fontWeight,
      color: textColor,
    };
  }

  const resolvedAlign =
    isAutoLayout && align === "center" && cardText.trim().length > 65
      ? "left"
      : align;
  const alignItems =
    resolvedAlign === "left" ? "flex-start" : resolvedAlign === "right" ? "flex-end" : "center";

  return (
    <div
      className={`cp-wrapper${isAutoLayout ? " cp-wrapper-auto" : " cp-wrapper-fixed"}`}
      style={isAutoLayout ? undefined : { height: userCardHeight }}
    >
      <div
        className={`cp-card${isSignalDesign ? " cp-card--signal" : ""}`}
        style={{ background }}
      >
        {isSignalDesign && <div className="cp-atmosphere" aria-hidden="true" />}
        <div className="cp-pattern" aria-hidden="true" />
        {isSignalDesign && <div className="cp-frame" aria-hidden="true" />}

        {/* Vignette edge */}
        {edgeOverlay && (
          <div
            className="cp-edge"
            style={{ background: edgeOverlay }}
            aria-hidden="true"
          />
        )}

        {/* Text */}
        <div
          className={`cp-text-layer${isAutoLayout ? " cp-text-layer--auto" : ""}`}
          style={{ ...paddingStyle, textAlign: resolvedAlign, alignItems }}
        >
          <div
            className={`cp-copy${isAutoFont ? " cp-copy-auto" : ""}`}
            style={isAutoFont ? {
              ...textStyle,
              "--cp-auto-font-size": getAutoFontSize(cardText),
              "--cp-auto-font-fallback": `${getAutoTypo(cardText).fontSize + 1}px`,
            } : textStyle}
          >
            <LinkifiedText>{cardText}</LinkifiedText>
          </div>
        </div>
      </div>
    </div>
  );
};

export default CardPostDisplay;
