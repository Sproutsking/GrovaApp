import { buildAmbient, buildAvatarBorder } from "./XeeviaBoostCard";
import { getTheme } from "../../services/boost/boostThemes";

test("Aether Crown uses restrained coronet detailing instead of petals", () => {
  const ambient = document.createElement("div");

  buildAmbient(ambient, "diamond", "bloom", false);

  expect(ambient.querySelectorAll(".amb-crown-ray")).toHaveLength(4);
  expect(ambient.querySelector(".amb-crown-arc")).not.toBeNull();
  expect(ambient.querySelector(".amb-bloom-petal")).toBeNull();
});

test("Prism Vault keeps its saved theme ID and uses a restrained avatar flourish", () => {
  const avatarBorder = document.createElement("div");

  buildAvatarBorder(avatarBorder, "diamond", "prism", false);

  expect(getTheme("diamond", "diamond-prism")).toMatchObject({
    id: "diamond-prism",
    name: "Prism Vault",
  });
  expect(avatarBorder.querySelectorAll(".amb-vault-glint")).toHaveLength(2);
  expect(avatarBorder.querySelector(".amb-vault-glint").style.animation).not.toContain("prismHue");
});

test("keeps the Brilliant Cut, Glacial Aurora, and Quantum looks from the references", () => {
  const ambient = document.createElement("div");

  buildAmbient(ambient, "diamond", "brilliant", false);
  expect(ambient.querySelectorAll(".amb-star")).toHaveLength(4);

  buildAmbient(ambient, "diamond", "shard", false);
  expect(ambient.querySelectorAll(".amb-frostglint")).toHaveLength(4);
  expect(ambient.querySelectorAll(".amb-facet-glint")).toHaveLength(6);

  buildAmbient(ambient, "diamond", "quantum", false);
  expect(ambient.querySelectorAll(".amb-quantumpulse")).toHaveLength(3);
});

test("restores existing Diamond scenes outside the two replacements", () => {
  const ambient = document.createElement("div");

  buildAmbient(ambient, "diamond", "void", false);

  expect(ambient.querySelector(".amb-void-spark")).not.toBeNull();
  expect(ambient.querySelector(".amb-singularity-ring")).toBeNull();
});
