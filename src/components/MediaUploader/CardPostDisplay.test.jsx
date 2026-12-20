import React from "react";
import { render } from "@testing-library/react";
import CardPostDisplay from "./CardPostDisplay";
import { getAutoPadding, getAutoTypo } from "./textCardLayout";

describe("text-card layout", () => {
  test("scales typography down across longer content ranges", () => {
    expect(getAutoTypo("Hello").fontSize).toBe(52);
    expect(getAutoTypo("A ".repeat(100)).fontSize).toBe(16);
    expect(getAutoTypo("A ".repeat(130)).fontSize).toBe(15);
  });

  test("keeps exactly 30px vertical padding at every content length", () => {
    expect(getAutoPadding("Hello there")).toBe("30px 40px");
    expect(getAutoPadding("one two three four five six seven eight nine")).toBe("30px 28px");
  });

  test("uses natural auto height, adaptive type, and content-fit padding", () => {
    const content = "A long thought ".repeat(20);
    const { container } = render(<CardPostDisplay post={{ content }} />);
    const wrapper = container.querySelector(".cp-wrapper");

    expect(wrapper.classList.contains("cp-wrapper-auto")).toBe(true);
    expect(wrapper.style.height).toBe("");
    expect(container.querySelector(".cp-text-layer").style.padding).toBe("30px 28px");
    expect(container.querySelector(".cp-copy").style.fontSize).toBe("calc(15px + 1px)");
  });

  test("preserves explicitly selected card height and font size", () => {
    const { container } = render(
      <CardPostDisplay
        post={{
          content: "Custom card",
          text_card_metadata: { cardHeight: "240px", fontSize: 18, gradient: "#123456" },
        }}
      />,
    );
    const wrapper = container.querySelector(".cp-wrapper");

    expect(wrapper.classList.contains("cp-wrapper-fixed")).toBe(true);
    expect(wrapper.style.height).toBe("240px");
    expect(container.querySelector(".cp-copy").style.fontSize).toBe("calc(18px + 1px)");
    expect(container.querySelector(".cp-text-layer").style.padding).toBe("30px 28px");
  });
});
