import React from "react";
import { fireEvent, render, screen } from "@testing-library/react";
import SupportSidebar from "./SupportSidebar";

jest.mock("./Support-tabs/HelpTab", () => () => null);
jest.mock("./Support-tabs/FAQTab", () => () => null);
jest.mock("./Support-tabs/ContactTab", () => () => null);

describe("SupportSidebar", () => {
  it("uses a solid black panel and offers only Help, FAQ, and Contact", () => {
    render(<SupportSidebar isOpen onClose={jest.fn()} isMobile userId="user-1" />);

    const panel = screen.getByRole("dialog", { name: "Xeevia support" });
    expect(window.getComputedStyle(panel).backgroundColor).toBe("rgb(0, 0, 0)");
    expect(window.getComputedStyle(document.querySelector(".ss-content")).backgroundColor).toBe("rgb(0, 0, 0)");
    expect(screen.getByRole("button", { name: "Help" })).not.toBeNull();
    expect(screen.getByRole("button", { name: "FAQ" })).not.toBeNull();
    expect(screen.getByRole("button", { name: "Contact" })).not.toBeNull();
    expect(screen.queryByText("App Status")).toBeNull();

    fireEvent.click(screen.getByRole("button", { name: "Contact" }));
    expect(screen.getByText("Contact Support")).not.toBeNull();
  });
});
