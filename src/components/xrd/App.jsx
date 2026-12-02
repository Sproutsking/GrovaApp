import React from "react";
import "./styles/xeevia-xrd.css";
import { useState } from "react";
import { ProfilePage } from "./profile/ProfilePage.jsx";
import { XrdApp } from "./XrdApp.jsx";

export default function App({ profile, publicSnapshot, notice = "", xrdRecordId, initialSection = "Overview", initialView = "profile", isOwner = true, onClose }) {
  const [view, setView] = useState(initialView);
  const [sec, setSec] = useState(initialSection);
  const [mode, setMode] = useState(isOwner ? "owner" : "public");
  const open = (s = "Overview") => { setSec(s); setView("xrd"); window.scrollTo(0, 0); };
  const close = () => {
    if (onClose) onClose();
    else setView("profile");
  };
  return (
    <div className="xv">
      {view === "profile" ? <ProfilePage profile={profile} isOwner={isOwner} open={open} /> : <XrdApp profile={profile} publicSnapshot={publicSnapshot} notice={notice} xrdRecordId={xrdRecordId} isOwner={isOwner} mode={mode} setMode={setMode} init={sec} close={close} />}
    </div>
  );
}
