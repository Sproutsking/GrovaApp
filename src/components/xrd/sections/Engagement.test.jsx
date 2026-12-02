import React from "react";
import { fireEvent, render, screen } from "@testing-library/react";
import { facebookEmbedUrl } from "./Engagement";
import { Engagement } from "./Engagement";

test("keeps engagement data owner-only", () => {
  render(<Engagement
    own={false}
    internalEngagement={[{ id: "event-1", label: "A private comment event" }]}
  />);

  expect(screen.getByText("Engagement history is private to the profile owner.")).toBeTruthy();
  expect(screen.queryByText("A private comment event")).toBeNull();
});

test("separates internal events from external imports and links internal activity to Oracle", () => {
  const go = jest.fn();
  render(<Engagement
    own
    go={go}
    internalEngagement={[{
      id: "event-1",
      label: "A comment was added",
      direction: "On your content",
      date: "Oct 2, 2026",
    }]}
    sources={[{ id: "facebook-1", n: "Facebook", state: "Connected" }]}
  />);

  fireEvent.click(screen.getByRole("button", { name: "External: 0 records" }));
  expect(screen.getByText(/does not currently have a Facebook comment importer/i)).toBeTruthy();
  expect(screen.queryByText("A comment was added")).toBeNull();

  fireEvent.click(screen.getByRole("button", { name: "Engagement" }));
  fireEvent.click(screen.getByRole("button", { name: "Internal: 1 records" }));
  expect(screen.getByText("A comment was added")).toBeTruthy();
  fireEvent.click(screen.getByRole("button", { name: /Ask XRC Oracle/ }));
  expect(go).toHaveBeenCalledWith("XRC Oracle");
});

describe("Facebook post preview URL", () => {
  it("uses the official embed endpoint only for HTTPS Facebook URLs", () => {
    expect(facebookEmbedUrl("https://www.facebook.com/example/posts/123"))
      .toBe(`https://www.facebook.com/plugins/post.php?href=${encodeURIComponent("https://www.facebook.com/example/posts/123")}&show_text=true&width=500`);
    expect(facebookEmbedUrl("http://www.facebook.com/example/posts/123")).toBeNull();
    expect(facebookEmbedUrl("https://facebook.com.attacker.example/post/123")).toBeNull();
  });
});
