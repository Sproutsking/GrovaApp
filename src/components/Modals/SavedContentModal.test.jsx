import React from "react";
import { render, screen } from "@testing-library/react";
import "@testing-library/jest-dom";
import SavedContentModal from "./SavedContentModal";
import { supabase } from "../../services/config/supabase";

jest.mock("../../services/config/supabase", () => ({
  supabase: { from: jest.fn() },
}));

jest.mock("../Home/FullScreenPost", () => () => null);
jest.mock("../Home/FullScreenReels", () => () => null);
jest.mock("../Home/FullContentView", () => () => null);

describe("SavedContentModal saved comments", () => {
  beforeEach(() => {
    const savedQuery = {
      select: jest.fn(),
      eq: jest.fn(),
      order: jest.fn(),
    };
    savedQuery.select.mockReturnValue(savedQuery);
    savedQuery.eq.mockReturnValue(savedQuery);
    savedQuery.order.mockResolvedValue({
      data: [{ id: "saved-1", content_type: "comment", content_id: "comment-1", folder: "Favorites" }],
      error: null,
    });

    const commentQuery = {
      select: jest.fn(),
      eq: jest.fn(),
      maybeSingle: jest.fn().mockResolvedValue({
        data: {
          id: "comment-1",
          text: "Deleted comment text",
          deleted_at: "2026-12-03T12:00:00.000Z",
          deleted_by_name: "Ada",
          parent_id: null,
        },
        error: null,
      }),
    };
    commentQuery.select.mockReturnValue(commentQuery);
    commentQuery.eq.mockReturnValue(commentQuery);

    supabase.from.mockImplementation((table) => table === "saved_content" ? savedQuery : commentQuery);
  });

  it("shows a deletion tombstone with time and actor for a saved comment", async () => {
    render(<SavedContentModal currentUser={{ id: "viewer-1" }} onClose={jest.fn()} />);

    expect(await screen.findByText("Content no longer available")).toBeInTheDocument();
    expect(screen.getByText(/^Deleted on /)).toBeInTheDocument();
    expect(screen.getByText("Deleted by Ada")).toBeInTheDocument();
    expect(screen.queryByText("Deleted comment text")).not.toBeInTheDocument();
  });
});
