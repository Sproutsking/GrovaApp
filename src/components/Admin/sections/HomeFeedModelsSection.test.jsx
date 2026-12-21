import React from "react";
import { act, fireEvent, render, screen, waitFor } from "@testing-library/react";
import HomeFeedModelsSection from "./HomeFeedModelsSection";
import {
  getActiveHomeFeedModel,
  setActiveHomeFeedModel,
} from "../../../services/home/homeFeedModel";

jest.mock("../../../services/home/homeFeedModel", () => ({
  HOME_FEED_MODELS: [
    { id: "latest", name: "Latest First", description: "Chronological.", formula: "Newest first." },
    { id: "fresh_mix", name: "Fresh Mix", description: "Resurface content.", formula: "Seven then one." },
    { id: "interest", name: "Interest, Not Popularity", description: "Use interests.", formula: "By day." },
  ],
  getActiveHomeFeedModel: jest.fn(),
  setActiveHomeFeedModel: jest.fn(),
}));

describe("HomeFeedModelsSection", () => {
  beforeEach(() => {
    jest.clearAllMocks();
    getActiveHomeFeedModel.mockResolvedValue("fresh_mix");
    setActiveHomeFeedModel.mockImplementation(async (model) => model);
  });

  test("lets the CEO activate a feed model and reports the active selection", async () => {
    render(<HomeFeedModelsSection adminData={{ role: "ceo_owner" }} />);

    await act(async () => { await Promise.resolve(); });
    fireEvent.click(await screen.findByRole("button", { name: "Activate Latest First" }));
    await waitFor(() => expect(setActiveHomeFeedModel).toHaveBeenCalledWith("latest"));
    expect((await screen.findByRole("status")).textContent).toMatch(/Feed model saved/i);
  });

  test("renders no model controls for other admin roles", () => {
    const { container } = render(<HomeFeedModelsSection adminData={{ role: "super_admin" }} />);
    expect(container.textContent).toBe("");
    expect(getActiveHomeFeedModel).not.toHaveBeenCalled();
  });
});
