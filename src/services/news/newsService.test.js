import newsService from "./newsService";
import { supabase } from "../config/supabase";

jest.mock("../config/supabase", () => ({
  supabase: {
    from: jest.fn(),
  },
}));

describe("newsService", () => {
  beforeEach(() => {
    jest.clearAllMocks();
  });

  it("shares an in-flight first-page request between the home view and News tab", async () => {
    const row = {
      id: "article-1",
      title: "First page article",
      description: "News story",
      source_name: "News desk",
      published_at: "2026-12-11T12:00:00.000Z",
    };
    const query = {
      select: jest.fn().mockReturnThis(),
      eq: jest.fn().mockReturnThis(),
      order: jest.fn().mockReturnThis(),
      range: jest.fn().mockImplementation(() => Promise.resolve({ data: [row], error: null })),
    };
    supabase.from.mockReturnValue(query);

    const homeRequest = newsService.getNewsPosts({ limit: 30, category: null, offset: 0 });
    const tabRequest = newsService.getNewsPosts({ limit: 30, category: null, offset: 0 });
    const [homeArticles, tabArticles] = await Promise.all([homeRequest, tabRequest]);

    expect(supabase.from).toHaveBeenCalledTimes(1);
    expect(homeArticles).toEqual(tabArticles);
    expect(homeArticles[0]).toMatchObject({
      id: row.id,
      _type: "news",
      content: row.description,
    });
  });
});
