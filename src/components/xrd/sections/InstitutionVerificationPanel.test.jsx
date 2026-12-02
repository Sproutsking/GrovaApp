import React from "react";
import { fireEvent, render, screen, waitFor } from "@testing-library/react";
import { InstitutionVerificationPanel } from "./InstitutionVerificationPanel";

describe("InstitutionVerificationPanel", () => {
  it("shows a real empty directory state instead of fabricated institutions", async () => {
    const service = {
      listActiveInstitutions: jest.fn().mockResolvedValue([]),
      listRequests: jest.fn().mockResolvedValue([]),
      createRequest: jest.fn(),
    };

    render(<InstitutionVerificationPanel
      profileId="profile-1"
      record={{ id: "record-1", educationLevel: "tertiary" }}
      service={service}
    />);

    expect(await screen.findByText(/No participating source is configured for this education level yet/i)).toBeTruthy();
    expect(screen.queryByRole("button", { name: /Prepare request/i })).toBeNull();
  });

  it("records selected fields and consent while clearly saying the request was not sent", async () => {
    const service = {
      listActiveInstitutions: jest.fn().mockResolvedValue([
        { id: "institution-1", display_name: "Configured Institution", country_code: "NG" },
      ]),
      listRequests: jest.fn().mockResolvedValue([]),
      createRequest: jest.fn().mockResolvedValue("request-1"),
    };

    render(<InstitutionVerificationPanel
      profileId="profile-1"
      record={{ id: "record-1", educationLevel: "tertiary" }}
      service={service}
    />);
    fireEvent.change(await screen.findByRole("combobox", { name: "Institution" }), { target: { value: "institution-1" } });
    fireEvent.click(screen.getByRole("checkbox", { name: "Institution" }));
    fireEvent.click(screen.getByRole("checkbox", { name: /I consent to XRC recording/i }));
    fireEvent.click(screen.getByRole("button", { name: /Prepare request/i }));

    await waitFor(() => expect(service.createRequest).toHaveBeenCalledWith({
      profileId: "profile-1",
      recordId: "record-1",
      educationLevel: "tertiary",
      institutionId: "institution-1",
      requestedFields: ["institution"],
      consentConfirmed: true,
    }));
    expect((await screen.findByRole("status")).textContent).toContain("prepared but has not been sent");
  });

  it("lets the owner withdraw a prepared request before it is sent", async () => {
    const preparedRequest = {
      id: "request-1",
      institution_name: "Configured Institution",
      requested_fields: ["institution"],
      consented_at: "2026-01-01T00:00:00.000Z",
      status: "prepared",
      events: [],
    };
    const service = {
      listActiveInstitutions: jest.fn().mockResolvedValue([]),
      listRequests: jest.fn()
        .mockResolvedValueOnce([preparedRequest])
        .mockResolvedValueOnce([{ ...preparedRequest, status: "cancelled" }]),
      createRequest: jest.fn(),
      cancelPreparedRequest: jest.fn().mockResolvedValue(true),
    };

    render(<InstitutionVerificationPanel
      profileId="profile-1"
      record={{ id: "record-1" }}
      service={service}
    />);
    fireEvent.click(await screen.findByRole("button", { name: /Cancel prepared request/i }));

    await waitFor(() => expect(service.cancelPreparedRequest).toHaveBeenCalledWith("profile-1", "request-1"));
    expect(await screen.findByText("Cancelled")).toBeTruthy();
  });
});
