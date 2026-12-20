import React from "react";
import { fireEvent, render, screen } from "@testing-library/react";
import PostAudiencePicker from "./PostAudiencePicker";

describe("PostAudiencePicker", () => {
  it("offers Only me and reports the private audience value", () => {
    const onChange = jest.fn();
    render(<PostAudiencePicker value="public" onChange={onChange} />);

    fireEvent.click(screen.getByRole("radio", { name: /Only me/i }));

    expect(onChange).toHaveBeenCalledWith("private");
  });

  it("marks Only me selected when the current audience is private", () => {
    render(<PostAudiencePicker value="private" onChange={jest.fn()} />);

    expect(screen.getByRole("radio", { name: /Only me/i }).getAttribute("aria-checked")).toBe("true");
  });
});
