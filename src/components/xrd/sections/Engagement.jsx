import React, { useState } from "react";
import {
  Activity, ArrowLeft, ArrowUpRight, Eye, Heart, MessageCircle, Share2,
  Sparkles, Users,
} from "lucide-react";
import { Head } from "../shared/PrototypeShared.jsx";

const iconFor = (interaction) => ({
  comment: MessageCircle,
  reply: MessageCircle,
  like: Heart,
  reaction: Heart,
  share: Share2,
  repost: Share2,
  mention: Users,
}[interaction] || Activity);

export const facebookEmbedUrl = (value) => {
  if (!value) return null;
  try {
    const url = new URL(value);
    if (url.protocol !== "https:" || !["www.facebook.com", "m.facebook.com", "facebook.com"].includes(url.hostname)) return null;
    return `https://www.facebook.com/plugins/post.php?href=${encodeURIComponent(url.href)}&show_text=true&width=500`;
  } catch {
    return null;
  }
};

function TrackerCard({ icon: Icon, title, description, count, onClick }) {
  return (
    <button className="tile" onClick={onClick} aria-label={`${title}: ${count} records`}>
      <span className="ti"><Icon size={20} /></span>
      <span className="fl">
        <b>{title}</b>
        <span className="sm mu" style={{ display: "block", marginTop: 3 }}>{description}</span>
      </span>
      <span className="chip g">{count}</span>
    </button>
  );
}

export function Engagement({
  own,
  internalEngagement = [],
  externalEngagement = [],
  sources = [],
  liveError = "",
  go,
}) {
  const [tracker, setTracker] = useState(null);
  const [previewId, setPreviewId] = useState(null);

  if (!own) {
    return <div className="sys sm" role="note">Engagement history is private to the profile owner.</div>;
  }

  const socialSources = sources.filter((source) => (
    ["Facebook", "Instagram", "X", "LinkedIn", "YouTube"].includes(source.n)
  ));
  const facebookConnected = socialSources.some((source) => source.n === "Facebook" && source.state === "Connected");

  return (
    <>
      <Head
        t="Engagement"
        s="A private view of activity XRC records internally and external engagement evidence that has actually been imported."
      />
      {!tracker ? (
        <section className="col" aria-label="Engagement trackers">
          <div className="nd t-bl">
            <div className="ndi"><Activity size={20} /></div>
            <div>
              <div className="ndt mono">ENGAGEMENT · OWNER VIEW</div>
              <div className="sm mu" style={{ marginTop: 4 }}>Choose a stream. Internal platform events and external provider evidence stay distinct.</div>
            </div>
          </div>
          <div className="g2">
            <TrackerCard
              icon={Activity}
              title="Internal"
              description="XRC engagement events recorded on Xeevia."
              count={internalEngagement.length}
              onClick={() => setTracker("internal")}
            />
            <TrackerCard
              icon={Eye}
              title="External"
              description="Imported social activity, where available and permitted."
              count={externalEngagement.length}
              onClick={() => setTracker("external")}
            />
          </div>
          <div className="pn bg-dots sm mu">
            A connected social account is not proof that its comments or engagement history have been imported. This page only displays stored, owner-scoped records.
          </div>
        </section>
      ) : (
        <section className="col" aria-label={`${tracker} engagement`}>
          <div className="hrow">
            <button className="btn s" onClick={() => { setTracker(null); setPreviewId(null); }}>
              <ArrowLeft size={14} /> Engagement
            </button>
            <h3>{tracker === "internal" ? "Internal engagement" : "External engagement"}</h3>
          </div>

          {tracker === "internal" ? (
            <>
              <div className="g3">
                <div className="stat"><b>{internalEngagement.length}</b><span className="xs mu">XERC EVENTS</span></div>
                <div className="stat"><b>{internalEngagement.filter((event) => event.direction !== "By you").length}</b><span className="xs mu">RECEIVED</span></div>
                <div className="stat"><b>{internalEngagement.filter((event) => event.direction === "By you").length}</b><span className="xs mu">BY YOU</span></div>
              </div>
              <div className="sys sm">
                These are internal XRC event records, not imported social comments. Comment text is not stored in these event payloads, and an event records an interaction—it does not independently prove a person’s intent or identity.
              </div>
              <p className="xs mu">The view loads up to the 500 most recent XERC records visible to this profile; counts here are not lifetime totals.</p>
              {internalEngagement.length ? (
                <div className="pn">
                  <h3>Event chain</h3>
                  <div className="chain">
                    {internalEngagement.map((event) => (
                      <div key={event.id}>
                        <div className="row" style={{ flexWrap: "wrap" }}>
                          <span className="b fl">{event.label}</span>
                          <span className="chip bl">{event.direction}</span>
                        </div>
                        <div className="xs mu mono" style={{ marginTop: 4 }}>{event.date} · XERC</div>
                      </div>
                    ))}
                  </div>
                </div>
              ) : (
                <div className="pn bg-dots sm mu" role="status">
                  {liveError.includes("Internal engagement")
                    ? "XRC engagement records could not be loaded. See the data warning above and try again later."
                    : "No internal engagement events are available for this profile yet."}
                </div>
              )}
              <button className="btn" onClick={() => go("XRC Oracle")}>
                <Sparkles size={14} /> Ask XRC Oracle about internal engagement
              </button>
              <p className="xs mu">Oracle can summarize these captured event records. It cannot infer unrecorded activity or retrieve external comments.</p>
            </>
          ) : (
            <>
              <p className="xs mu">External items come from the most recent evidence records already stored for this profile. Connecting a provider does not trigger an import.</p>
              {socialSources.length > 0 && (
                <div className="pn">
                  <h3>Connected social sources</h3>
                  <div className="row" style={{ flexWrap: "wrap" }}>
                    {socialSources.map((source) => <span className="chip" key={source.id}>{source.n} · {source.state}</span>)}
                  </div>
                </div>
              )}
              {facebookConnected && (
                <div className="sys sm">
                  Facebook is connected, but XRC does not currently have a Facebook comment importer. No Facebook comments are shown unless an approved connector imports them as evidence.
                </div>
              )}
              {externalEngagement.length ? (
                <div className="col">
                  {externalEngagement.map((item) => {
                    const Icon = iconFor(item.interaction);
                    const isPreviewOpen = previewId === item.id;
                    const embedUrl = facebookEmbedUrl(item.postUrl);
                    return (
                      <article className="pn bg-dots" key={item.id}>
                        <div className="row" style={{ alignItems: "flex-start" }}>
                          <span className="ico"><Icon size={17} /></span>
                          <div className="fl">
                            <div className="row" style={{ flexWrap: "wrap" }}>
                              <b>{item.title}</b><span className="chip bl">{item.provider}</span>
                            </div>
                            <div className="xs mu" style={{ marginTop: 3 }}>{item.date} · Imported evidence</div>
                          </div>
                        </div>
                        {item.text && <blockquote>{item.text}</blockquote>}
                        <div className="row" style={{ flexWrap: "wrap" }}>
                          {item.postUrl && (
                            <>
                              <button className="btn s" onClick={() => setPreviewId(isPreviewOpen ? null : item.id)}>
                                <Eye size={13} /> {isPreviewOpen ? "Close preview" : "Preview post"}
                              </button>
                              <a className="btn s" href={item.postUrl} target="_blank" rel="noopener noreferrer">
                                Go to post <ArrowUpRight size={13} />
                              </a>
                            </>
                          )}
                        </div>
                        {isPreviewOpen && (
                          <div className="pn" style={{ marginTop: 12, overflowX: "auto" }}>
                            <div className="xs mu" style={{ marginBottom: 8 }}>
                              Preview is loaded only after you select it. A provider may restrict embeds for private or unavailable posts.
                            </div>
                            {embedUrl
                              ? <iframe
                                title={`${item.provider} post preview`}
                                src={embedUrl}
                                loading="lazy"
                                referrerPolicy="strict-origin-when-cross-origin"
                                sandbox="allow-scripts allow-same-origin allow-popups"
                                style={{ width: "100%", maxWidth: 500, minHeight: 420, border: 0, background: "#050505" }}
                              />
                              : <div className="sm mu">An embedded preview is not available for this provider or post URL. Use “Go to post” to open the source.</div>}
                          </div>
                        )}
                      </article>
                    );
                  })}
                </div>
              ) : (
                <div className="pn bg-dots sm mu" role="status">
                  {liveError.includes("Evidence:")
                    ? "External engagement evidence could not be loaded. See the data warning above and try again later."
                    : "No external engagement evidence has been imported for this profile yet. XRC does not scrape comments from connected accounts."}
                </div>
              )}
            </>
          )}
        </section>
      )}
    </>
  );
}
