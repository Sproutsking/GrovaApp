import React from "react";
import { render, screen, waitFor } from "@testing-library/react";
import "@testing-library/jest-dom";
import NewsTab from "./NewsTab";
import newsService from "../../services/news/newsService";

jest.mock("../../services/config/supabase", () => ({
  __esModule: true,
  supabase: {},
}));

jest.mock("../../services/shared/mediaUrlService", () => ({
  __esModule: true,
  default: { preloadMediaUrl: jest.fn() },
}));

jest.mock("../../services/news/newsService", () => ({
  __esModule: true,
  default: { getNewsPosts: jest.fn() },
}));

jest.mock("../../services/news/newsRealtime", () => ({
  TIER: { LIVE: 0, BREAKING: 1, FRESH: 2, RECENT: 3, ARCHIVE: 4 },
  getTier: () => 3,
  detectLiveStatus: () => "none",
  articleKey: (article) => article.id,
  filterByAge: (articles) => articles,
  getPrefetchedArticles: () => ({ sync: [], promise: Promise.resolve([]) }),
  bustAndRefetch: jest.fn(() => Promise.resolve([])),
  getNewsEngine: () => ({
    start: jest.fn(),
    stop: jest.fn(),
    on: jest.fn(() => jest.fn()),
    seedSeen: jest.fn(),
    seedInFeed: jest.fn(),
    markInFeed: jest.fn(),
    _fetchAllSources: jest.fn(),
    _fetchAllVideos: jest.fn(),
  }),
}));

jest.mock("./NewsCard", () => ({ post }) => <div>{post.title}</div>);
jest.mock("./VideoCard", () => () => null);

const article = {
  id: "news-1",
  title: "News loaded successfully",
  category: "global",
  published_at: "2026-12-04T12:00:00.000Z",
};

describe("NewsTab loading", () => {
  beforeEach(() => {
    jest.clearAllMocks();
  });

  it("renders news posts received after the tab mounted", async () => {
    const view = render(<NewsTab newsPosts={[]} />);

    view.rerender(<NewsTab newsPosts={[article]} />);

    expect(await screen.findByText(article.title)).toBeInTheDocument();
  });

  it("loads database news when the tab opens without articles", async () => {
    newsService.getNewsPosts.mockResolvedValue([article]);

    render(<NewsTab newsPosts={[]} isActive />);

    expect(await screen.findByText(article.title)).toBeInTheDocument();
    await waitFor(() => expect(newsService.getNewsPosts).toHaveBeenCalledWith({
      limit: 30,
      category: null,
      offset: 0,
    }));
  });

  it("keeps the loading state instead of showing an empty feed while the first request is pending", async () => {
    let resolveNews;
    newsService.getNewsPosts.mockReturnValue(new Promise((resolve) => {
      resolveNews = resolve;
    }));

    render(<NewsTab newsPosts={[]} isActive />);

    expect(screen.getByRole("status", { name: "Loading news" })).toBeInTheDocument();
    expect(screen.queryByText("No news yet.")).not.toBeInTheDocument();

    resolveNews([article]);
    expect(await screen.findByText(article.title)).toBeInTheDocument();
    expect(screen.queryByRole("status", { name: "Loading news" })).not.toBeInTheDocument();
  });
});
