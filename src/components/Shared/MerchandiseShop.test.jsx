import React from "react";
import { fireEvent, render, screen, within } from "@testing-library/react";
import "@testing-library/jest-dom";
import MerchandiseShop from "./MerchandiseShop";

describe("MerchandiseShop", () => {
  it("opens product details and filters merchandise by category and search", () => {
    render(<MerchandiseShop onBack={jest.fn()} onClose={jest.fn()} />);

    expect(screen.getByRole("note")).toHaveTextContent("checkout and fulfillment are not available yet");
    fireEvent.click(screen.getAllByRole("button", { name: "Details" })[0]);
    expect(screen.getByRole("dialog")).toHaveTextContent("Core Signal Tee");
    fireEvent.click(screen.getByRole("button", { name: "Close dialog" }));

    fireEvent.click(screen.getByRole("button", { name: "Filter by category" }));
    fireEvent.click(screen.getByRole("option", { name: "Footwear 1 product" }));
    expect(screen.getByText("Motion Runner")).toBeInTheDocument();
    expect(screen.queryByText("Core Signal Tee")).not.toBeInTheDocument();

    fireEvent.change(screen.getByRole("searchbox", { name: "Search merchandise" }), {
      target: { value: "nothing matches" },
    });
    expect(screen.getByText("Nothing in this orbit just yet.")).toBeInTheDocument();
  });

  it("lets a shopper configure a product, add it to their bag, and review the preview order", () => {
    render(<MerchandiseShop onBack={jest.fn()} onClose={jest.fn()} />);

    fireEvent.click(screen.getAllByRole("button", { name: /^Choose options/ })[0]);
    const dialog = screen.getByRole("dialog");
    expect(within(dialog).getByRole("heading", { name: "Make it yours." })).toBeInTheDocument();

    fireEvent.click(within(dialog).getByRole("button", { name: "Signal" }));
    fireEvent.click(within(dialog).getByRole("button", { name: "Size" }));
    fireEvent.click(within(dialog).getByRole("option", { name: "L" }));
    fireEvent.click(within(dialog).getByRole("button", { name: "Increase quantity" }));
    fireEvent.click(within(dialog).getByRole("button", { name: /Add to bag/ }));

    expect(within(dialog).getByRole("status")).toHaveTextContent("Added to your bag");
    fireEvent.click(screen.getByRole("button", { name: "Close dialog" }));
    fireEvent.click(screen.getByRole("button", { name: "Open shopping bag, 2 items" }));

    const bag = screen.getByRole("dialog");
    expect(within(bag).getByRole("heading", { name: /Shopping bag/ })).toBeInTheDocument();
    expect(within(bag).getByText("Signal · L")).toBeInTheDocument();
    expect(within(bag).getByText("Subtotal · USD").nextElementSibling).toHaveTextContent("$76");
    expect(within(bag).getByRole("button", { name: "Checkout coming soon" })).toBeDisabled();
  });

  it("uses the custom sort menu and supports keyboard navigation", () => {
    const { container } = render(<MerchandiseShop onBack={jest.fn()} onClose={jest.fn()} />);
    const sortButton = container.querySelector(".xv-mobile-sort-dropdown .xv-dropdown-trigger");

    fireEvent.keyDown(sortButton, { key: "ArrowDown" });
    expect(sortButton).toHaveAttribute("aria-expanded", "true");
    expect(screen.getByRole("listbox", { name: "Sort products" })).toBeInTheDocument();

    fireEvent.click(screen.getByRole("option", { name: "Price: low to high" }));
    expect(sortButton).toHaveTextContent("Price: low to high");
    expect(container.querySelector(".xv-product-card h3")).toHaveTextContent("Orbit Pen");
  });

  it("offers every category in a custom mobile filter menu", () => {
    render(<MerchandiseShop onBack={jest.fn()} onClose={jest.fn()} />);
    fireEvent.click(screen.getByRole("button", { name: "Filter by category" }));

    const categories = screen.getByRole("listbox", { name: "Filter by category" });
    ["All pieces 8 products", "Apparel 3 products", "Footwear 1 product", "Tech 1 product", "Print 1 product", "Accessories 2 products"]
      .forEach((label) => expect(within(categories).getByRole("option", { name: label })).toBeInTheDocument());
  });
});
