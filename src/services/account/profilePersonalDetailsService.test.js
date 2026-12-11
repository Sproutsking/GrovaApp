import {
  createEmptyProfilePersonalDetails,
  normalizeProfilePersonalDetails,
} from "./profilePersonalDetailsService";

test("keeps sensitive personal details private by default", () => {
  const details = createEmptyProfilePersonalDetails();

  expect(details.birth_date.visibility).toBe("private");
  expect(details.relationship_status.visibility).toBe("private");
  expect(details.current_location.visibility).toBe("public");
});

test("normalizes persisted detail rows and ignores unrelated XRD identity fields", () => {
  const details = normalizeProfilePersonalDetails([
    { field_key: "current_location", value: "Abuja, Nigeria", visibility: "public" },
    { field_key: "birth_date", value: "1998-09-29", visibility: "private" },
    { field_key: "bio", value: "A separate XRD bio", visibility: "public" },
  ]);

  expect(details.current_location).toEqual({ value: "Abuja, Nigeria", visibility: "public" });
  expect(details.birth_date).toEqual({ value: "1998-09-29", visibility: "private" });
  expect(details.hometown).toEqual({ value: "", visibility: "public" });
});
