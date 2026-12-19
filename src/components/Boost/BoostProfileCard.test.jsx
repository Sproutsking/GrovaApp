import React from "react";
import "@testing-library/jest-dom";
import { render, screen } from "@testing-library/react";
import { buildAmbient, buildAvatarBorder, buildFx } from "./XeeviaBoostCard";
import BoostProfileCard from "./BoostProfileCard";
import { THEMES_BY_TIER } from "../../services/boost/boostThemes";

jest.mock("./XeeviaBoostCard", () => ({
  buildAmbient: jest.fn(),
  buildAvatarBorder: jest.fn(),
  buildFx: jest.fn(),
}));

beforeEach(() => {
  Object.defineProperty(window, "matchMedia", {
    configurable: true,
    value: () => ({
      matches: false,
      addEventListener: jest.fn(),
      removeEventListener: jest.fn(),
    }),
  });
});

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

test("gives every Diamond design a distinct solid preview surface", () => {
  expect(THEMES_BY_TIER.diamond).toHaveLength(8);
  const surfaces = THEMES_BY_TIER.diamond.map((theme) => theme.preview);
  expect(THEMES_BY_TIER.diamond.every((theme) => theme.preview === theme.card.background)).toBe(true);
  expect(surfaces.every((surface) => !/gradient/i.test(surface))).toBe(true);
  expect(new Set(surfaces).size).toBe(8);
});
