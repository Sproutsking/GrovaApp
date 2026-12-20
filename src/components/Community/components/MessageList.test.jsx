import React from "react";
import { fireEvent, render, screen, within } from "@testing-library/react";
import MessageList, { formatUnreadDividerLabel } from "./MessageList";
import { createDirectMessagePollContent } from "../../../services/messages/directMessagePoll";
import { createStatusReplyMessage } from "../../../services/messages/statusReplyMessage";

jest.mock("../../../services/shared/mediaUrlService", () => ({
  resolveAvatarUrl: jest.fn(() => null),
}));

jest.mock("../../Shared/LinkifiedText", () => {
  const ReactModule = require("react");
  return {
    __esModule: true,
    default: ({ children, previewOnly }) => previewOnly
      ? ReactModule.createElement("span", { className: "mock-link-preview" }, children)
      : ReactModule.createElement(ReactModule.Fragment, null, children),
    SharedContentMessage: ({ children }) => ReactModule.createElement(ReactModule.Fragment, null, children),
    getExternalUrls: (text = "") => String(text).match(/https?:\/\/[^\s]+/g) || [],
    parseSharedContent: () => null,
  };
});

jest.mock("./ReactionSystem", () => ({
  MessageReactionArea: ({ children, className = "", footerMeta }) => (
    <div className={`mra-wrapper ${className}`}>
      {children({ reactionRow: null })}
      {footerMeta}
    </div>
  ),
}));

jest.mock("../../Shared/BoostAvatarRing", () => () => null);
jest.mock("../../Shared/VerifiedBadges", () => ({
  VerifiedBadgeCircle: () => null,
}));
jest.mock("../verification/WelcomeMemberCard", () => ({
  __esModule: true,
  default: ({ initialMember }) => initialMember
    ? <span data-testid="welcome-initial-member">{initialMember.full_name}</span>
    : null,
  getWelcomeMemberId: (content = "") => String(content).match(/^\[\[welcome-member:([^\]]+)\]/)?.[1] || null,
}));
jest.mock("../communityMentions", () => ({
  COMMUNITY_MENTION_PATTERN: /$^/,
  resolveCommunityMention: () => null,
}));

const makeMessage = (overrides = {}) => ({
  id: "message-1",
  user_id: "friend",
  content: "Hello",
  created_at: "2026-11-05T10:00:00.000Z",
  user: { id: "friend", full_name: "Friend" },
  ...overrides,
});

const renderList = (messages, messageMode = "community", extraProps = {}) => render(
  <MessageList
    messages={messages}
    pendingMessages={[]}
    loading={false}
    userId="me"
    currentUser={{ id: "me", fullName: "Me" }}
    messagesEndRef={React.createRef()}
    messageMode={messageMode}
    {...extraProps}
  />,
);

describe("MessageList presentation", () => {
  it("uses the full-width direct-message layout without repeated profile identity", () => {
    const messages = [
      makeMessage(),
      makeMessage({ id: "message-2", user_id: "me", content: "Hi", user: { id: "me", full_name: "Me" } }),
    ];

    const { container } = renderList(messages, "direct");

    expect(container.querySelector(".direct-message-list")).toBeTruthy();
    expect(container.querySelectorAll(".msg-avatar")).toHaveLength(0);
    expect(container.querySelectorAll(".msg-avatar-spacer")).toHaveLength(0);
    expect(container.querySelectorAll(".msg-user-name")).toHaveLength(0);
  });

  it("uses a professional date and time label at the unread boundary", () => {
    const now = new Date();
    const timestamp = new Date(now.getFullYear(), now.getMonth(), now.getDate(), 1, 29).toISOString();
    const { getByRole } = renderList(
      [makeMessage({ created_at: timestamp })],
      "direct",
      { newMessageId: "message-1" },
    );

    expect(formatUnreadDividerLabel(timestamp, now)).toBe("TODAY · 1:29 AM");
    const separator = getByRole("separator");
    expect(separator.textContent).toContain("TODAY · 1:29 AM");
    expect(separator.getAttribute("aria-label")).toBe("Unread messages starting TODAY at 1:29 AM");
  });

  it("renders direct-message polls as interactive cards instead of serialized text", () => {
    const content = createDirectMessagePollContent(
      "Who is the greatest football player?",
      ["Messi", "Ronaldo"],
    );
    const { container } = renderList([
      makeMessage({ content, _optimistic: true }),
    ], "direct");

    expect(screen.getByRole("region", { name: "Chat poll" })).toBeTruthy();
    expect(screen.getByRole("heading", { name: "Who is the greatest football player?" })).toBeTruthy();
    expect(screen.getByRole("button", { name: /Messi/ })).toBeTruthy();
    expect(container.textContent).not.toContain("__GROVA_DM_POLL_V1__:");
  });

  it("renders older single-underscore polls in the same card", () => {
    const content = '_GROVA_DM_POLL_V1_:{"version":1,"question":"Greatest player?","options":["Messi","Ronaldo"]}';
    renderList([makeMessage({ content, _optimistic: true })], "direct");

    expect(screen.getByRole("region", { name: "Chat poll" })).toBeTruthy();
    expect(screen.getByRole("heading", { name: "Greatest player?" })).toBeTruthy();
  });

  it("renders status replies as dashed embeds above their reply text", () => {
    const content = createStatusReplyMessage({
      profile: { username: "sprouts_king", full_name: "Joy Kubwa", avatar_id: "avatar-1" },
      text: "The process",
    }, "I will not forget.");
    renderList([
      makeMessage({ content }),
    ], "direct");
    const statusReply = screen.getByRole("note", { name: "Reply to status by Joy Kubwa" });

    expect(within(statusReply).getByText("The process")).toBeTruthy();
    expect(within(statusReply).getByText("Joy Kubwa")).toBeTruthy();
    expect(within(statusReply).getByText("Story")).toBeTruthy();
    expect(screen.getByText("I will not forget.")).toBeTruthy();
  });

  it("allows persisted messages to be selected and reports the selected message", () => {
    const message = makeMessage();
    const onToggleMessageSelection = jest.fn();
    render(
      <MessageList
        messages={[message]}
        pendingMessages={[]}
        loading={false}
        userId="me"
        currentUser={{ id: "me", fullName: "Me" }}
        messagesEndRef={React.createRef()}
        selectionMode
        onToggleMessageSelection={onToggleMessageSelection}
      />,
    );

    fireEvent.click(screen.getByRole("button", { name: "Select message" }));

    expect(onToggleMessageSelection).toHaveBeenCalledWith(message);
  });

  it("renders outgoing delivery status with a scalable SVG check icon", () => {
    const { container } = render(
      <MessageList
        messages={[makeMessage({ user_id: "me", user: { id: "me", full_name: "Me" } })]}
        pendingMessages={[]}
        loading={false}
        userId="me"
        currentUser={{ id: "me", fullName: "Me" }}
        messagesEndRef={React.createRef()}
        messageMode="direct"
        getMessageStatus={() => "read"}
      />,
    );

    const status = container.querySelector(".dm-message-status");
    expect(status.getAttribute("aria-label")).toBe("Message read");
    expect(status.querySelector("svg")).toBeTruthy();
    expect(status.textContent).toBe("");
  });

  it("uses the shared solid outgoing-message color", () => {
    const { container } = renderList([
      makeMessage({ user_id: "me", user: { id: "me", full_name: "Me" } }),
    ], "direct");
    const styles = container.querySelector(".msg-list-wrapper style").textContent;

    expect(styles).toContain("--message-tail-fill: #144d37;");
    expect(styles).toContain("--message-tail-edge: rgba(20,77,55,.85);");
  });

  it("uses the input-panel black for incoming messages", () => {
    const { container } = renderList([makeMessage()], "direct");
    const styles = container.querySelector(".msg-list-wrapper style").textContent;

    expect(styles).toContain("--message-tail-fill: #111111;");
    expect(styles).toContain("--bubble-border: rgba(255,255,255,.12);");
  });

  it("uses the same incoming and outgoing colors for community messages", () => {
    const { container } = renderList([
      makeMessage(),
      makeMessage({ id: "message-2", user_id: "me", user: { id: "me", full_name: "Me" } }),
    ]);
    const styles = container.querySelector(".msg-list-wrapper style").textContent;

    expect(styles).toContain("--message-tail-fill: #111111;");
    expect(styles).toContain("--message-tail-fill: #144d37;");
  });

  it("renders audio attachments with an accessible waveform player", () => {
    renderList([
      makeMessage({
        attachments: [{
          type: "audio",
          url: "https://media.example.test/voice-note.m4a",
          duration: 12,
          waveform: [24, 80, 140],
        }],
      }),
    ]);

    expect(screen.getByRole("button", { name: "Play voice note" })).toBeTruthy();
    expect(screen.getByRole("slider", { name: "Voice note playback position" }).getAttribute("aria-valuetext")).toBe("0:00 of 0:12");
  });

  it("passes the welcome message author's profile directly to the welcome card", () => {
    const { getByTestId } = renderList([
      makeMessage({
        content: "[[welcome-member:friend]]",
        user: { id: "friend", full_name: "Welcome member" },
      }),
    ]);

    expect(getByTestId("welcome-initial-member").textContent).toBe("Welcome member");
  });

  it("keeps link previews inside the message bubble and labels shared GIFs as content", () => {
    const { container } = renderList([
      makeMessage({ content: "Check this https://media.giphy.com/media/example/giphy.gif" }),
    ], "direct");

    const preview = container.querySelector(".msg-external-preview");
    const bubble = container.querySelector(".msg-bubble");

    expect(preview).toBeTruthy();
    expect(bubble.contains(preview)).toBe(true);
    expect(container.querySelector(".mra-wrapper").classList.contains("has-external-preview")).toBe(true);
  });

  it("places community message tails at the top and direct-message tails at the bottom", () => {
    const community = renderList([makeMessage()], "community");
    expect(community.container.querySelector(".msg-bubble.has-tail").classList.contains("tail-top")).toBe(true);
    community.unmount();

    const direct = renderList([makeMessage()], "direct");
    expect(direct.container.querySelector(".msg-bubble.has-tail").classList.contains("tail-bottom")).toBe(true);
  });

  it("fits image attachments to the bubble with compact spacing in direct and community messages", () => {
    const message = makeMessage({
      content: "Image note",
      attachments: [{ type: "image", url: "https://example.test/photo.png" }],
    });
    const direct = renderList([message], "direct");
    const directBubble = direct.container.querySelector(".msg-bubble");

    expect(directBubble.classList.contains("has-attachments")).toBe(true);
    expect(directBubble.classList.contains("has-visual-attachments")).toBe(true);
    expect(directBubble.classList.contains("has-message-body")).toBe(true);
    expect(direct.container.querySelector(".mra-wrapper").classList.contains("has-visual-attachments")).toBe(true);
    expect(direct.container.querySelector(".msg-image-grid.single")).toBeTruthy();
    expect(direct.container.querySelector(".msg-image-item").getAttribute("aria-label")).toBe("Open image in full size");
    expect(direct.container.querySelector(".msg-list-wrapper style").textContent).toContain(
      ".msg-image-frame img { position:absolute; inset:0; display:block; width:100%; height:100%;",
    );
    expect(direct.container.querySelector(".msg-list-wrapper style").textContent).toContain(
      ".msg-list-wrapper .msg-item:not(.announcement) .mra-wrapper.has-visual-attachments { flex: 0 1 auto; width: min(320px, calc(100% - 40px));",
    );
    expect(direct.container.querySelector(".msg-list-wrapper style").textContent).not.toContain(
      ".msg-list-wrapper.direct-message-list .msg-item .mra-wrapper.has-visual-attachments",
    );
    direct.unmount();

    const community = renderList([message], "community");
    const communityBubble = community.container.querySelector(".msg-bubble");

    expect(communityBubble.classList.contains("has-attachments")).toBe(true);
    expect(communityBubble.classList.contains("has-visual-attachments")).toBe(true);
    expect(community.container.querySelector(".mra-wrapper").classList.contains("has-visual-attachments")).toBe(true);
    expect(community.container.querySelector(".msg-card-header")).toBeTruthy();
    expect(community.container.querySelector(".msg-image-grid.single")).toBeTruthy();
    expect(community.container.querySelector(".msg-list-wrapper style").textContent).toContain(
      ".msg-list-wrapper .msg-item:not(.announcement) .mra-wrapper.has-visual-attachments { flex: 0 1 auto; width: min(320px, calc(100% - 40px));",
    );
    expect(community.container.querySelector(".msg-list-wrapper style").textContent).toContain(
      ".msg-bubble.has-attachments .msg-card-header { padding-top: 1px; margin-bottom: 1px;",
    );
    expect(community.container.querySelector(".msg-list-wrapper style").textContent).toContain(
      ".msg-bubble.has-attachments .msg-footer { margin-top: 1px; }",
    );
  });

  it("adds the image-only header inset only to messages containing images without text", () => {
    const imageOnly = renderList([makeMessage({
      content: "attachment",
      attachments: [{ type: "image", url: "https://example.test/photo.png" }],
    })]);
    const imageBubble = imageOnly.container.querySelector(".msg-bubble");
    const imageStyles = imageOnly.container.querySelector(".msg-list-wrapper style").textContent;

    expect(imageBubble.classList.contains("has-image-only")).toBe(true);
    expect(imageStyles).toContain(".msg-bubble.has-image-only .msg-card-header { padding-left: 2px; }");
    imageOnly.unmount();

    const imageWithText = renderList([makeMessage({
      content: "Photo from today",
      attachments: [{ type: "image", url: "https://example.test/photo.png" }],
    })]);
    expect(imageWithText.container.querySelector(".msg-bubble").classList.contains("has-image-only")).toBe(false);
  });

  it("reduces standard, direct, and announcement message corner radii by 2px", () => {
    const { container } = renderList([makeMessage()]);
    const styles = container.querySelector(".msg-list-wrapper style").textContent;

    expect(styles).toContain("border-radius: 10px;");
    expect(styles).toContain("border-radius: 14px;");
    expect(styles).not.toContain("border-radius: 12px;");
    expect(styles).toContain(".msg-list-wrapper.direct-message-list .msg-bubble.them,\n        .msg-list-wrapper.direct-message-list .msg-bubble.me { border-radius: 10px; }");
  });

  it("keeps text-only message widths natural and applies the media width rule to video messages", () => {
    const textOnly = renderList([makeMessage({ content: "A long text-only message should retain its normal sizing." })]);
    expect(textOnly.container.querySelector(".mra-wrapper").classList.contains("has-visual-attachments")).toBe(false);
    textOnly.unmount();

    const video = renderList([makeMessage({
      content: "A longer description should wrap to the visual card width.",
      attachments: [{ type: "video", url: "https://example.test/clip.mp4" }],
    })]);
    expect(video.container.querySelector(".mra-wrapper").classList.contains("has-visual-attachments")).toBe(true);
    expect(video.container.querySelector(".msg-bubble").classList.contains("has-visual-attachments")).toBe(true);
  });

  it("uses a consistent responsive width for visual-attachment bubbles on mobile", () => {
    const { container } = renderList([
      makeMessage({
        content: "attachment",
        attachments: [{ type: "image", url: "https://example.test/portrait.png" }],
      }),
    ]);
    const styles = container.querySelector(".msg-list-wrapper style").textContent;

    expect(styles).toContain("@media (max-width: 768px)");
    expect(styles).toContain(
      ".msg-list-wrapper .msg-item:not(.announcement) .mra-wrapper.has-visual-attachments {\n            flex: 0 1 auto;\n            width: min(320px, calc(100% - 40px));\n            max-width: min(320px, calc(100% - 40px));",
    );
    expect(container.querySelector(".mra-wrapper.has-visual-attachments")).not.toBeNull();
    expect(container.querySelector(".mra-wrapper:not(.has-visual-attachments)")).toBeNull();
  });

  it("left-aligns outgoing message text without changing its right-side message layout", () => {
    const { container } = renderList([
      makeMessage({ id: "outgoing-text", user_id: "me", content: "Sent from my account" }),
    ]);

    const outgoingMessage = container.querySelector(".msg-item.me");
    const styles = container.querySelector(".msg-list-wrapper style").textContent;

    expect(outgoingMessage).not.toBeNull();
    expect(styles).toContain(".msg-item.me {");
    expect(styles).toContain(".msg-item.me:not(.announcement) .msg-content { text-align: left; }");
  });

  it("places the action menu before the sender name on outgoing community messages", () => {
    const { container } = renderList([
      makeMessage({ id: "outgoing-menu", user_id: "me", content: "Sent from my account" }),
    ]);
    const styles = container.querySelector(".msg-list-wrapper style").textContent;

    expect(styles).toContain(".msg-card-header.outgoing .msg-card-menu-btn { order:1; }");
    expect(styles).toContain(".msg-card-header.outgoing .msg-user-name { order:2; flex:0 1 auto; flex-direction:row; justify-content:flex-start; text-align:left; }");
    expect(styles).toContain(".msg-card-header { display:flex; align-items:center; justify-content:space-between; width:100%; min-width:0; min-height:18px; padding-top:1px; margin-bottom:1px; box-sizing:border-box; gap:12px; }");
  });

  it("hides outgoing community avatars on mobile and gives the bubble a balanced width", () => {
    const { container } = renderList([
      makeMessage({ id: "outgoing-mobile", user_id: "me", content: "Sent from my account" }),
    ]);
    const styles = container.querySelector(".msg-list-wrapper style").textContent;

    expect(container.querySelector(".msg-item.me .msg-avatar")).not.toBeNull();
    expect(styles).toContain(
      ".msg-list-wrapper:not(.direct-message-list) .msg-item.me:not(.announcement) .msg-avatar-spacer {\n            display: none;",
    );
    expect(styles).toContain(
      ".msg-list-wrapper:not(.direct-message-list) .msg-item.me:not(.announcement) .mra-wrapper {\n            max-width: min(88%, 520px);",
    );
  });

  it("lays out multi-image messages as balanced grids with a remaining-image count", () => {
    const attachments = Array.from({ length: 6 }, (_, index) => ({
      type: "image",
      url: `https://example.test/photo-${index + 1}.png`,
    }));
    const { container } = renderList([makeMessage({ attachments })], "direct");

    expect(container.querySelector(".msg-image-grid")).not.toBeNull();
    expect(container.querySelector(".msg-image-grid").classList.contains("three")).toBe(false);
    expect(container.querySelectorAll(".msg-image-item")).toHaveLength(4);
    expect(container.querySelector(".msg-image-more").textContent).toBe("+2");
    expect(container.querySelector(".msg-image-item[aria-label='Open image, and 2 more images']")).not.toBeNull();
  });

  it("navigates through images across messages in the full-size viewer", () => {
    renderList([
      makeMessage({
        id: "image-one",
        attachments: [{ type: "image", url: "https://example.test/photo-1.png" }],
      }),
      makeMessage({
        id: "image-two",
        attachments: [{ type: "image", url: "https://example.test/photo-2.png" }],
      }),
    ], "direct");

    fireEvent.click(screen.getAllByRole("button", { name: "Open image in full size" })[0]);
    const firstDialog = screen.getByRole("dialog", { name: "Message image 1 of 2" });
    expect(within(firstDialog).getByRole("img").getAttribute("src"))
      .toBe("https://example.test/photo-1.png");

    fireEvent.click(screen.getByRole("button", { name: "Next image" }));
    const secondDialog = screen.getByRole("dialog", { name: "Message image 2 of 2" });
    expect(within(secondDialog).getByRole("img").getAttribute("src"))
      .toBe("https://example.test/photo-2.png");
    expect(screen.getByText("2 / 2")).toBeTruthy();
  });

  it("uses a main image with two stacked images for three-image messages", () => {
    const attachments = Array.from({ length: 3 }, (_, index) => ({
      type: "image",
      url: `https://example.test/photo-${index + 1}.png`,
    }));
    const { container } = renderList([makeMessage({ attachments })], "direct");

    expect(container.querySelector(".msg-image-grid.three")).not.toBeNull();
    expect(container.querySelectorAll(".msg-image-item")).toHaveLength(3);
    expect(container.querySelector(".msg-list-wrapper style").textContent).toContain(
      ".msg-image-grid.three .msg-image-item:first-child { grid-row:span 2; }",
    );
  });

  it("shows sender identity at the start of a new or ten-minute-separated Community message cluster", () => {
    const first = makeMessage({ created_at: "2026-11-05T10:00:00.000Z" });
    const clustered = makeMessage({ id: "message-2", created_at: "2026-11-05T10:09:59.000Z" });
    const afterGap = makeMessage({ id: "message-3", created_at: "2026-11-05T10:20:01.000Z" });
    const { container } = renderList([first, clustered, afterGap], "community");

    expect(container.querySelectorAll(".msg-avatar")).toHaveLength(2);
    expect(container.querySelectorAll(".msg-user-name")).toHaveLength(2);
    expect(container.querySelectorAll(".msg-item.clustered")).toHaveLength(1);
    expect(container.querySelector(".msg-item.different-author-next").style.marginBottom).toBe("");
    expect(container.querySelector(".msg-list-wrapper style").textContent).toContain(
      ".msg-item.different-author-next { margin-bottom: 10px; }",
    );
  });

  it("shows the sender name for a new cluster when the message lacks its embedded user relation", () => {
    const message = makeMessage({ user: undefined });
    const { container } = render(
      <MessageList
        messages={[message]}
        pendingMessages={[]}
        loading={false}
        userId="me"
        currentUser={{ id: "me", fullName: "Me" }}
        communityMembers={[{ user_id: "friend", user: { id: "friend", full_name: "Friend from membership" } }]}
        messagesEndRef={React.createRef()}
        messageMode="community"
      />,
    );

    expect(screen.getByText("Friend from membership")).toBeTruthy();
    expect(screen.getByLabelText("View Friend from membership's profile")).toBeTruthy();
  });

  it("shows a media thumbnail and readable excerpt inside a reply preview", () => {
    const messages = [
      makeMessage({
        id: "original",
        content: "Here is the receipt",
        attachments: [{ type: "image", url: "https://example.test/receipt.png" }],
      }),
      makeMessage({
        id: "reply",
        user_id: "me",
        content: "Thanks",
        reply_to_id: "original",
        user: { id: "me", full_name: "Me" },
        created_at: "2026-11-05T10:01:00.000Z",
      }),
    ];

    renderList(messages, "direct");

    expect(screen.getByText("Replying to Friend")).toBeTruthy();
    expect(document.querySelector(".msg-reply-quote-preview strong").textContent).toBe("Here is the receipt");
    expect(document.querySelector(".msg-reply-quote-thumb").getAttribute("src")).toBe(
      "https://example.test/receipt.png",
    );
  });

  it("keeps sender avatars but shows the author label only once per same-sender cluster", () => {
    const messages = [
      makeMessage(),
      makeMessage({ id: "message-2", content: "One more", created_at: "2026-11-05T10:01:00.000Z" }),
    ];

    const { container } = renderList(messages);

    expect(container.querySelectorAll(".msg-avatar")).toHaveLength(1);
    expect(container.querySelectorAll(".msg-user-name")).toHaveLength(1);
    expect(container.querySelectorAll(".msg-item.clustered")).toHaveLength(1);
  });
});
