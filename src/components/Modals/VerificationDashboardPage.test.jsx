import React from "react";
import { fireEvent, render, screen, waitFor } from "@testing-library/react";
import "@testing-library/jest-dom";
import VerificationDashboardPage from "./VerificationDashboardPage";

describe("VerificationDashboardPage", () => {
  const dashboard = {
    profileSummary: { displayName: "Sprouts King" },
    sections: [{
      id: "bio",
      title: "Bio",
      subtitle: "Profile details",
      summary: "Profile details",
      items: [],
    }],
  };

  it("keeps XRC navigation out of the XRD overview and evidence pages", () => {
    const openXrc = jest.fn();
    render(
      <VerificationDashboardPage
        profile={{ fullName: "Sprouts King" }}
        dashboard={dashboard}
        onOpenXRC={openXrc}
        onBack={jest.fn()}
        onClose={jest.fn()}
      />,
    );

    expect(screen.getByRole("heading", { name: "Xeevia Record Dashboard (XRD)" })).toBeTruthy();
    expect(screen.queryByText("Xeevia proof layer")).toBeNull();
    expect(screen.queryByText(/A structured view of Sprouts King's identity/)).toBeNull();
    expect(screen.getByRole("heading", { name: "Sprouts King's bio" })).toBeTruthy();
    expect(screen.queryByRole("button", { name: /open xrc/i })).toBeNull();
    fireEvent.click(screen.getByRole("button", { name: /Sprouts King's bio/i }));
    expect(screen.getByRole("heading", { name: "Sprouts King's bio" })).toBeTruthy();
    expect(screen.queryByRole("button", { name: /open xrc/i })).toBeNull();
    expect(openXrc).not.toHaveBeenCalled();
  });

  it("shows owner engagement streams and opens external post previews", () => {
    render(
      <VerificationDashboardPage
        profile={{ fullName: "Sprouts King" }}
        dashboard={dashboard}
        isOwner
        engagement={{
          internal: [{ id: "event-1", label: "A post was liked", direction: "On your content", date: "Dec 1, 2026" }],
          external: [{
            id: "external-1",
            title: "Comment",
            provider: "Facebook",
            interaction: "comment",
            text: "A saved comment",
            date: "Dec 1, 2026",
            postUrl: "https://www.facebook.com/example/posts/123",
          }],
        }}
        onBack={jest.fn()}
        onClose={jest.fn()}
      />,
    );

    fireEvent.click(screen.getByRole("button", { name: /engagement/i }));
    expect(screen.getByRole("button", { name: /internal/i })).toBeTruthy();
    expect(screen.getByRole("button", { name: /external/i })).toBeTruthy();
    fireEvent.click(screen.getByRole("button", { name: /external/i }));
    expect(screen.getByText("A saved comment")).toBeTruthy();
    fireEvent.click(screen.getByRole("button", { name: /preview post/i }));
    expect(screen.getByTitle("Facebook post preview")).toHaveAttribute("src", expect.stringContaining("plugins/post.php"));
    expect(screen.getByRole("link", { name: /go to post/i })).toHaveAttribute(
      "href",
      "https://www.facebook.com/example/posts/123",
    );
  });

  it("offers compact owner visibility switches and persists a selected change", async () => {
    const onVisibilityChange = jest.fn().mockResolvedValue(undefined);
    render(
      <VerificationDashboardPage
        profile={{ fullName: "Sprouts King" }}
        dashboard={dashboard}
        isOwner
        visibilityItems={[{
          key: "record:1",
          kind: "record",
          title: "BSc Computer Science",
          category: "Education",
          isPublic: false,
        }]}
        onVisibilityChange={onVisibilityChange}
        onBack={jest.fn()}
        onClose={jest.fn()}
      />,
    );

    fireEvent.click(screen.getByRole("button", { name: "Manage XRD public" }));
    const toggle = screen.getByRole("switch", { name: "Show BSc Computer Science publicly" });
    expect(toggle).toHaveAttribute("aria-checked", "false");
    fireEvent.click(toggle);
    await waitFor(() => expect(onVisibilityChange).toHaveBeenCalledWith(
      expect.objectContaining({ key: "record:1", kind: "record" }),
      true,
    ));
  });
});
