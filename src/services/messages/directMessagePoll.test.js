import {
  createDirectMessagePollContent,
  getDirectMessagePollPreview,
  isDirectMessagePollContent,
  parseDirectMessagePoll,
} from "./directMessagePoll";

describe("direct message poll content", () => {
  it("round-trips Unicode questions and options in a message payload", () => {
    const content = createDirectMessagePollContent("Which emoji? 😀", ["❤️", "👍"]);

    expect(parseDirectMessagePoll(content)).toEqual({
      version: 1,
      question: "Which emoji? 😀",
      options: ["❤️", "👍"],
    });
    expect(getDirectMessagePollPreview(content)).toBe("📊 Poll: Which emoji? 😀");
  });

  it("rejects empty, duplicate, or out-of-range options", () => {
    expect(() => createDirectMessagePollContent("Pick", ["Yes", " yes "])).toThrow("must be unique");
    expect(() => createDirectMessagePollContent("Pick", ["Yes"])).toThrow("between 2 and 6");
    expect(() => createDirectMessagePollContent("Pick", ["Yes", ""])).toThrow("between 1 and 80");
  });

  it("does not interpret malformed poll messages as valid polls", () => {
    expect(parseDirectMessagePoll("__GROVA_DM_POLL_V1__:not-json")).toBeNull();
    expect(getDirectMessagePollPreview("__GROVA_DM_POLL_V1__:not-json")).toBe("📊 Poll");
  });

  it("renders polls saved with the earlier single-underscore prefix", () => {
    const content = `_GROVA_DM_POLL_V1_:{"version":1,"question":"Greatest player?","options":["Messi","Ronaldo"]}`;

    expect(isDirectMessagePollContent(content)).toBe(true);
    expect(parseDirectMessagePoll(content)).toEqual({
      version: 1,
      question: "Greatest player?",
      options: ["Messi", "Ronaldo"],
    });
    expect(getDirectMessagePollPreview(content)).toBe("📊 Poll: Greatest player?");
  });
});
