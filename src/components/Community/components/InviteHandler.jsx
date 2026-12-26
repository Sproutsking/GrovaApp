// components/Community/components/InviteHandler.jsx
// Fixed: auto-join + immediate navigation into community
import React, { useState, useEffect } from "react";
import { UserPlus, CheckCircle, X, AlertCircle, ArrowRight } from "lucide-react";
import { supabase } from "../../../services/config/supabase";
import communityService from "../../../services/community/communityService";

const InviteHandler = ({ inviteCode, userId, onSuccess, onError, onClose }) => {
  const [status, setStatus] = useState("loading");
  const [message, setMessage] = useState("Verifying invite…");
  const [communityName, setCommunityName] = useState("");
  const [communityId, setCommunityId] = useState(null);
  const [community, setCommunity] = useState(null);

  useEffect(() => {
    if (inviteCode && userId) handleInvite();
  }, [inviteCode, userId]);

  const handleInvite = async () => {
    try {
      setStatus("loading");
      setMessage("Joining community…");

      const community = await communityService.joinCommunityViaInvite(inviteCode, userId);

      setCommunityName(community.name);
      setCommunityId(community.id);
      setCommunity(community);
      setStatus("success");
      setMessage(`You're now a member of ${community.name}!`);

      // Auto-navigate after a short celebration delay
      setTimeout(() => {
        if (onSuccess) onSuccess(community.id);
      }, 1600);
    } catch (error) {
      const message = error?.message || "";
      const isAlreadyMember = /already\s+(a\s+)?member/i.test(message);

      if (isAlreadyMember) {
        try {
          const normalizedCode = inviteCode.trim().toUpperCase();
          const { data: inviteRow } = await supabase
            .from("community_invites")
            .select("community_id")
            .eq("code", normalizedCode)
            .maybeSingle();

          const destinationId = inviteRow?.community_id;
          const { data: existingCommunity } = destinationId
            ? await supabase.from("communities").select("*").eq("id", destinationId).maybeSingle()
            : { data: null };

          if (existingCommunity) {
            setCommunityName(existingCommunity.name);
            setCommunityId(existingCommunity.id);
            setCommunity(existingCommunity);
            setStatus("success");
            setMessage(`You're already a member of ${existingCommunity.name}.`);
            setTimeout(() => {
              if (onSuccess) onSuccess(existingCommunity.id);
            }, 900);
            return;
          }
        } catch {
          // fall through to the standard error state below.
        }
      }

      console.error("Invite handler error:", error);
      setStatus("error");
      setMessage(message || "Failed to join community");
    }
  };

  const handleGoNow = () => {
    if (communityId && onSuccess) onSuccess(communityId);
  };

  return (
    <>
      <div className="inv-overlay" onClick={status === "error" ? onClose : undefined}>
        <div className="inv-modal" onClick={(e) => e.stopPropagation()}>
          {status !== "loading" && (
            <button className="close-x" onClick={onClose}><X size={16} /></button>
          )}

          <div className="inv-body">
            {status === "loading" && (
              <>
                <div className="inv-spinner-wrap">
                  <div className="inv-spinner-ring" />
                  <div className="inv-spinner-icon"><UserPlus size={22} /></div>
                </div>
                <h3 className="inv-title">Joining Community</h3>
                <p className="inv-msg">{message}</p>
              </>
            )}

            {status === "success" && (
              <>
                <div className="invite-community-card" style={{ background: community?.banner_gradient || "linear-gradient(135deg,#667eea,#764ba2)" }}>
                  <div className="invite-community-image" style={{ border: community?.icon_border === "none" ? "none" : community?.icon_border === "lime" ? "2px solid rgba(156,255,0,.75)" : community?.icon_border === "dashed" ? "2px dashed rgba(156,255,0,.65)" : "1px solid rgba(255,255,255,.3)" }}>
                    {community?.icon?.startsWith("http") ? <img src={community.icon} alt="" /> : <span>{community?.icon || "🌟"}</span>}
                  </div>
                  <strong>{community?.name}</strong>
                  {community?.description && <small>{community.description}</small>}
                </div>
                <div className="inv-icon success">
                  <CheckCircle size={40} />
                </div>
                <h3 className="inv-title">Welcome!</h3>
                <p className="inv-msg">{message}</p>
                <p className="inv-sub">
                  Channel access follows the roles and permissions configured by this community.
                  Complete verification if it is required to unlock additional access.
                </p>
                <button className="go-btn" onClick={handleGoNow}>
                  Go to community <ArrowRight size={16} />
                </button>
              </>
            )}

            {status === "error" && (
              <>
                <div className="inv-icon error">
                  <AlertCircle size={40} />
                </div>
                <h3 className="inv-title">Could not join</h3>
                <p className="inv-msg">{message}</p>
                <div className="err-actions">
                  <button className="retry-btn" onClick={handleInvite}>Try Again</button>
                  <button className="dismiss-btn" onClick={onClose}>Close</button>
                </div>
              </>
            )}
          </div>
        </div>
      </div>

      <style>{`
        .inv-overlay {
          position:fixed; inset:0;
          background:rgba(0,0,0,.8); backdrop-filter:blur(10px);
          z-index:100000; display:flex; align-items:center; justify-content:center;
          padding:20px;
        }
        .inv-modal {
          width:100%; max-width:380px;
          background:#0c0c0c; border:1.5px solid rgba(156,255,0,.2);
          border-radius:20px; padding:32px 28px;
          position:relative;
          animation:modalIn .3s cubic-bezier(.4,0,.2,1);
          box-shadow:0 24px 64px rgba(0,0,0,.9), 0 0 0 1px rgba(156,255,0,.06);
        }
        @keyframes modalIn {
          from{opacity:0;transform:translateY(24px) scale(.96)}
          to  {opacity:1;transform:translateY(0)    scale(1)  }
        }
        .close-x {
          position:absolute; top:14px; right:14px;
          width:28px; height:28px; border-radius:7px;
          background:rgba(255,255,255,.06); border:none;
          color:#888; cursor:pointer;
          display:flex; align-items:center; justify-content:center;
          transition:all .2s;
        }
        .close-x:hover { background:rgba(255,100,100,.15); color:#ff6b6b; }

        .inv-body { text-align:center; }
        .invite-community-card{display:flex;flex-direction:column;align-items:center;gap:5px;padding:18px 14px;margin-bottom:18px;border-radius:14px;box-shadow:inset 0 -34px 40px rgba(0,0,0,.32),0 8px 22px rgba(0,0,0,.25);color:#fff}
        .invite-community-image{width:62px;height:62px;border-radius:16px;display:flex;align-items:center;justify-content:center;overflow:hidden;background:rgba(0,0,0,.36);font-size:calc((30px) + 1px);box-shadow:0 5px 16px rgba(0,0,0,.28)}
        .invite-community-image img{width:100%;height:100%;object-fit:cover}
        .invite-community-card strong{font-size:calc((15px) + 1px)}.invite-community-card small{max-width:280px;color:rgba(255,255,255,.72);font-size:calc((11px) + 1px);overflow:hidden;text-overflow:ellipsis;white-space:nowrap}

        /* Spinner */
        .inv-spinner-wrap {
          width:80px; height:80px; margin:0 auto 20px;
          position:relative; display:flex; align-items:center; justify-content:center;
        }
        .inv-spinner-ring {
          position:absolute; inset:0; border-radius:50%;
          border:3px solid rgba(156,255,0,.15);
          border-top-color:#9cff00;
          animation:spin 1s linear infinite;
        }
        .inv-spinner-icon { color:#9cff00; }
        @keyframes spin{to{transform:rotate(360deg)}}

        /* Icons */
        .inv-icon {
          width:80px; height:80px; border-radius:50%;
          margin:0 auto 20px;
          display:flex; align-items:center; justify-content:center;
        }
        .inv-icon.success {
          background:rgba(16,185,129,.15); color:#10b981;
          animation:pop .4s cubic-bezier(.4,0,.2,1);
        }
        .inv-icon.error {
          background:rgba(255,107,107,.15); color:#ff6b6b;
          animation:shake .4s;
        }
        @keyframes pop{
          0%{transform:scale(0)}50%{transform:scale(1.1)}100%{transform:scale(1)}
        }
        @keyframes shake{
          0%,100%{transform:translateX(0)}
          25%{transform:translateX(-8px)}75%{transform:translateX(8px)}
        }

        .inv-title { font-size:calc((22px) + 1px); font-weight:900; color:#fff; margin:0 0 8px; }
        .inv-msg   { font-size:calc((14px) + 1px); color:#999; line-height:1.5; margin:0 0 8px; }
        .inv-sub   { font-size:calc((12px) + 1px); color:#555; font-style:italic; margin:0 0 20px; }

        .go-btn {
          display:inline-flex; align-items:center; gap:7px;
          padding:12px 24px; border-radius:10px;
          background:linear-gradient(135deg,#9cff00,#667eea);
          border:none; color:#000; font-size:calc((14px) + 1px); font-weight:800;
          cursor:pointer; transition:all .25s;
          box-shadow:0 4px 16px rgba(156,255,0,.3);
        }
        .go-btn:hover { transform:translateY(-2px); box-shadow:0 8px 24px rgba(156,255,0,.45); }

        .err-actions { display:flex; flex-direction:row; gap:8px; margin-top:16px; }
        .retry-btn {
          padding:11px; border-radius:10px;
          background:rgba(18,18,18,.95); border:1.5px solid rgba(156,255,0,.35);
          color:#9cff00; font-size:calc((14px) + 1px); font-weight:700; cursor:pointer;
          transition:all .2s;
        }
        .retry-btn:hover { background:rgba(156,255,0,.1); }
        .dismiss-btn {
          padding:11px; border-radius:10px;
          background:transparent; border:1.5px solid rgba(42,42,42,.8);
          color:#666; font-size:calc((14px) + 1px); font-weight:700; cursor:pointer;
          transition:all .2s;
        }
        .dismiss-btn:hover { border-color:rgba(255,107,107,.4); color:#ff6b6b; }
      `}</style>
    </>
  );
};

export default InviteHandler;