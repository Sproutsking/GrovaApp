import React from "react";
import { fireEvent, render, screen, waitFor } from "@testing-library/react";
import "@testing-library/jest-dom";
import { LiveClaimComposer } from "./LiveClaimComposer";

describe("LiveClaimComposer", () => {
  it("asks for the education category and submits a private tertiary claim with linked evidence", async () => {
    const onSave = jest.fn().mockResolvedValue(undefined);
    const onCancel = jest.fn();
    render(
      <LiveClaimComposer
        recordType="education"
        evidenceChoices={[{ id: "evidence-1", title: "Transcript" }]}
        onSave={onSave}
        onCancel={onCancel}
      />,
    );

    fireEvent.change(screen.getByLabelText("Education category"), { target: { value: "tertiary" } });
    fireEvent.change(screen.getByLabelText("Title"), { target: { value: "BSc Computer Science" } });
    fireEvent.change(screen.getByLabelText("Degree or program"), { target: { value: "BSc" } });
    fireEvent.change(screen.getByLabelText("College, university, or polytechnic"), { target: { value: "Example University" } });
    fireEvent.change(screen.getByLabelText("Claim"), { target: { value: "Completed a computer science degree." } });
    fireEvent.change(screen.getByLabelText("Link evidence (optional)"), { target: { value: "evidence-1" } });
    fireEvent.click(screen.getByRole("button", { name: "Save record" }));

    await waitFor(() => expect(onSave).toHaveBeenCalledWith(expect.objectContaining({
      recordType: "education",
      educationLevel: "tertiary",
      title: "BSc Computer Science",
      claimText: "Completed a computer science degree.",
      structuredClaim: { role: "BSc", organization: "Example University", educationLevel: "tertiary" },
      visibility: "private",
      evidenceId: "evidence-1",
      relation: "supports",
    })));
    expect(onCancel).toHaveBeenCalledTimes(1);
  });

  it("collects multiple schools inside the single Primary stage record", async () => {
    const onSave = jest.fn().mockResolvedValue(undefined);
    render(<LiveClaimComposer recordType="education" onSave={onSave} onCancel={jest.fn()} />);

    fireEvent.change(screen.getByLabelText("Education category"), { target: { value: "primary" } });
    fireEvent.change(screen.getByLabelText("Stage title"), { target: { value: "Primary education" } });
    fireEvent.change(screen.getByLabelText("Schools attended (one per line)"), {
      target: { value: "First School\nSecond School" },
    });
    fireEvent.change(screen.getByLabelText("Claim"), { target: { value: "Completed primary education." } });
    fireEvent.click(screen.getByRole("button", { name: "Save record" }));

    await waitFor(() => expect(onSave).toHaveBeenCalledWith(expect.objectContaining({
      educationLevel: "primary",
      structuredClaim: expect.objectContaining({
        educationLevel: "primary",
        schoolsAttended: ["First School", "Second School"],
        institution: "First School",
      }),
    })));
  });

  it("prevents a second Primary stage entry while allowing another Tertiary qualification", () => {
    const { rerender } = render(<LiveClaimComposer
      recordType="education"
      existingEducationLevels={["primary"]}
      onSave={jest.fn()}
      onCancel={jest.fn()}
    />);
    expect(screen.getByRole("option", { name: /Primary.*entry already exists/i }).disabled).toBe(true);
    expect(screen.getByRole("option", { name: /Tertiary/ }).disabled).toBe(false);

    rerender(<LiveClaimComposer recordType="education" onSave={jest.fn()} onCancel={jest.fn()} />);
    fireEvent.change(screen.getByLabelText("Education category"), { target: { value: "tertiary" } });
    expect(screen.getByLabelText("Degree or program")).toBeTruthy();
  });

  it("rejects a project with an invalid date range before saving", async () => {
    const onSave = jest.fn();
    render(<LiveClaimComposer recordType="project" onSave={onSave} onCancel={jest.fn()} />);
    fireEvent.change(screen.getByLabelText("Title"), { target: { value: "Project Atlas" } });
    fireEvent.change(screen.getByLabelText("Claim"), { target: { value: "Built the Atlas project." } });
    fireEvent.change(screen.getByLabelText("Start date"), { target: { value: "2025-01-01" } });
    fireEvent.change(screen.getByLabelText("End or completion date"), { target: { value: "2024-01-01" } });
    fireEvent.click(screen.getByRole("button", { name: "Save record" }));

    expect(await screen.findByRole("alert")).toHaveTextContent("The end date must be on or after the start date.");
    expect(onSave).not.toHaveBeenCalled();
  });
});
