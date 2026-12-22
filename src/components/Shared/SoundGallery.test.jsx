import React from "react";
import "@testing-library/jest-dom";
import { fireEvent, render, screen } from "@testing-library/react";
import { supabase } from "../../services/config/supabase";
import {
  AddSoundButton,
  buildAudioUrlCandidates,
  resolveCatalogAudioUrl,
  SoundGalleryProvider,
} from "./SoundGallery";

jest.mock("../../services/config/supabase", () => ({
  supabase: {
    functions: {
      invoke: jest.fn(),
    },
    from: jest.fn(),
  },
}));

beforeEach(() => {
  supabase.functions.invoke.mockResolvedValue({
    data: {
      r2Configured: true,
      sounds: [{
        id: "r2:track-one.mp3",
        name: "Track One",
        url: "https://cdn.example/track.mp3",
        artworkUrl: "https://cdn.example/track.jpg",
        duration: null,
      }, {
        id: "catalog-track",
        name: "Unapproved database track",
        url: "https://cdn.example/unapproved.mp3",
      }],
    },
    error: null,
  });
  jest.spyOn(HTMLMediaElement.prototype, "pause").mockImplementation(() => {});
  jest.spyOn(HTMLMediaElement.prototype, "load").mockImplementation(() => {});
});

afterEach(() => {
  jest.restoreAllMocks();
});

describe("resolveCatalogAudioUrl", () => {
  it("falls back to the configured public base when the server catalog URL is empty", () => {
    expect(resolveCatalogAudioUrl({ name: "artist - track name", url: null }, "https://audio.example/library/"))
      .toBe("https://audio.example/library/artist%20-%20track%20name.mp3");
  });

  it("uses a storage path rather than the display name for public audio URLs", () => {
    expect(resolveCatalogAudioUrl({ name: "Display title", storage_path: "albums/live set/track.mp3" }, "https://audio.example"))
      .toBe("https://audio.example/albums/live%20set/track.mp3");
  });

  it("preserves a playable URL returned directly by the catalog", () => {
    expect(resolveCatalogAudioUrl({ name: "track", url: "https://cdn.example/track.ogg" }, "https://audio.example"))
      .toBe("https://cdn.example/track.ogg");
  });

  it("accepts legacy audio URL columns from the database catalog", () => {
    expect(resolveCatalogAudioUrl({
      name: "track",
      url: null,
      file_url: "https://cdn.example/track.mp3",
    })).toBe("https://cdn.example/track.mp3");
  });

  it("tries the exact R2 object key when the generated URL added an extension", () => {
    const candidates = buildAudioUrlCandidates({
      url: "https://cdn.example/sounds/filename%20exactly%20as%20in%20r2.mp3",
    });

    expect(candidates).toContain("https://cdn.example/sounds/filename%20exactly%20as%20in%20r2");
    expect(candidates[0]).toBe("https://cdn.example/sounds/filename%20exactly%20as%20in%20r2.mp3");
  });

  it("tries common audio extensions when the catalog URL is extensionless", () => {
    const candidates = buildAudioUrlCandidates({
      url: "https://cdn.example/sounds/filename",
    });

    expect(candidates).toContain("https://cdn.example/sounds/filename.mp3");
    expect(candidates).toContain("https://cdn.example/sounds/filename.m4a");
  });
});

it("shows tracks returned by the library without waiting for audio metadata probes", async () => {
  render(
    <SoundGalleryProvider>
      <AddSoundButton context="reel" />
    </SoundGalleryProvider>,
  );

  fireEvent.click(screen.getByRole("button", { name: /add sound/i }));

  expect(await screen.findByText("Track One")).toBeTruthy();
  expect(screen.getByText("All Sounds (1)")).toBeTruthy();
  expect(screen.queryByText("Unapproved database track")).toBeNull();
  expect(screen.queryByRole("button", { name: /Trending|Pop|Hip-Hop|R&B|Afrobeats|Electronic|Chill/ })).toBeNull();
  expect(screen.getByRole("img", { name: "Track One artwork" }).getAttribute("src")).toBe("https://cdn.example/track.jpg");
  const soundDialog = screen.getByRole("dialog", { name: "Sound Library" });
  expect(document.body).toContainElement(soundDialog);
});

it("plays and pauses a song preview from its artwork button", async () => {
  const play = jest.spyOn(HTMLMediaElement.prototype, "play").mockImplementation(() => Promise.resolve());
  render(
    <SoundGalleryProvider>
      <AddSoundButton context="reel" />
    </SoundGalleryProvider>,
  );

  fireEvent.click(screen.getByRole("button", { name: /add sound/i }));
  const preview = await screen.findByRole("button", { name: "Play preview of Track One" });
  fireEvent.click(preview);

  expect(play).toHaveBeenCalled();
  expect(await screen.findByRole("button", { name: "Pause preview of Track One" })).toBeTruthy();

  fireEvent.click(screen.getByRole("button", { name: "Pause preview of Track One" }));
  expect(screen.getByRole("button", { name: "Play preview of Track One" })).toBeTruthy();
});

it("explains when the R2 bucket is not connected", async () => {
  supabase.functions.invoke.mockResolvedValue({
    data: {
      r2Configured: false,
      sounds: [{
        id: "catalog-track",
        name: "Track One",
        url: "https://cdn.example/track.mp3",
      }],
    },
    error: null,
  });
  render(
    <SoundGalleryProvider>
      <AddSoundButton context="reel" />
    </SoundGalleryProvider>,
  );

  fireEvent.click(screen.getByRole("button", { name: /add sound/i }));

  expect(await screen.findByText(/R2 is not connected/i)).toBeTruthy();
  expect(screen.queryByText("Track One")).toBeNull();
});

it("does not fall back to unverified database tracks when the R2 function is unavailable", async () => {
  supabase.functions.invoke.mockResolvedValue({
    data: null,
    error: { message: "Function unavailable" },
  });
  render(
    <SoundGalleryProvider>
      <AddSoundButton context="reel" />
    </SoundGalleryProvider>,
  );

  fireEvent.click(screen.getByRole("button", { name: /add sound/i }));

  expect(await screen.findByText(/Function unavailable/)).toBeTruthy();
  expect(supabase.from).not.toHaveBeenCalled();
});
