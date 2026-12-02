import React from "react";
import { MessageSquareQuote } from "lucide-react";
import { Head } from "../shared/PrototypeShared.jsx";

export function Remarks() {
  return (
    <>
      <Head t="Remarks" s="Record-linked statements will appear here when live remark storage is connected." />
      <div className="pn" style={{ textAlign: "center", padding: 30 }}>
        <MessageSquareQuote size={26} className="mu" />
        <h3 style={{ marginTop: 10 }}>No live remarks available</h3>
        <p className="sm mu">No sample remarks are shown. Creating or requesting remarks is not enabled in this workspace.</p>
      </div>
    </>
  );
}
