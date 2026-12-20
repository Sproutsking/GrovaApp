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

test("refreshes only the requested Diamond concepts while keeping saved theme IDs", () => {
  expect(THEMES_BY_TIER.diamond.map(({ id, name }) => [id, name])).toEqual([
    ["diamond-brilliant", "Brilliant Cut"],
    ["diamond-nebula", "Aether Crown"],
    ["diamond-shard", "Glacial Aurora"],
    ["diamond-prism", "Prism Vault"],
    ["diamond-void", "Void Lattice"],
    ["diamond-quantum", "Quantum Lattice"],
    ["diamond-bloom", "Celestial Bloom"],
    ["diamond-rift", "Obsidian Rift"],
  ]);
});

test.each(THEMES_BY_TIER.diamond)("uses gliding secondary accents for $name", (theme) => {
  const { buildAmbient: buildRealAmbient } = jest.requireActual("./XeeviaBoostCard");
  const container = document.createElement("div");
  buildRealAmbient(container, "diamond", theme.id.replace("diamond-", ""), false);

  // Imperative scene builders create decorative nodes outside React's render tree.
  // eslint-disable-next-line testing-library/no-node-access
  expect(container.querySelectorAll(".amb-diamond-mote")).toHaveLength(4);
  // eslint-disable-next-line testing-library/no-node-access
  expect(container.querySelector(".amb-shardbit, .amb-petal")).toBeNull();
});

test("keeps the Diamond gem-serpent signature animation", () => {
  const { buildFx: buildRealFx } = jest.requireActual("./XeeviaBoostCard");
  const originalRequestAnimationFrame = window.requestAnimationFrame;
  const originalCancelAnimationFrame = window.cancelAnimationFrame;
  window.requestAnimationFrame = jest.fn(() => 1);
  window.cancelAnimationFrame = jest.fn();
  const container = document.createElement("div");

  try {
    const cleanup = buildRealFx(container, "diamond", false);
    // eslint-disable-next-line testing-library/no-node-access
    expect(container.querySelectorAll(".fx-gem")).toHaveLength(12);
    // eslint-disable-next-line testing-library/no-node-access
    expect(container.querySelector(".fx-gem.head")).not.toBeNull();
    cleanup();
  } finally {
    if (originalRequestAnimationFrame) window.requestAnimationFrame = originalRequestAnimationFrame;
    else delete window.requestAnimationFrame;
    if (originalCancelAnimationFrame) window.cancelAnimationFrame = originalCancelAnimationFrame;
    else delete window.cancelAnimationFrame;
  }
});
