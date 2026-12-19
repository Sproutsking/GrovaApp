/**
 * BoostTierSelector — Premium tier selection with pricing, checkmarks & animations
 * ============================================================================
 * Shows Silver, Gold, Diamond tiers with:
 * - Clear pricing (monthly/annual)
 * - Animated ornamental checkmarks (extend outward, not inward)
 * - Beautiful tier-colored decorative borders
 * - Clear avatar rendering without design obstruction
 * - Smooth selection animations
 *
 * Props:
 *   currentTier      — 'silver' | 'gold' | 'diamond' (current active tier)
 *   onSelectTier     — (tier) => void
 *   onUpgradeBillingClick — () => void (when user clicks to upgrade)
 */

import React from "react";
import { Sparkles } from "lucide-react";

const TIER_CONFIG = {
  silver: {
    label: "Silver",
    mark: "◈",
    tagline: "Verified · a single star crossing",
    description: "Your entry to premium profiles",
    monthlyPrice: 1,
    yearlyPrice: 9,
    features: [
      "Polished chrome profile designs",
      "Custom name font & color",
      "Moon & meteor animations",
      "Verified badge",
      "Basic avatar border",
    ],
    colorClass: "text-gray-300",
    borderColor: "#c7ced4",
    glowColor: "rgba(199, 206, 212, 0.4)",
    markEmoji: "◈",
  },
  gold: {
    label: "Gold",
    mark: "♛",
    tagline: "Elite · a blade of light strikes",
    description: "Professional tier with all features",
    monthlyPrice: 2,
    yearlyPrice: 16,
    features: [
      "3 exclusive gold designs",
      "Blade & ember animations",
      "4 color blend options",
      "5 font choices",
      "6 color variations",
      "Enhanced avatar glow",
      "Gold tier mark",
    ],
    colorClass: "text-amber-300",
    borderColor: "#fbbf24",
    glowColor: "rgba(251, 191, 36, 0.4)",
    markEmoji: "♛",
  },
  diamond: {
    label: "Diamond",
    mark: "✦",
    tagline: "Apex · a gem-serpent swims slow",
    description: "Ultimate tier with cosmic features",
    monthlyPrice: 3,
    yearlyPrice: 27,
    features: [
      "8 distinctive profile designs",
      "Gem-serpent animations",
      "6 color blend options",
      "8 font choices",
      "6 color variations",
      "Premium avatar halo",
      "Diamond tier mark",
      "Exclusive cosmic effects",
      "Highest visibility boost",
    ],
    colorClass: "text-blue-300",
    borderColor: "#bfe4ff",
    glowColor: "rgba(191, 228, 255, 0.4)",
    markEmoji: "✦",
  },
};

const TIERS_ORDERED = ["silver", "gold", "diamond"];

/**
 * DecorativeCheckmark — beautiful ornamental checkmark that extends OUTWARD
 * from the card, positioned in top-right, scaled & animated
 */
const DecorativeCheckmark = ({ tierKey }) => {
  const config = TIER_CONFIG[tierKey];
  const rotation = tierKey === "silver" ? 15 : tierKey === "gold" ? -12 : 8;

  return (
    <div
      style={{
        position: "absolute",
        top: -12,
        right: -12,
        width: 42,
        height: 42,
        borderRadius: "50%",
        display: "flex",
        alignItems: "center",
        justifyContent: "center",
        pointerEvents: "none",
        zIndex: 10,
        animation: "checkmarkPop 0.6s cubic-bezier(0.34, 1.56, 0.64, 1) forwards",
        border: `2px solid ${config.borderColor}`,
        background: "#080a08",
        boxShadow: "0 0 0 4px #050605",
      }}
    >
      <style>{`
        @keyframes checkmarkPop {
          0% { transform: scale(0) rotate(-30deg); opacity: 0; }
          70% { transform: scale(1.15) rotate(${rotation}deg); opacity: 1; }
          100% { transform: scale(1) rotate(${rotation}deg); opacity: 1; }
        }
      `}</style>
      
      <div
        style={{
          position: "relative",
          zIndex: 3,
          fontSize: 22,
          fontWeight: "bold",
          color: config.borderColor,
        }}
      >
        ✓
      </div>
    </div>
  );
};

/**
 * TierCard — individual tier card with pricing, features, and selection
 */
const TierCard = ({ tierKey, isSelected, onSelect, disabled }) => {
  const config = TIER_CONFIG[tierKey];
  const yearlyDiscount =
    ((config.monthlyPrice * 12 - config.yearlyPrice) / (config.monthlyPrice * 12)) * 100;

  return (
    <div
      style={{
        position: "relative",
        flex: 1,
        minWidth: 0,
      }}
    >
      {/* Decorative checkmark appears when selected, extends outward */}
      {isSelected && <DecorativeCheckmark tierKey={tierKey} />}

      {/* Main card container */}
      <div
        onClick={() => !isSelected && !disabled && onSelect(tierKey)}
        style={{
          position: "relative",
          borderRadius: 24,
          padding: 22,
          cursor: disabled ? "not-allowed" : isSelected ? "default" : "pointer",
          opacity: disabled ? 0.6 : 1,
          pointerEvents: disabled ? "none" : "auto",
          transition: "all 0.35s cubic-bezier(0.2, 0.6, 0.3, 1)",
          transform: isSelected ? "scale(1.02)" : "scale(1)",
          background: isSelected ? "#0e100d" : "#090a09",
          border: isSelected
            ? `2px solid ${config.borderColor}60`
            : "1px solid rgba(255,255,255,0.08)",
          boxShadow: isSelected
            ? `inset 3px 0 0 ${config.borderColor}, 0 12px 32px rgba(0,0,0,0.45)`
            : "0 8px 32px rgba(0,0,0,0.4)",
          overflow: "hidden",
        }}
      >
        {/* Header: Tier name & mark */}
        <div
          style={{
            display: "flex",
            alignItems: "center",
            gap: 12,
            marginBottom: 16,
            position: "relative",
            zIndex: 2,
          }}
        >
          <div
            style={{
              fontSize: 25,
              filter: `drop-shadow(0 0 8px ${config.glowColor})`,
            }}
          >
            {config.markEmoji}
          </div>
          <div>
            <div
              style={{
                fontSize: 21,
                fontWeight: 800,
                color: isSelected ? config.borderColor : "rgba(255,255,255,0.9)",
                transition: "color 0.3s",
              }}
            >
              {config.label}
            </div>
            <div
              style={{
                fontSize: 11,
                color: "rgba(255,255,255,0.5)",
                fontWeight: 500,
                marginTop: 2,
              }}
            >
              {config.tagline}
            </div>
          </div>
        </div>

        {/* Description */}
        <div
          style={{
            fontSize: 13,
            color: "rgba(255,255,255,0.7)",
            marginBottom: 20,
            lineHeight: 1.5,
            position: "relative",
            zIndex: 2,
          }}
        >
          {config.description}
        </div>

        {/* Pricing section */}
        <div
          style={{
            background: "rgba(255,255,255,0.03)",
            borderRadius: 14,
            padding: 16,
            marginBottom: 20,
            border: `1px solid ${config.borderColor}20`,
            position: "relative",
            zIndex: 2,
          }}
        >
          <div
            style={{
              display: "flex",
              gap: 20,
              alignItems: "flex-start",
            }}
          >
            {/* Monthly */}
            <div>
              <div
                style={{
                  fontSize: 11,
                  color: "rgba(255,255,255,0.6)",
                  textTransform: "uppercase",
                  fontWeight: 700,
                  letterSpacing: "0.08em",
                  marginBottom: 4,
                }}
              >
                Monthly
              </div>
              <div
                style={{
                  fontSize: 29,
                  fontWeight: 900,
                  color: config.borderColor,
                }}
              >
                ${config.monthlyPrice}
                <span
                  style={{
                    fontSize: 13,
                    color: "rgba(255,255,255,0.6)",
                    fontWeight: 500,
                  }}
                >
                  /mo
                </span>
              </div>
            </div>

            {/* Yearly */}
            <div>
              <div
                style={{
                  fontSize: 11,
                  color: "rgba(255,255,255,0.6)",
                  textTransform: "uppercase",
                  fontWeight: 700,
                  letterSpacing: "0.08em",
                  marginBottom: 4,
                }}
              >
                Yearly
              </div>
              <div
                style={{
                  fontSize: 29,
                  fontWeight: 900,
                  color: config.borderColor,
                }}
              >
                ${config.yearlyPrice}
                <span
                  style={{
                    fontSize: 13,
                    color: "rgba(255,255,255,0.6)",
                    fontWeight: 500,
                  }}
                >
                  /yr
                </span>
              </div>
              <div
                style={{
                  fontSize: 11,
                  color: `${config.borderColor}cc`,
                  fontWeight: 700,
                  marginTop: 4,
                }}
              >
                Save {Math.round(yearlyDiscount)}%
              </div>
            </div>
          </div>
        </div>

        {/* Features list */}
        <div
          style={{
            display: "flex",
            flexDirection: "column",
            gap: 8,
            marginBottom: 20,
            position: "relative",
            zIndex: 2,
          }}
        >
          {config.features.map((feature, i) => (
            <div
              key={i}
              style={{
                display: "flex",
                gap: 10,
                fontSize: 13,
                color: "rgba(255,255,255,0.75)",
              }}
            >
              <span
                style={{
                  color: config.borderColor,
                  fontWeight: 800,
                  minWidth: 16,
                }}
              >
                ✓
              </span>
              <span>{feature}</span>
            </div>
          ))}
        </div>

        {/* Action button */}
        <button
          onClick={() => onSelect(tierKey)}
          disabled={isSelected || disabled}
          style={{
            width: "100%",
            padding: "12px 16px",
            borderRadius: 12,
            fontSize: 14,
            fontWeight: 700,
            cursor: isSelected || disabled ? "default" : "pointer",
            transition: "all 0.25s",
            position: "relative",
            zIndex: 2,
            background: isSelected ? "#111410" : "#171a14",
            color: config.borderColor,
            border: `1.5px solid ${config.borderColor}50`,
            textTransform: "uppercase",
            letterSpacing: "0.06em",
            opacity: isSelected ? 0.8 : 1,
            boxShadow: "none",
          }}
          onMouseEnter={(e) => {
            if (!isSelected && !disabled) {
              e.currentTarget.style.boxShadow = `inset 3px 0 0 ${config.borderColor}`;
              e.currentTarget.style.transform = "translateY(-2px)";
            }
          }}
          onMouseLeave={(e) => {
            if (!isSelected && !disabled) {
              e.currentTarget.style.boxShadow = "none";
              e.currentTarget.style.transform = "translateY(0)";
            }
          }}
        >
          {isSelected ? "✓ Current Plan" : "Select Plan"}
        </button>
      </div>
    </div>
  );
};

/**
 * BoostTierSelector — Main component (PRODUCTION-READY)
 * NO MOCK DATA — Uses real backend via parent component
 */
const BoostTierSelector = ({
  currentTier = "silver",
  onSelectTier = () => {},
  onUpgradeBillingClick = () => {},
  isLoading = false,
  disabled = false,
}) => {
  const handleSelectTier = (tier) => {
    if (tier === currentTier || disabled || isLoading) return;
    // Call parent handler - real backend integration happens in parent
    onSelectTier(tier);
  };

  return (
    <div
      style={{
        position: "relative",
        background: "#050605",
        backgroundImage: "url(\"data:image/svg+xml,%3Csvg xmlns='http://www.w3.org/2000/svg' width='32' height='32' viewBox='0 0 32 32'%3E%3Cpath d='M32 0H0V32' fill='none' stroke='%23ffffff' stroke-opacity='.035'/%3E%3C/svg%3E\")",
        borderRadius: 32,
        padding: 28,
        border: "1px solid #252925",
        boxShadow: "0 18px 48px rgba(0,0,0,0.55)",
        overflow: "hidden",
      }}
    >
      {/* Background decorative elements */}
      <div
        style={{
          position: "absolute",
          inset: 0,
          backgroundImage: "url(\"data:image/svg+xml,%3Csvg xmlns='http://www.w3.org/2000/svg' width='96' height='96' viewBox='0 0 96 96'%3E%3Cpath d='M48 4 92 48 48 92 4 48Z' fill='none' stroke='%23ffffff' stroke-opacity='.09'/%3E%3C/svg%3E\")",
          backgroundSize: 96,
          pointerEvents: "none",
          opacity: 0.18,
        }}
      />

      {/* Global styles for animations */}
      <style>{`
        @keyframes shimmerFlow {
          0% { background-position: -200% center; }
          50% { background-position: 100% center; }
          100% { background-position: -200% center; }
        }
        @keyframes tierCardEnter {
          0% { opacity: 0; transform: translateY(16px); }
          100% { opacity: 1; transform: translateY(0); }
        }
      `}</style>

      {/* Header */}
      <div
        style={{
          position: "relative",
          zIndex: 10,
          marginBottom: 40,
          textAlign: "center",
        }}
      >
        <div
          style={{
            display: "flex",
            alignItems: "center",
            justifyContent: "center",
            gap: 12,
            marginBottom: 16,
          }}
        >
          <Sparkles size={20} color="#bfe4ff" />
          <h2
            style={{
              fontSize: 29,
              fontWeight: 900,
              color: "rgba(255,255,255,0.95)",
              margin: 0,
            }}
          >
            Choose Your Tier
          </h2>
          <Sparkles size={20} color="#bfe4ff" />
        </div>
        <p
          style={{
            fontSize: 14,
            color: "rgba(255,255,255,0.6)",
            maxWidth: 500,
            margin: "0 auto",
            lineHeight: 1.6,
          }}
        >
          Unlock exclusive profile designs, animations, and customization options. Start with Silver
          and upgrade anytime.
        </p>
      </div>

      {/* Tier cards grid */}
      <div
        style={{
          display: "grid",
          gridTemplateColumns: "repeat(auto-fit, minmax(280px, 1fr))",
          gap: 16,
          position: "relative",
          zIndex: 8,
          marginBottom: 32,
        }}
      >
        {TIERS_ORDERED.map((tierKey, idx) => (
          <div
            key={tierKey}
            style={{
              animation: `tierCardEnter 0.6s ease-out ${idx * 0.1}s both`,
            }}
          >
            <TierCard
              tierKey={tierKey}
              isSelected={currentTier === tierKey}
              onSelect={handleSelectTier}
              disabled={disabled || isLoading}
            />
          </div>
        ))}
      </div>

      {/* Footer info */}
      <div
        style={{
          position: "relative",
          zIndex: 8,
          padding: 20,
          background: "#0b0d0b",
          borderRadius: 10,
          border: "1px solid #252925",
          textAlign: "center",
        }}
      >
        <p
          style={{
            fontSize: 12,
            color: "rgba(255,255,255,0.6)",
            margin: 0,
            lineHeight: 1.6,
          }}
        >
          All plans include full access to profile customization. Cancel anytime. Billed monthly or
          yearly.
          <br />
          <span style={{ color: "rgba(255,255,255,0.5)" }}>
            Your profile design persists across all tiers.
          </span>
        </p>
      </div>
    </div>
  );
};

export default BoostTierSelector;
