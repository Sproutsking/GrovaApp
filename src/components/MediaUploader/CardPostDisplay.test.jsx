import React from "react";
import { render } from "@testing-library/react";
import CardPostDisplay from "./CardPostDisplay";
import { getAutoFontSize, getAutoPadding, getAutoTypo } from "./textCardLayout";

describe("text-card layout", () => {
  test("scales typography down across longer content ranges", () => {
    expect(getAutoTypo("Hello").fontSize).toBe(52);
    expect(getAutoTypo("A ".repeat(100)).fontSize).toBe(16);
    expect(getAutoTypo("A ".repeat(130)).fontSize).toBe(15);
  });

  test("uses fluid type and padding so auto cards adapt to their available width", () => {
    expect(getAutoFontSize("A balanced post with a little more detail")).toBe("clamp(17px, 4.5cqi, 29px)");
    expect(getAutoFontSize("A ".repeat(80))).toBe("clamp(16px, 3.9cqi, 22px)");
    expect(getAutoPadding("Hello there")).toBe("clamp(18px, 5cqi, 30px) clamp(20px, 7cqi, 40px)");
    expect(getAutoPadding("one two three four five six seven eight nine")).toBe("clamp(16px, 4cqi, 24px) clamp(16px, 5cqi, 30px)");
  });

  test("uses natural auto height, adaptive type, and content-fit padding", () => {
    const content = "A long thought ".repeat(20);
    const { container } = render(<CardPostDisplay post={{ content }} />);
    const wrapper = container.querySelector(".cp-wrapper");

    expect(wrapper.classList.contains("cp-wrapper-auto")).toBe(true);
    expect(wrapper.style.height).toBe("");
    expect(container.querySelector(".cp-text-layer").style.getPropertyValue("--cp-auto-padding")).toBe("clamp(16px, 4cqi, 24px) clamp(16px, 5cqi, 30px)");
    expect(container.querySelector(".cp-copy").style.getPropertyValue("--cp-auto-font-size")).toBe("clamp(15px, 3.4cqi, 18px)");
    expect(container.querySelector(".cp-card--signal")).not.toBeNull();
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
    expect(container.querySelector(".cp-card--signal")).toBeNull();
  });

  test("keeps the signal background on an explicitly selected default design", () => {
    const { container } = render(
      <CardPostDisplay
        post={{ content: "A composed default", text_card_metadata: { visualStyle: "signal" } }}
      />,
    );

    expect(container.querySelector(".cp-card--signal")).not.toBeNull();
    expect(container.querySelector(".cp-atmosphere")).not.toBeNull();
    expect(container.querySelector(".cp-frame")).not.toBeNull();
  });
});
