// src/components/Shared/MobileBottomNav.jsx — v5
// Active state: clean bordered pill matching PayWave nav style
// No translateY lift — avoids top-edge rub
// Create entry point appears after normal interaction with the mobile shell.

import React, { useState, useEffect, useRef, useCallback } from "react";
import { Home, Search, LayoutGrid, Users, Wallet } from "lucide-react";
import ServicesModalRouter from "./ServicesModalRouter";

const NAV_ITEMS = [
  { id: "home", Icon: Home, label: "Home" },
  { id: "search", Icon: Search, label: "Explore" },
  { id: "menu", Icon: LayoutGrid, label: "Menu", isMenu: true },
  { id: "community", Icon: Users, label: "Community" },
  { id: "wallet", Icon: Wallet, label: "Wallet" },
];

const MobileBottomNav = ({ activeTab, activeHomeTab = "feed", setActiveTab, currentUser, xrcService, onOpenAdsCentre, onOpenCollections, unreadCounts = {} }) => {
  const [showServices, setShowServices] = useState(false);
  const [fabVisible, setFabVisible] = useState(true);
  const timerRef = useRef(null);
  const showCreateFab = activeTab === "home" && activeHomeTab === "feed";

  const hasEngagementInput = useCallback(() => {
    if (activeTab === "create") return true;
    return Boolean(document.querySelector([
      ".comm-msg-input-wrapper",
      ".chat-input-area",
      ".cv-input-root",
      ".msg-input-wrapper",
      ".comment-input-area",
      ".pfs-reply-composer",
      ".fspv-post-comments textarea",
    ].join(",")));
  }, [activeTab]);

  const triggerFab = useCallback(() => {
    if (!showCreateFab || hasEngagementInput()) {
      setFabVisible(false);
      clearTimeout(timerRef.current);
      return;
    }
    setFabVisible(true);
    clearTimeout(timerRef.current);
    timerRef.current = setTimeout(() => setFabVisible(false), 6000);
  }, [hasEngagementInput, showCreateFab]);

  useEffect(() => {
    const events = ["scroll", "touchstart", "touchmove", "mousemove", "wheel", "keydown", "pointerdown"];
    events.forEach((eventName) => window.addEventListener(eventName, triggerFab, { passive: true }));
    return () => {
      events.forEach((eventName) => window.removeEventListener(eventName, triggerFab));
      clearTimeout(timerRef.current);
    };
  }, [triggerFab]);

  useEffect(() => {
    const updateFabVisibility = () => {
      setFabVisible(showCreateFab && !hasEngagementInput());
    };
    updateFabVisibility();
    const observer = new MutationObserver(updateFabVisibility);
    observer.observe(document.body, {
      childList: true,
      subtree: true,
      attributes: true,
      attributeFilter: ["class", "style"],
    });
    return () => observer.disconnect();
  }, [hasEngagementInput, showCreateFab]);

  // DOM-based PayWave detection: watch body.paywave-open class
  // Instant hide when PayWave opens, smooth animate-in when it closes
  useEffect(() => {
    const nav = document.querySelector(".mbn");
    if (!nav) return;

    // Check current state and apply immediately
    const updateNavState = () => {
      const isPayWaveOpen = document.body.classList.contains("paywave-open");
      
      if (isPayWaveOpen) {
        // PayWave is active: instantly hide (no animation)
        nav.style.display = "none";
        nav.classList.remove("mbn-show");
      } else {
        // PayWave closed: show and let CSS animation handle entrance
        nav.style.display = "flex";
        // Trigger animation by adding class
        requestAnimationFrame(() => {
          nav.classList.add("mbn-show");
        });
      }
    };

    // Initialize based on current state
    updateNavState();

    // Watch for class changes on body (handles both app back and device back)
    const observer = new MutationObserver((mutations) => {
      mutations.forEach((mutation) => {
        if (mutation.type === "attributes" && mutation.attributeName === "class") {
          updateNavState();
        }
      });
    });

    observer.observe(document.body, {
      attributes: true,
      attributeFilter: ["class"],
    });

    return () => observer.disconnect();
  }, []);

  return (
    <>
      <style>{`
        /* ── Container ── */
        .mbn {
          position: fixed;
          bottom: 0; left: 0; right: 0;
          width: 100%;
          box-sizing: border-box;
          z-index: 100;
          background: #000;
          backdrop-filter: none;
          -webkit-backdrop-filter: none;
          padding: 6px max(4px, env(safe-area-inset-left, 0px)) calc(8px + var(--app-safe-bottom, env(safe-area-inset-bottom, 0px))) max(4px, env(safe-area-inset-right, 0px));
          border: 0;
          box-shadow: none;
          /* Controlled by DOM: display:none or display:flex */
          display: flex;
        }

        /* Animation: smooth entrance when PayWave closes */
        @keyframes mbnSlideIn {
          from {
            opacity: 0;
            transform: translateY(100%);
          }
          to {
            opacity: 1;
            transform: translateY(0);
          }
        }

        .mbn.mbn-show {
          animation: mbnSlideIn 0.28s cubic-bezier(0.34, 1.2, 0.64, 1) forwards;
        }

        /* ── Row ── */
        .mbn-row {
          display: flex;
          align-items: center;
          justify-content: space-between;
          width: 100%;
          min-width: 0;
          box-sizing: border-box;
          max-width: 600px;
          margin: 0 auto;
          padding: 0;
          gap: clamp(0px, 1vw, 4px);
        }

        /* ── Button shell ── */
        .mbn-btn {
          display: flex;
          flex-direction: column;
          align-items: center;
          background: transparent;
          border: none;
          cursor: pointer;
          flex: 1;
          min-width: 0;
          padding: 0;
          position: relative;
          -webkit-tap-highlight-color: transparent;
          outline: none;
        }

        /* ── Pill ── */
        .mbn-pill {
          display: flex;
          flex-direction: column;
          align-items: center;
          justify-content: center;
          gap: 3px;
          box-sizing: border-box;
          min-width: 0;
          padding: 6px clamp(2px, 1.5vw, 8px) 5px;
          border-radius: 12px;
          border: 1px solid transparent;
          width: 100%;
          transition:
            background 0.2s ease,
            border-color 0.2s ease,
            box-shadow 0.2s ease,
            color 0.2s ease;
          will-change: background, border-color;
        }

        /* ── ACTIVE pill — clean bordered, no lift ── */
        .mbn-btn.is-active .mbn-pill {
          background: var(--accent-bg-soft);
          border-color: var(--accent-border);
          box-shadow:
            0 2px 12px var(--accent-glow),
            inset 0 1px 0 var(--surface-highlight);
        }

        /* Press feedback */
        .mbn-btn:active .mbn-pill {
          transform: scale(0.93);
          transition: transform 0.08s ease;
        }

        /* ── Icon ── */
        .mbn-ico {
          display: flex;
          align-items: center;
          justify-content: center;
          color: var(--text-muted);
          transition: color 0.2s ease, filter 0.2s ease;
        }
        .mbn-btn.is-active .mbn-ico {
          color: var(--accent);
          filter: drop-shadow(0 0 6px var(--accent-shadow));
        }

        /* ── Label ── */
        .mbn-lbl {
          font-size: calc((9px) + 1px);
          font-weight: 700;
          letter-spacing: 0.3px;
          white-space: nowrap;
          line-height: 1;
          color: var(--text-muted);
          transition: color 0.2s ease;
        }
        .mbn-btn.is-active .mbn-lbl {
          color: var(--accent);
          text-shadow: 0 0 8px var(--accent-glow);
        }

        .mbn-badge {
          position: absolute;
          top: 1px;
          right: 9px;
          min-width: 15px;
          height: 15px;
          padding: 0 4px;
          border-radius: 999px;
          display: inline-flex;
          align-items: center;
          justify-content: center;
          background: rgba(100,116,139,.72);
          color: #e2e8f0;
          font: 800 8px/1 Arial, sans-serif;
          box-shadow: 0 0 0 2px rgba(5,7,6,.9);
        }
        .mbn-btn.is-active .mbn-badge {
          background: #ff3b5f;
          color: #fff;
          box-shadow: 0 0 0 2px rgba(5,7,6,.9), 0 0 12px rgba(255,59,95,.55);
        }

        /* ── Pulse dot ── */
        .mbn-dot {
          width: 3px;
          height: 3px;
          border-radius: 50%;
          background: var(--accent);
          box-shadow: 0 0 5px var(--accent-shadow-strong);
          animation: mbnDot 2s ease-in-out infinite;
          margin-top: 1px;
        }
        @keyframes mbnDot {
          0%,100% { transform: scale(1);   opacity: 0.7; }
          50%      { transform: scale(1.8); opacity: 1;   }
        }

        /* ── MENU button ── */
        .mbn-menu-pill {
          display: flex;
          flex-direction: column;
          align-items: center;
          justify-content: center;
          gap: 3px;
          box-sizing: border-box;
          min-width: 0;
          padding: 6px clamp(2px, 1.5vw, 8px) 5px;
          border-radius: 12px;
          border: 1px solid transparent;
          width: 100%;
          transition: background 0.2s ease, border-color 0.2s ease;
          cursor: pointer;
        }
        .mbn-menu-pill.open {
          background: var(--surface-highlight-strong);
          border-color: var(--surface-border);
        }
        .mbn-menu-btn:active .mbn-menu-pill {
          transform: scale(0.93);
          transition: transform 0.08s ease;
        }

        /* 2×2 grid icon */
        .mbn-grid {
          display: grid;
          grid-template-columns: 1fr 1fr;
          gap: 3.5px;
          width: 16px;
          height: 16px;
        }
        .mbn-grid span {
          border-radius: 2.5px;
          background: var(--text-muted);
          transition: background 0.2s ease, transform 0.2s ease;
        }
        .mbn-menu-pill.open .mbn-grid span { background: var(--text-secondary); }
        .mbn-menu-btn:hover .mbn-grid span:nth-child(1) { transform: scale(0.75); }
        .mbn-menu-btn:hover .mbn-grid span:nth-child(4) { transform: scale(0.75); }
        .mbn-menu-btn:hover .mbn-grid span:nth-child(2) { transform: scale(1.2);  }
        .mbn-menu-btn:hover .mbn-grid span:nth-child(3) { transform: scale(1.2);  }

        .mbn-menu-lbl {
          font-size: calc((9px) + 1px);
          font-weight: 700;
          color: var(--text-muted);
          letter-spacing: 0.3px;
          transition: color 0.2s ease;
        }
        .mbn-menu-pill.open .mbn-menu-lbl { color: var(--text-secondary); }

        /* ── FAB ── */
        .mbn-fab {
          position: fixed;
          bottom: calc(76px + env(safe-area-inset-bottom));
          right: 16px;
          z-index: 201;
          width: 50px;
          height: 50px;
          border-radius: 16px;
          background: var(--accent-gradient);
          border: none;
          color: var(--accent-contrast);
          display: flex;
          align-items: center;
          justify-content: center;
          cursor: pointer;
          box-shadow: 0 8px 28px var(--accent-shadow), 0 2px 8px var(--shadow-strong);
          opacity: 0;
          transform: scale(0.35) translateY(18px);
          transition:
            opacity 0.38s cubic-bezier(0.34,1.56,0.64,1),
            transform 0.38s cubic-bezier(0.34,1.56,0.64,1),
            box-shadow 0.2s;
          pointer-events: none;
          -webkit-tap-highlight-color: transparent;
          overflow: visible;
        }
        .mbn-fab.fab-show {
          opacity: 1;
          transform: scale(1) translateY(0);
          pointer-events: auto;
        }
        .mbn-fab:hover {
          transform: scale(1.1) translateY(-3px) !important;
          box-shadow: 0 14px 36px var(--accent-shadow-strong), 0 4px 12px var(--shadow-soft);
        }
        .mbn-fab:active { transform: scale(0.9) !important; }

        .mbn-fab-ring {
          position: absolute;
          inset: -6px;
          border-radius: 22px;
          border: 1.5px solid rgba(132,204,22,0.25);
          animation: mbnRing 2.8s ease-in-out infinite;
          pointer-events: none;
        }
        @keyframes mbnRing {
          0%,100% { opacity: 0.5; transform: scale(1);    }
          50%      { opacity: 0;   transform: scale(1.35); }
        }

        /* ── Compact screens ── */
        @media (max-width: 380px) {
          .mbn-row { gap: 0; }
          .mbn-pill, .mbn-menu-pill { padding: 6px 2px 5px; }
          .mbn-lbl, .mbn-menu-lbl { font-size: 8px; letter-spacing: 0; }
        }
      `}</style>

      {/* Bottom Navigation */}
      <nav className="mbn">
        <div className="mbn-row">
          {NAV_ITEMS.map(({ id, Icon, label, isMenu }) => {
              if (isMenu)
                return (
                  <button
                    key={id}
                    className="mbn-btn mbn-menu-btn"
                    onClick={() => setShowServices(true)}
                    aria-label="Services"
                  >
                    <div className={`mbn-menu-pill${showServices ? " open" : ""}`}>
                      <div className="mbn-grid">
                        <span />
                        <span />
                        <span />
                        <span />
                      </div>
                      <span className="mbn-menu-lbl">Menu</span>
                    </div>
                  </button>
                );

              const active = activeTab === id;
              return (
                <button
                  key={id}
                  className={`mbn-btn${active ? " is-active" : ""}`}
                  onClick={() => setActiveTab(id)}
                  aria-label={label}
                  aria-current={active ? "page" : undefined}
                >
                  <div className="mbn-pill">
                    <span className="mbn-ico">
                      <Icon
                        size={active ? 20 : 19}
                        strokeWidth={active ? 2.4 : 1.8}
                      />
                    </span>
                    <span className="mbn-lbl">{label}</span>
                    {(unreadCounts[id] || 0) > 0 && <span className="mbn-badge">{unreadCounts[id] > 99 ? "99+" : unreadCounts[id]}</span>}
                    {active && <span className="mbn-dot" />}
                  </div>
                </button>
              );
            })}
          </div>
        </nav>

        {/* FAB */}
        {showCreateFab && (
          <button
            className={`mbn-fab${fabVisible ? " fab-show" : ""}`}
            onClick={() => setActiveTab("create")}
            aria-label="Create"
          >
            <svg
              width="20"
              height="20"
              viewBox="0 0 24 24"
              fill="none"
              stroke="currentColor"
              strokeWidth="2.8"
              strokeLinecap="round"
              strokeLinejoin="round"
            >
              <line x1="12" y1="5" x2="12" y2="19" />
              <line x1="5" y1="12" x2="19" y2="12" />
            </svg>
            <span className="mbn-fab-ring" />
          </button>
        )}

      {showServices && (
        <ServicesModalRouter
          onClose={() => setShowServices(false)}
          setActiveTab={(tab) => {
            setActiveTab(tab);
            setShowServices(false);
          }}
          currentUser={currentUser}
          xrcService={xrcService}
          onOpenAdsCentre={onOpenAdsCentre}
          onOpenCollections={onOpenCollections}
        />
      )}
    </>
  );
};

export default MobileBottomNav;