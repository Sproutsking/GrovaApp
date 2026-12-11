import React from "react";
import { ShieldCheck } from "lucide-react";

export function ProfilePage({ profile, isOwner, open }) {
  const name = profile?.fullName || profile?.full_name || profile?.name || "Profile owner";
  const handle = profile?.username || profile?.handle || "";
  const bio = profile?.bio || "";
  const initial = name.trim().charAt(0).toUpperCase() || "?";

  return (
    <div className="pg">
      <main className="pn pfm" style={{ maxWidth: 760, margin: "40px auto", width: "100%" }}>
        <div className="row" style={{ alignItems: "flex-start", marginBottom: 20 }}>
          <div className="av pav">{initial}</div>
          <div className="fl">
            <h1 className="pname">{name}</h1>
            {handle && <div className="phandle">@{handle}</div>}
            {bio && <p className="pbio">{bio}</p>}
          </div>
        </div>
        <div className="pn">
          <div className="row">
            <ShieldCheck size={22} className="ac" />
            <div className="fl">
              <div className="b">Xeevia Record</div>
              <div className="sm mu">Open the live identity, Education, Portfolio, evidence, and provenance workspace.</div>
            </div>
            <button className="btn p" onClick={() => open("Overview")}>Open XRC</button>
          </div>
          <div className="xs mu" style={{ marginTop: 14 }}>
            {isOwner ? "Owner view" : "Public view"} · Only saved profile and XRD data is shown.
          </div>
        </div>
      </main>
    </div>
  );
}
