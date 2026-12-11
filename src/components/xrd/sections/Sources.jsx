import React from "react";
import { Head } from "../shared/PrototypeShared.jsx";
import { ArrowLeft, Link2 } from "lucide-react";
import { Sec, KV } from "./Records.jsx";
import { HEX } from "../data/xrdData.js";

const SOURCE_TONE = {
  Connected: "g",
  Verified: "g",
  Claimed: "o",
  Expired: "o",
  "Authorization revoked": "r",
  "Not connected": "",
};

export function Sources({ sel, go, back, sources = [], liveLoading = false, liveError = "" }) {
  const source = sources.find((item) => item.id === sel);
  if (source) {
    return (
      <div className="fsv" style={{ position: "static", padding: 0 }}>
        <div className="fsh">
          <button className="ib" onClick={back} aria-label="Back"><ArrowLeft size={16} /></button>
          <div className="fl">
            <div className="b tr" style={{ fontSize: 17 }}>{source.n}</div>
            <div className="xs mu">{source.type}</div>
          </div>
          <span className={`chip ${SOURCE_TONE[source.state] || ""}`}>{source.state}</span>
        </div>
        <Sec t="Saved connection" open>
          <KV v={[
            ["Account", source.acct],
            ["Connection method", source.auth],
            ["Saved evidence items for this provider", String(source.disc)],
            ["Last synchronization", source.sync],
          ]} />
        </Sec>
        {source.hist.length > 0 && <Sec t="Connection history" n={source.hist.length}>
          <div className="chain" style={{ marginTop: 6 }}>
            {source.hist.map(([date, event], index) => <div key={`${date}-${index}`}><div className="xs mu">{date}</div><div>{event}</div></div>)}
          </div>
        </Sec>}
        <button className="btn s" onClick={() => go("Identity")}><Link2 size={13} />View identity binding</button>
      </div>
    );
  }

  return (
    <>
      <Head t="Sources" s="Saved external account connections and evidence currently associated with them." />
      {!liveLoading && sources.length === 0 && !liveError && (
        <div className="pn" style={{ textAlign: "center", padding: 30 }}>
          <Link2 size={26} className="mu" />
          <h3 style={{ marginTop: 10 }}>No saved connections</h3>
          <p className="sm mu">Connect an account from Account → Identity. XRC will show it here after the connection is saved.</p>
        </div>
      )}
      <div className="col">
        {sources.map((item) => (
          <button
            key={item.id}
            className="rec rr"
            style={{ "--t": HEX[SOURCE_TONE[item.state]] || HEX[""] }}
            onClick={() => go("Sources", item.id)}
          >
            <div className="ico"><item.ic size={18} /></div>
            <div className="fl">
              <div className="b tr">{item.n}</div>
              <div className="xs mu tr">{item.acct} · {item.disc} saved evidence items for this provider</div>
            </div>
            <span className="rr-c"><span className={`chip ${SOURCE_TONE[item.state] || ""}`}>{item.state}</span></span>
          </button>
        ))}
      </div>
    </>
  );
}
