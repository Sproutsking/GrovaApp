import { buildAmbient, buildAvatarBorder } from "./XeeviaBoostCard";

test("Aether Crown uses restrained coronet detailing instead of petals", () => {
  const ambient = document.createElement("div");

  buildAmbient(ambient, "diamond", "bloom", false);

  expect(ambient.querySelectorAll(".amb-crown-ray")).toHaveLength(4);
  expect(ambient.querySelector(".amb-crown-arc")).not.toBeNull();
  expect(ambient.querySelector(".amb-bloom-petal")).toBeNull();
});

test("Liquid Mercury uses chrome glints instead of falling droplets", () => {
  const ambient = document.createElement("div");

  buildAmbient(ambient, "silver", "mercury", false);

  expect(ambient.querySelector(".amb-mercury-sheen")).not.toBeNull();
  expect(ambient.querySelectorAll(".amb-mercury-glint")).toHaveLength(4);
  expect(ambient.querySelector(".amb-droplet")).toBeNull();
});

test("Event Horizon uses orbital accents rather than a repeating lattice", () => {
  const ambient = document.createElement("div");
  const avatarBorder = document.createElement("div");

  buildAmbient(ambient, "diamond", "void", false);
  buildAvatarBorder(avatarBorder, "diamond", "void", false);

  expect(ambient.querySelector(".amb-singularity-ring")).not.toBeNull();
  expect(ambient.querySelector(".amb-singularity-orbit")).not.toBeNull();
  expect(ambient.querySelector(".amb-void-spark")).toBeNull();
  expect(avatarBorder.querySelector(".amb-singularity-point")).not.toBeNull();
});
