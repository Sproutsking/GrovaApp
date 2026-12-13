import React, { useState, useEffect } from "react";
import { X, HelpCircle, Sparkles, BookOpen, MessageCircle } from "lucide-react";
import HelpTab    from "./Support-tabs/HelpTab";
import FAQTab     from "./Support-tabs/FAQTab";
import ContactTab from "./Support-tabs/ContactTab";

const NAV_TABS = [
  { key: "help", Icon: BookOpen, label: "Help" },
  { key: "faq", Icon: HelpCircle, label: "FAQ" },
  { key: "contact", Icon: MessageCircle, label: "Contact" },
];

const SupportSidebar = ({ isOpen, onClose, isMobile, userId }) => {
  const [activeTab, setActiveTab] = useState("help");
  const [helpView,  setHelpView]  = useState("topics");

  useEffect(() => {
    if (isOpen) { setActiveTab("help"); setHelpView("topics"); }
  }, [isOpen]);

  if (!isOpen) return null;

  const handleNavigateToContact = () => setActiveTab("contact");

  const headerTitle =
    activeTab === "help"
      ? helpView === "article" ? "Article"
        : helpView === "topic" ? "Topic"
        : "Help & Support"
      : activeTab === "faq" ? "FAQ"
      : "Contact Support";

  return (
    <>
      <style>{`
        @keyframes ssSlideIn {
          from { transform: translateX(100%); opacity: 0; }
          to   { transform: translateX(0);    opacity: 1; }
        }
        @keyframes ssFadeIn { from { opacity: 0; } to { opacity: 1; } }
        .ss-overlay {
          position: fixed; inset: 0;
          border: 0; padding: 0;
          background: rgba(0,0,0,.42);
          z-index: 999;
          animation: ssFadeIn 0.22s ease;
        }
        .ss-sidebar {
          position: fixed; top: 0; right: 0;
          width: 100%; max-width: ${isMobile ? "100%" : "440px"};
          height: 100dvh;
          background: #000;
          border-left: 1px solid rgba(255,255,255,.1);
          box-shadow: -24px 0 64px rgba(0,0,0,.55);
          z-index: 1000;
          display: flex;
          flex-direction: column;
          animation: ssSlideIn .32s cubic-bezier(.22,1,.36,1);
          font-family: -apple-system, BlinkMacSystemFont, 'SF Pro Display', 'Segoe UI', sans-serif;
          overflow: hidden;
        }
        .ss-content {
          flex: 1;
          background: #000;
          overflow-y: auto;
          overscroll-behavior: contain;
          -webkit-overflow-scrolling: touch;
          scroll-behavior: smooth;
        }
        .ss-content::-webkit-scrollbar       { width: 3px; }
        .ss-content::-webkit-scrollbar-track { background: transparent; }
        .ss-content::-webkit-scrollbar-thumb { background: #363636; border-radius: 2px; }
        .ss-tab-btn {
          transition: all 0.18s cubic-bezier(.34,1.1,.64,1);
          position: relative; overflow: hidden;
        }
        .ss-tab-btn::after {
          content: ""; position: absolute; inset: 0;
          background: rgba(255,255,255,.035);
          opacity: 0; transition: opacity .18s;
        }
        .ss-tab-btn:hover::after { opacity: 1; }
        .ss-tab-btn:hover { transform: translateY(-1px); }
        .ss-tab-btn:active { transform: scale(.96); }
        .ss-close { transition: all .18s; }
        .ss-close:hover {
          background: rgba(239,68,68,.08) !important;
          border-color: rgba(239,68,68,.2) !important;
          color: #ef4444 !important;
          transform: rotate(90deg);
        }
      `}</style>

      <button type="button" className="ss-overlay" aria-label="Close support panel" onClick={onClose} />

      <div className="ss-sidebar" role="dialog" aria-modal="true" aria-label="Xeevia support">
        {/* Header */}
        <div style={{
          borderBottom: "1px solid rgba(255,255,255,.1)",
          background: "#000",
          flexShrink: 0,
        }}>
          <div style={{ display: "flex", alignItems: "center", gap: 12, padding: "calc(14px + env(safe-area-inset-top, 0px)) 18px 12px" }}>
            <div style={{
              width: 38, height: 38, borderRadius: 12, flexShrink: 0,
              background: "#0b1205",
              border: "1px solid rgba(163,230,53,.28)",
              display: "flex", alignItems: "center", justifyContent: "center",
              boxShadow: "0 0 22px rgba(132,204,22,.08)",
            }}>
              <HelpCircle size={19} color="#a3e635" strokeWidth={2} />
            </div>
            <div style={{ flex: 1, minWidth: 0 }}>
              <div style={{ fontSize: 17, fontWeight: 800, color: "#f5f5f5", lineHeight: 1.1, letterSpacing: "-.2px" }}>{headerTitle}</div>
              <div style={{ fontSize: 12, color: "#737373", marginTop: 4, display: "flex", alignItems: "center", gap: 5 }}>
                <Sparkles size={9} color="#84cc16" /> Xeevia Support Center
              </div>
            </div>
            <button type="button" onClick={onClose} className="ss-close" aria-label="Close support" style={{
              width: 36, height: 36, borderRadius: 10, flexShrink: 0,
              background: "#080808", border: "1px solid #252525",
              display: "flex", alignItems: "center", justifyContent: "center",
              cursor: "pointer", color: "#a3a3a3",
            }}>
              <X size={16} />
            </button>
          </div>

          <div style={{ display: "flex", gap: 8, padding: "0 18px 14px" }}>
            {NAV_TABS.map((tab) => {
              const isActive = activeTab === tab.key;
              const TabIcon = tab.Icon;
              return (
                <button key={tab.key} className="ss-tab-btn"
                  type="button"
                  aria-pressed={isActive}
                  onClick={() => { setActiveTab(tab.key); if (tab.key === "help") setHelpView("topics"); }}
                  style={{
                    flex: 1, minWidth: 0, padding: "10px 8px", borderRadius: 11,
                    border: `1px solid ${isActive ? "rgba(163,230,53,.36)" : "#222"}`,
                    background: isActive ? "#0b1205" : "#070707",
                    color: isActive ? "#bef264" : "#a3a3a3",
                    fontSize: 13, fontWeight: 700, cursor: "pointer",
                    display: "flex", alignItems: "center", justifyContent: "center", gap: 7,
                    boxShadow: isActive ? "0 0 20px rgba(132,204,22,.08)" : "none",
                  }}>
                  <TabIcon size={15} strokeWidth={2} />
                  {tab.label}
                </button>
              );
            })}
          </div>
        </div>

        <div className="ss-content">
          {activeTab === "help"     && <HelpTab    onNavigateToContact={handleNavigateToContact} onViewChange={setHelpView} />}
          {activeTab === "faq"      && <FAQTab     onNavigateToContact={handleNavigateToContact} />}
          {activeTab === "contact"  && <ContactTab userId={userId} />}
        </div>
      </div>
    </>
  );
};

export default SupportSidebar;