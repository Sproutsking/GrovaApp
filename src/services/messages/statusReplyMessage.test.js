import {
  createStatusReplyMessage,
  getStatusReplyPreview,
  parseStatusReplyMessage,
} from "./statusReplyMessage";

describe("status reply messages", () => {
  it("keeps the original status separate from the reply text", () => {
    const content = createStatusReplyMessage({
      id: "status-1",
      user_id: "user-1",
      profile: { username: "sprouts_king" },
      text: "The process",
    }, "The don't also forget this...");

    expect(parseStatusReplyMessage(content)).toEqual({
      author: "sprouts_king",
      text: "The process",
      mediaType: "text",
      replyText: "The don't also forget this...",
    });
    expect(getStatusReplyPreview(content)).toBe(
      "Status reply: The process — The don't also forget this...",
    );
  });

  it("supports existing status reply messages", () => {
    expect(parseStatusReplyMessage(
      "↩ Replied to @sprouts_king's status \"The process\":\n\nI agree",
    )).toEqual({
      author: "sprouts_king",
      text: "The process",
      mediaType: "text",
      replyText: "I agree",
    });
  });

  it("supports existing story replies without a separate reply body", () => {
    expect(parseStatusReplyMessage('↩ Replying to status: "The process"')).toEqual({
      author: "",
      text: "The process",
      mediaType: "text",
      replyText: "",
    });
  });

  it("does not interpret ordinary messages as status replies", () => {
    expect(parseStatusReplyMessage("Hello there")).toBeNull();
  });
});
