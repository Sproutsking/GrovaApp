import React, { useState } from "react";
import "./FoundersCharterCard.css";

const CARD_ART_BASE = "/xeevia-v2-cards/xeevia-v2-";
const CARD_THUMB_BASE = "/xeevia-v2-cards/thumbnails/xeevia-v2-";
const DIAMOND_VARIANTS = ["ruby", "amethyst", "sapphire", "emerald"];
const SERIAL_INK = {
  Silver: "#12141A",
  Gold: "#2B1C05",
  Diamond: "#F0FAFF",
  VIP: "#F0C76E",
};

function getDiamondColor(serial, diamondColor) {
  const serialNumber = Number(serial);
  if (Number.isInteger(serialNumber) && serialNumber > 0) {
    return DIAMOND_VARIANTS[(serialNumber - 1) % DIAMOND_VARIANTS.length];
  }

  const knownColor = DIAMOND_VARIANTS.find(
    (variant) => variant.toLowerCase() === diamondColor?.toLowerCase(),
  );
  return knownColor || "sapphire";
}

function getCardArt(tier, side, serial, diamondColor) {
  const tierSlug = tier.toLowerCase();
  const variant = tier === "Diamond" ? `-${getDiamondColor(serial, diamondColor)}` : "";
  const fileName = `${tierSlug}${variant}-${side}.png`;

  return {
    src: `${CARD_ART_BASE}${fileName}`,
    srcSet: `${CARD_THUMB_BASE}${fileName} 561w, ${CARD_ART_BASE}${fileName} 2144w`,
  };
}

function SerialMark({ serialDisplay, tier }) {
  const text = (serialDisplay || "SERIAL PREVIEW").replace(/\s*\/\s*/, " / ");

  return (
    <svg
      className="fcc-serial-mark fcc-serial-front"
      viewBox="0 0 2144 1352"
      preserveAspectRatio="none"
      role="img"
      aria-label={`front serial ${serialDisplay || "preview"}`}
    >
      <text
        x="134"
        y="1203"
        textAnchor="start"
        fill={SERIAL_INK[tier] || SERIAL_INK.Silver}
        fontFamily="Inter, -apple-system, BlinkMacSystemFont, 'Segoe UI', sans-serif"
        fontSize="138"
        fontWeight="800"
        letterSpacing="0"
      >
        {text}
      </text>
    </svg>
  );
}

function CardFace({ tier, side, serialDisplay, serial, diamondColor, status, detail }) {
  const art = getCardArt(tier, side, serial, diamondColor);

  return (
    <span className={`fcc-face fcc-face-${side}`}>
      <img
        src={art.src}
        srcSet={art.srcSet}
        sizes={detail ? "(max-width: 652px) calc(100vw - 32px), 620px" : "(max-width: 600px) 42vw, 240px"}
        alt={`${tier} charter card ${side} artwork`}
        loading="lazy"
        decoding="async"
        draggable="false"
      />
      {side === "front" && <SerialMark serialDisplay={serialDisplay} tier={tier} />}
      {side === "front" && status === "owned" && (
        <span className="fcc-issued-mark">ISSUED</span>
      )}
      {side === "front" && status === "reserved" && (
        <span className="fcc-issued-mark">RESERVED</span>
      )}
      {side === "front" && status === "pending" && (
        <span className="fcc-issued-mark">PREVIEW</span>
      )}
    </span>
  );
}

export default function FoundersCharterCard({
  tier,
  serial,
  serialDisplay,
  status,
  diamondColor,
  className = "",
  detail = false,
}) {
  const [flipped, setFlipped] = useState(false);
  const label = `${tier} charter card ${serialDisplay || "serial preview"}`;

  const tiltCard = (event) => {
    if (event.pointerType === "touch") return;
    if (window.matchMedia?.("(prefers-reduced-motion: reduce)").matches) return;
    const bounds = event.currentTarget.getBoundingClientRect();
    if (!bounds.width || !bounds.height) return;
    const x = (event.clientX - bounds.left) / bounds.width;
    const y = (event.clientY - bounds.top) / bounds.height;
    const rotor = event.currentTarget.querySelector(".fcc-card-rotor");
    rotor?.style.setProperty("--fcc-tilt-x", `${(0.5 - y) * 9}deg`);
    rotor?.style.setProperty("--fcc-tilt-y", `${(x - 0.5) * 12}deg`);
    rotor?.style.setProperty("--fcc-shine-x", `${x * 100}%`);
    rotor?.style.setProperty("--fcc-shine-y", `${y * 100}%`);
  };

  const resetTilt = (event) => {
    const rotor = event.currentTarget.querySelector(".fcc-card-rotor");
    rotor?.style.setProperty("--fcc-tilt-x", "0deg");
    rotor?.style.setProperty("--fcc-tilt-y", "0deg");
  };

  return (
    <div className={`fcc-stage${detail ? " fcc-stage-detail" : ""} ${className}`.trim()}>
      <button
        type="button"
        className="fcc-card"
        aria-label={`${flipped ? "Show front of" : "Flip"} ${label}`}
        aria-pressed={flipped}
        onClick={() => setFlipped((value) => !value)}
        onPointerMove={tiltCard}
        onPointerLeave={resetTilt}
        onBlur={resetTilt}
      >
        <span className={`fcc-card-rotor${flipped ? " is-flipped" : ""}`}>
          <CardFace
            tier={tier}
            side="front"
            serialDisplay={serialDisplay}
            serial={serial}
            diamondColor={diamondColor}
            status={status}
            detail={detail}
          />
          <CardFace
            tier={tier}
            side="back"
            serialDisplay={serialDisplay}
            serial={serial}
            diamondColor={diamondColor}
            detail={detail}
          />
        </span>
      </button>
      <span className="fcc-flip-hint" aria-hidden="true">
        {flipped ? "BACK · TAP TO RETURN" : "TAP TO REVEAL THE BACK"}
      </span>
    </div>
  );
}
