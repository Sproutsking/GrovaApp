import React from "react";
import { fireEvent, render, screen, waitFor } from "@testing-library/react";
import useNotificationFollowBack from "./useNotificationFollowBack";
import followService from "../../services/social/followService";

jest.mock("../../services/social/followService", () => ({
  __esModule: true,
  default: { followUser: jest.fn() },
}));

function FollowBackHarness() {
  const { state, follow, errorMessage } = useNotificationFollowBack("actor-id", "current-user-id");
  return (
    <div>
      <button onClick={follow} disabled={state === "loading" || state === "done"}>
        {state === "loading" ? "Following…" : state === "done" ? "Following" : state === "error" ? "Retry" : "Follow Back"}
      </button>
      {errorMessage && <span role="alert">{errorMessage}</span>}
    </div>
  );
}

describe("useNotificationFollowBack", () => {
  beforeEach(() => {
    jest.clearAllMocks();
  });

  it("completes only after the follow service confirms success", async () => {
    followService.followUser.mockResolvedValue({ success: true });
    render(<FollowBackHarness />);

    fireEvent.click(screen.getByRole("button", { name: "Follow Back" }));

    expect((await screen.findByRole("button", { name: "Following" })).disabled).toBe(true);
    expect(followService.followUser).toHaveBeenCalledWith("current-user-id", "actor-id");
  });

  it("shows a clear retry state when following fails", async () => {
    followService.followUser.mockResolvedValue({ success: false, error: "Insufficient EP" });
    render(<FollowBackHarness />);

    fireEvent.click(screen.getByRole("button", { name: "Follow Back" }));

    expect((await screen.findByRole("alert")).textContent).toContain("Following costs 2 EP");
    expect(screen.getByRole("button", { name: "Retry" }).disabled).toBe(false);
  });

  it("prevents a second follow request while one is in flight", async () => {
    let resolveFollow;
    followService.followUser.mockReturnValue(new Promise((resolve) => {
      resolveFollow = resolve;
    }));
    render(<FollowBackHarness />);

    const button = screen.getByRole("button", { name: "Follow Back" });
    fireEvent.click(button);
    fireEvent.click(button);

    await waitFor(() => expect(followService.followUser).toHaveBeenCalledTimes(1));
    resolveFollow({ success: true });
    expect((await screen.findByRole("button", { name: "Following" })).disabled).toBe(true);
  });
});
