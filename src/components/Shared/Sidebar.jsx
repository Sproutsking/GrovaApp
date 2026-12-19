// src/components/Shared/Sidebar.jsx
import React, { useState } from "react";
import { Home, Search, PlusSquare, Wallet, Users, LayoutGrid, UserCircle } from "lucide-react";
import Logo from "./Assets/Logo.png";
import ServicesModalRouter from "./ServicesModalRouter";
import ComingSoonModal from "./ComingSoonModal";

const navItems = [
  {
    id: "home",
    icon: Home,
    label: "Home",
    color: "var(--accent)",
    bg: "var(--accent-bg-soft)",
    glow: "var(--accent-shadow)",
  },
  {
    id: "search",
    icon: Search,
    label: "Explore",
    color: "var(--brand-info)",
    bg: "var(--brand-info-bg)",
    glow: "var(--brand-info-shadow)",
  },
  {
    id: "create",
    icon: PlusSquare,
    label: "Create",
    color: "var(--brand-warning)",
    bg: "var(--brand-warning-bg)",
    glow: "var(--brand-warning-shadow)",
  },
  {
    id: "community",
    icon: Users,
    label: "Community",
    color: "var(--brand-purple)",
    bg: "var(--brand-purple-bg)",
    glow: "var(--brand-purple-shadow)",
  },
  {
    id: "wallet",
    icon: Wallet,
    label: "Wallet",
    color: "var(--brand-success)",
    bg: "var(--brand-success-bg)",
    glow: "var(--brand-success-shadow)",
  },
  {
    id: "account",
    icon: UserCircle,
    label: "Account",
    color: "var(--brand-purple)",
    bg: "var(--brand-purple-bg)",
    glow: "var(--brand-purple-shadow)",
  },
  {
    id: "menu",
    icon: LayoutGrid,
    label: "Menu",
    color: "var(--text-secondary)",
    bg: "var(--surface-strong)",
    glow: "var(--surface-border)",
    isMenu: true,
  },
];

const Sidebar = ({
  activeTab,
  setActiveTab,
  sidebarOpen,
  setSidebarOpen,
  onSignOut,
  user,
  currentUser,
  xrcService,
  setActiveHomeTab,
  onOpenAdsCentre,
  onOpenCollections,
  onPrefetchCommunity,
  unreadCounts = {},
}) => {
  const [hoveredItem, setHoveredItem] = useState(null);
  const [showServices, setShowServices] = useState(false);
  const [comingSoonSocial, setComingSoonSocial] = useState(null);

  const openSocialLink = (url) => window.open(url, "_blank", "noopener,noreferrer");

  return (
    <>
      <div className="sidebar">

        {/* Ambient background */}
        <div className="ambient-bg">
          <div className="ambient-orb orb-1" />
          <div className="ambient-orb orb-2" />
          <div className="ambient-orb orb-3" />
        </div>

        <div className="glass-container">

          {/* Top accent bar */}
          <div className="top-accent-bar" />

          {/* Logo */}
          <div className="logo-section">
            <div className="logo-backdrop" />
            <div className="logo-ring-wrap">
              <svg className="logo-ring-svg" viewBox="0 0 64 64">
                <circle cx="32" cy="32" r="29" fill="none"
                  stroke="url(#ringGrad)" strokeWidth="1.5"
                  strokeDasharray="40 142" strokeLinecap="round" />
                <defs>
                  <linearGradient id="ringGrad" x1="0%" y1="0%" x2="100%" y2="100%">
                    <stop offset="0%"   stopColor="var(--accent)" stopOpacity="0" />
                    <stop offset="40%"  stopColor="var(--accent-strong)" stopOpacity="1" />
                    <stop offset="100%" stopColor="var(--accent)" stopOpacity="0" />
                  </linearGradient>
                </defs>
              </svg>
              <div className="logo-wrapper">
                <div className="logo-pulse" />
                <div className="logo-icon">
                  <img
                    src={Logo}
                    alt="Xeevia"
                    className="logo-image"
                    onError={(e) => {
                      e.target.style.display = "none";
                      e.target.parentElement.innerHTML =
                        '<span style="font-size:calc((26px) + 1px);font-weight:900;color:var(--accent-contrast);">X</span>';
                    }}
                  />
                </div>
              </div>
            </div>

            <div className="logo-text">
              <h1>XEEVIA</h1>
            </div>
          </div>

          {/* Nav */}
          <nav className="nav-container">
            {navItems.map((item, idx) => {
              const Icon     = item.icon;
              const isActive  = activeTab === item.id;
              const isHovered = hoveredItem === item.id;

              const iconColor = item.color;
              const iconBg    = item.bg;

              if (item.isMenu) {
                return (
                  <button
                    key={item.id}
                    onClick={() => setShowServices(true)}
                    onMouseEnter={() => setHoveredItem(item.id)}
                    onMouseLeave={() => setHoveredItem(null)}
                    className="nav-item"
                      style={{
                        animationDelay: `${idx * 0.05}s`,
                      "--item-color": item.color,
                        borderColor: isHovered ? "#484d52" : "#2f3336",
                      }}
                    aria-label="Open menu"
                  >
                    <div className={`item-glass${isHovered ? " item-glass-active" : ""}`}
                      style={isHovered ? { borderColor: `${item.color}30` } : {}} />
                    <div className="icon-container"
                      style={{ background: isHovered ? iconBg : item.bg, borderRadius: 7 }}>
                      <div className={`icon-halo${isHovered ? " icon-halo-visible" : ""}`}
                        style={{ background: `radial-gradient(circle, ${item.bg} 0%, transparent 70%)` }} />
                      <Icon size={15} strokeWidth={2} color={iconColor} />
                    </div>
                    <span className="item-label">
                      {item.label}
                    </span>
                    {isHovered && <div className="hover-shimmer" />}
                  </button>
                );
              }

              return (
                <button
                  key={item.id}
                  onClick={() => setActiveTab(item.id)}
                  onMouseEnter={() => setHoveredItem(item.id)}
                  onPointerEnter={() => {
                    if (item.id === "community") onPrefetchCommunity?.();
                  }}
                  onFocus={() => {
                    if (item.id === "community") onPrefetchCommunity?.();
                  }}
                  onMouseLeave={() => setHoveredItem(null)}
                  className={`nav-item${isActive ? " nav-item-active" : ""}`}
                  style={{
                    animationDelay: `${idx * 0.05}s`,
                    "--item-color": item.color,
                    borderColor: isActive
                      ? "#484d52"
                      : isHovered ? "#3d4246" : "#2f3336",
                    ...(isActive ? {
                      background: "#030303",
                      borderColor: "#484d52",
                      color: item.color,
                    } : {}),
                  }}
                >
                  <div className={`item-glass${isActive || isHovered ? " item-glass-active" : ""}`}
                    style={(isActive || isHovered) ? { borderColor: item.glow } : {}} />
                  {isActive && (
                    <>
                      <div className="active-beam"
                        style={{ background: `linear-gradient(180deg, ${item.bg}, ${item.bg})`, boxShadow: `0 0 8px ${item.glow}` }} />
                      <div className="active-glow"
                        style={{ background: `radial-gradient(ellipse at 0% 50%, ${item.bg} 0%, transparent 65%)` }} />
                      <div className="active-dot"
                        style={{ background: item.color, boxShadow: `0 0 6px ${item.glow}` }} />
                    </>
                  )}
                  <div className="icon-container"
                    style={{
                      background: isActive ? iconBg : isHovered ? item.bg : item.bg,
                      borderRadius: 7,
                      transition: "all 0.2s ease",
                      boxShadow: (isActive || isHovered) ? `0 0 10px ${item.glow}` : "none",
                    }}>
                    <div className={`icon-halo${isActive || isHovered ? " icon-halo-visible" : ""}`}
                      style={{ background: `radial-gradient(circle, ${item.bg} 0%, transparent 70%)` }} />
                    <Icon size={15} strokeWidth={isActive ? 2.5 : 2} color={iconColor} />
                  </div>
                  <span className="item-label">
                    {item.label}
                  </span>
                  {isHovered && !isActive && <div className="hover-shimmer" />}
                  {item.id !== "search" && item.id !== "create" && item.id !== "menu" && (unreadCounts[item.id] || 0) > 0 && (
                    <span className="nav-unread-badge">{unreadCounts[item.id] > 99 ? "99+" : unreadCounts[item.id]}</span>
                  )}
                </button>
              );
            })}
          </nav>

          {/* Footer */}
          <div className="footer-section">
            <div className="footer-glass" />
            <div className="social-grid">
              <h4 className="footer-title">follow us here 👇</h4>
              <div className="footer-content">
                <button type="button" className="social-item" aria-label="X" title="Follow Xeevia on X" onClick={() => openSocialLink("https://x.com/XeeviaGlobal")}>
                  <i className="fa-brands fa-x-twitter" aria-hidden="true" data-testid="social-icon-x" />
                </button>
                <button type="button" className="social-item" aria-label="Facebook" title="Facebook — coming soon" onClick={() => setComingSoonSocial("Facebook")}>
                  <i className="fa-brands fa-facebook-f" aria-hidden="true" data-testid="social-icon-facebook" />
                </button>
                <button type="button" className="social-item" aria-label="Discord" title="Join Xeevia on Discord" onClick={() => openSocialLink("https://discord.gg/y2Jcu9rTMS")}>
                  <i className="fa-brands fa-discord" aria-hidden="true" data-testid="social-icon-discord" />
                </button>
                <button type="button" className="social-item" aria-label="TikTok" title="TikTok — coming soon" onClick={() => setComingSoonSocial("TikTok")}>
                  <i className="fa-brands fa-tiktok" aria-hidden="true" data-testid="social-icon-tiktok" />
                </button>
              </div>
            </div>
          </div>

        </div>
      </div>

      {showServices && (
        <ServicesModalRouter
          onClose={() => setShowServices(false)}
          setActiveTab={(tab) => { setActiveTab(tab); setShowServices(false); }}
          setActiveHomeTab={(tab) => {
            if (typeof setActiveHomeTab === "function") setActiveHomeTab(tab);
            setShowServices(false);
          }}
          currentUser={currentUser || user}
          xrcService={xrcService}
          onOpenAdsCentre={onOpenAdsCentre}
          onOpenCollections={onOpenCollections}
        />
      )}
      {comingSoonSocial && (
        <ComingSoonModal
          title={`${comingSoonSocial} is coming soon`}
          description={`We’re preparing Xeevia’s official ${comingSoonSocial} presence.`}
          feature={`Follow us on ${comingSoonSocial} soon.`}
          onClose={() => setComingSoonSocial(null)}
        />
      )}

      <style jsx>{`
        @import url("https://fonts.googleapis.com/css2?family=Syne:wght@400..800&family=Manrope:wght@200..800&family=JetBrains+Mono:wght@400;600&display=swap");

        .sidebar {
          position: fixed;
          left: var(--app-frame-left, 0px);
          top: 56px;
          bottom: 0;
          width: var(--sidebar-w, 300px);
          overflow: hidden;
          background: #000;
          border-left: 0;
          border-right: 1px solid #2f3336;
          font-family: "Manrope", sans-serif;
          z-index: 50;
          box-shadow: none;
        }

        .ambient-bg {
          display: none;
        }
        .ambient-orb {
          position: absolute;
          border-radius: 50%;
          filter: blur(70px);
          opacity: 0.35;
          animation: orbFloat 20s ease-in-out infinite;
          pointer-events: none;
        }
        .orb-1 {
          width: 280px; height: 280px;
          background: radial-gradient(circle, var(--accent) 0%, transparent 70%);
          top: -120px; left: -100px;
        }
        .orb-2 {
          width: 220px; height: 220px;
          background: radial-gradient(circle, var(--accent-strong) 0%, transparent 70%);
          bottom: -80px; right: -70px;
          animation-delay: -7s;
        }
        .orb-3 {
          width: 180px; height: 180px;
          background: radial-gradient(circle, var(--accent-bg-strong) 0%, transparent 70%);
          top: 42%; left: 50%;
          transform: translate(-50%, -50%);
          animation-delay: -14s;
        }
        @keyframes orbFloat {
          0%, 100% { transform: translate(0, 0) scale(1); }
          33%       { transform: translate(28px, -28px) scale(1.08); }
          66%       { transform: translate(-18px, 18px) scale(0.92); }
        }

        .glass-container {
          position: relative;
          height: 100%;
          display: flex;
          flex-direction: column;
          background: #000;
          z-index: 1;
        }

        .top-accent-bar {
          height: 2px;
          background: var(--accent-gradient);
          flex-shrink: 0;
        }

        .nav-container {
          flex: 1;
          padding-top: 14px;
          overflow-y: auto;
        }

        .logo-section {
          position: relative;
          display: flex;
          align-items: center;
          gap: 12px;
          padding: 13px 14px 11px;
          border-bottom: 1px solid var(--surface-border);
          flex-shrink: 0;
          overflow: hidden;
          background: #000;
          box-shadow: none;
        }
        .logo-backdrop {
          position: absolute;
          inset: 0;
          background: transparent;
          border-bottom: 0;
          pointer-events: none;
        }
        .logo-ring-wrap {
          position: relative;
          width: 48px; height: 48px;
          flex-shrink: 0;
        }
        .logo-ring-svg {
          position: absolute;
          inset: -5px;
          width: calc(100% + 10px);
          height: calc(100% + 10px);
          animation: ringSpin 6s linear infinite;
          filter: drop-shadow(0 0 2px var(--accent-shadow));
        }
        @keyframes ringSpin { to { transform: rotate(360deg); } }
        .logo-wrapper {
          position: absolute;
          inset: 0;
          width: 48px; height: 48px;
        }
        .logo-pulse {
          position: absolute;
          inset: -6px;
          background: radial-gradient(circle, var(--accent-shadow), transparent 50%);
          border-radius: 50%;
          animation: logoPulse 3s ease-in-out infinite;
          pointer-events: none;
        }
        @keyframes logoPulse {
          0%, 100% { transform: scale(0.8); opacity: 0.3; }
          50%       { transform: scale(1.15); opacity: 0.68; }
        }
        .logo-icon {
          position: relative;
          width: 48px; height: 48px;
          border-radius: 50%;
          background: linear-gradient(135deg, var(--accent), var(--accent-strong));
          display: flex;
          align-items: center;
          justify-content: center;
          color: var(--accent-contrast);
          overflow: hidden;
          box-shadow: 0 0 0 1px color-mix(in srgb, var(--accent-border) 62%, transparent), 0 4px 14px color-mix(in srgb, var(--accent-shadow) 65%, transparent);
          border: 1px solid color-mix(in srgb, var(--accent-border-strong) 62%, transparent);
        }
        .logo-image {
          width: 100%; height: 100%;
          object-fit: cover;
          border-radius: 50%;
        }
        .logo-text h1 {
          font-family: "Syne", sans-serif;
          font-size: 22px;
          font-weight: 800;
          margin: 0;
          letter-spacing: 1.2px;
          color: #fff;
          line-height: 1;
        }

        .nav-section-label {
          display: flex;
          align-items: center;
          gap: 8px;
          padding: 10px 14px 6px;
          flex-shrink: 0;
        }
        .nav-label-line {
          flex: 1;
          height: 1px;
          background: linear-gradient(90deg, transparent, var(--accent-border));
        }
        .nav-label-line:last-child {
          background: linear-gradient(90deg, var(--accent-border), transparent);
        }
        .nav-label-text {
          font-size: calc((8.5px) + 1px);
          font-weight: 700;
          letter-spacing: 1.4px;
          color: var(--text-secondary);
          white-space: nowrap;
          font-family: "JetBrains Mono", monospace;
        }

        .nav-container {
          flex: 1;
          display: flex;
          flex-direction: column;
          gap: 5px;
          padding: 22px 10px 14px;
          overflow-y: auto;
        }
        .nav-container::-webkit-scrollbar { display: none; }

        .nav-item {
          position: relative;
          display: flex;
          align-items: center;
          gap: 11px;
          padding: 12px 13px;
          background: #030303;
          border: 1px solid #2f3336;
          border-radius: 12px;
          color: #fff;
          font-size: calc((14px) + 1px);
          font-weight: 700;
          cursor: pointer;
          overflow: hidden;
          box-shadow: inset 0 1px rgba(255,255,255,0.025);
          transition: all 0.22s cubic-bezier(0.4, 0, 0.2, 1);
          animation: itemSlide 0.5s cubic-bezier(0.4, 0, 0.2, 1) backwards;
          outline: none;
          text-align: left;
          font-family: "Manrope", sans-serif;
          flex-shrink: 0;
          margin-bottom: 0;
        }
        @keyframes itemSlide {
          from { opacity: 0; transform: translateX(-20px); }
        }
        .nav-item:hover:not(.nav-item-active) {
          border-color: #3d4246;
          background: #080808;
          transform: translateX(2px);
          box-shadow: inset 0 1px rgba(255,255,255,0.045), 0 0 0 1px rgba(47,51,54,0.35);
        }
        .nav-item-active { box-shadow: inset 0 1px rgba(255,255,255,0.05), 0 0 0 1px rgba(47,51,54,0.45); }
        .nav-item:focus-visible {
          border-color: #596168;
          box-shadow: 0 0 0 2px rgba(89,97,104,0.18);
          outline: none;
        }

        .item-glass {
          position: absolute;
          inset: 0;
          border-radius: 12px;
          opacity: 0;
          transition: opacity 0.3s;
          pointer-events: none;
        }
        .item-glass-active {
          opacity: 1;
          background: linear-gradient(105deg,
            var(--surface-highlight) 0%,
            var(--surface-highlight-strong) 60%,
            transparent 100%
          );
        }

        .active-beam {
          position: absolute;
          left: 0; top: 18%; bottom: 18%;
          width: 2.5px;
          border-radius: 0 3px 3px 0;
          animation: beamPulse 2.5s ease-in-out infinite;
          pointer-events: none;
        }
        @keyframes beamPulse {
          0%, 100% { opacity: 1; }
          50%       { opacity: 0.65; }
        }
        .active-glow {
          position: absolute;
          inset: 0;
          pointer-events: none;
        }
        .active-dot {
          position: absolute;
          right: 12px; top: 50%;
          transform: translateY(-50%);
          width: 5px; height: 5px;
          border-radius: 50%;
          animation: dotPulse 2s ease-in-out infinite;
          pointer-events: none;
        }
        @keyframes dotPulse {
          0%, 100% { transform: translateY(-50%) scale(1); opacity: 1; }
          50%       { transform: translateY(-50%) scale(0.55); opacity: 0.4; }
        }

        .icon-container {
          position: relative;
          display: flex;
          align-items: center;
          justify-content: center;
          width: 34px; height: 34px;
          border: 1px solid rgba(255,255,255,0.06);
          z-index: 2;
          flex-shrink: 0;
        }
        .icon-halo {
          position: absolute;
          inset: -9px;
          border-radius: 50%;
          opacity: 0;
          transition: opacity 0.3s;
          pointer-events: none;
        }
        .icon-halo-visible {
          opacity: 1;
          animation: haloExpand 2.2s ease-in-out infinite;
        }
        @keyframes haloExpand {
          0%, 100% { transform: scale(0.8); }
          50%       { transform: scale(1.15); }
        }

        .item-label { position: relative; z-index: 2; color: #fff; font-weight: 700; transition: color 0.2s ease; }

        .hover-shimmer {
          position: absolute;
          top: 0; left: -100%; width: 100%; height: 100%;
          background: linear-gradient(90deg, transparent, var(--surface-highlight-strong), transparent);
          animation: shimmer 1.1s ease-in-out;
          pointer-events: none;
        }
        @keyframes shimmer { to { left: 100%; } }

        .footer-section {
          position: relative;
          padding: 10px 8px 12px;
          border-top: 1px solid var(--surface-border);
          background: #000;
          box-shadow: none;
          flex-shrink: 0;
          overflow: hidden;
        }
        .footer-glass {
          position: absolute;
          inset: 0;
          background: transparent;
          pointer-events: none;
        }
        .social-grid {
          position: relative;
          z-index: 1;
          display: flex;
          flex-direction: column;
          align-items: center;
          gap: 8px;
        }
        .footer-title {
          background: var(--surface);
          padding: 3px 10px;
          border-radius: 10px;
          border: 1px solid var(--surface-border);
          font-size: calc((11px) + 1px);
          font-weight: 600;
          color: var(--text-secondary);
          margin: 0;
          font-family: "Manrope", sans-serif;
        }
        .footer-content { display: flex; gap: 5px; }
        .social-item {
          width: 38px; height: 38px;
          border-radius: 10px;
          background: var(--surface);
          border: 1px solid var(--surface-border);
          display: flex;
          align-items: center;
          justify-content: center;
          color: var(--text-secondary);
          font-size: calc((16px) + 1px);
          cursor: pointer;
          transition: all 0.25s cubic-bezier(0.34, 1.1, 0.64, 1);
        }
        .social-item:hover {
          background: var(--accent-bg-soft);
          border-color: var(--accent-border);
          color: var(--accent);
          transform: translateY(-3px) scale(1.05);
          box-shadow: 0 6px 16px var(--accent-shadow);
        }

        @media (min-width: 769px) and (max-width: 800px) {
          .sidebar .logo-section {
            flex-direction: column;
            justify-content: center;
            gap: 6px;
            padding: 10px 4px;
          }
          .sidebar .logo-text { display: none; }
          .sidebar .nav-container { padding: 10px 4px; gap: 6px; }
          .sidebar .nav-item {
            flex-direction: column;
            justify-content: center;
            gap: 4px;
            min-height: 58px;
            padding: 6px 2px;
            text-align: center;
            font-size: 10px;
          }
          .sidebar .item-label { font-size: 10px; line-height: 1.1; }
          .sidebar .active-dot { right: 2px; top: 2px; }
          .sidebar .nav-unread-badge { position: absolute; top: 2px; right: 2px; }
          .sidebar .footer-section { display: none; }
        }
      `}</style>
    </>
  );
};

export default Sidebar;