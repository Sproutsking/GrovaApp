import { oracle } from "./xrcService";

describe("XRC Oracle engagement answers", () => {
  const events = [
    { id: "event-1", label: "A comment was added", direction: "On your content", date: "Oct 2, 2026" },
  ];

  it("uses only the owner's internal engagement events and identifies their source", () => {
    expect(oracle("What internal engagement activity is available?", [], [], events, { isOwner: true })).toMatchObject({
      a: expect.stringContaining("1 internal XRC engagement event"),
      engagement: events,
      srcs: ["XERC"],
    });
  });

  it("does not return internal events through the public Oracle", () => {
    expect(oracle("Show engagement comments", [], [], events, { isOwner: false })).toMatchObject({
      a: "Internal engagement history is private and is not available in the public Oracle.",
      engagement: [],
      srcs: [],
    });
  });

  it("reports an empty owner lookup as an XERC query rather than implying no identities", () => {
    expect(oracle("What engagement activity is available?", [], [], [], { isOwner: true })).toMatchObject({
      a: expect.stringContaining("No internal XRC engagement events"),
      engagement: [],
      srcs: ["XERC"],
    });
  });
});
