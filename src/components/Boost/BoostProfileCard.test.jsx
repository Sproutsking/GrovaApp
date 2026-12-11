import React from "react";
import "@testing-library/jest-dom";
import { render, screen } from "@testing-library/react";
import { buildAmbient, buildAvatarBorder, buildFx } from "./XeeviaBoostCard";
import BoostProfileCard from "./BoostProfileCard";

jest.mock("./XeeviaBoostCard", () => ({
  buildAmbient: jest.fn(),
  buildAvatarBorder: jest.fn(),
  buildFx: jest.fn(),
}));

test("renders profile content without themed card effects when subdued", () => {
  render(
    <BoostProfileCard tier="gold" subdued className="profile-card">
      <span>Profile header</span>
    </BoostProfileCard>
  );

  expect(screen.getByText("Profile header")).toBeInTheDocument();
  expect(buildAmbient).not.toHaveBeenCalled();
  expect(buildAvatarBorder).not.toHaveBeenCalled();
  expect(buildFx).not.toHaveBeenCalled();
});
