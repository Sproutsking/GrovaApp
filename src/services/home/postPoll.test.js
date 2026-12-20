import { createPostPollData, validatePostPollDraft } from "./postPoll";

describe("post poll data", () => {
  const validDraft = {
    question: "  Which feature next? ",
    options: [" Messages ", "Groups"],
    durationHours: 72,
    chargeEp: false,
    voteCostEP: 0,
  };

  it("normalizes the question and answers and calculates the selected duration", () => {
    const now = new Date("2025-01-01T00:00:00.000Z");

    expect(createPostPollData(validDraft, now)).toEqual({
      version: 1,
      question: "Which feature next?",
      options: ["Messages", "Groups"],
      vote_cost_ep: 0,
      ends_at: "2025-01-04T00:00:00.000Z",
    });
  });

  it("rejects incomplete or duplicate answers before publishing", () => {
    expect(validatePostPollDraft({ ...validDraft, options: ["Yes", " yes "] })).toEqual({
      valid: false,
      error: "Poll answer options must be unique.",
    });
    expect(validatePostPollDraft({ ...validDraft, options: ["Only one"] }).valid).toBe(false);
    expect(validatePostPollDraft({ ...validDraft, question: " " }).valid).toBe(false);
  });

  it("supports polls without an end date", () => {
    expect(createPostPollData({ ...validDraft, durationHours: null }).ends_at).toBeNull();
  });

  it("stores an optional, bounded whole-number EP price", () => {
    expect(createPostPollData({ ...validDraft, chargeEp: true, voteCostEP: 25 }).vote_cost_ep).toBe(25);
    expect(validatePostPollDraft({ ...validDraft, chargeEp: true, voteCostEP: 0 }).valid).toBe(false);
    expect(validatePostPollDraft({ ...validDraft, chargeEp: true, voteCostEP: 2.5 }).valid).toBe(false);
  });
});
