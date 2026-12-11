import { supabase } from "../config/supabase";

export const PROFILE_PERSONAL_DETAIL_FIELDS = [
  { key: "current_location", label: "Lives in", defaultVisibility: "public" },
  { key: "hometown", label: "From", defaultVisibility: "public" },
  { key: "occupation", label: "Work", defaultVisibility: "public" },
  { key: "birth_date", label: "Birthday", defaultVisibility: "private" },
  { key: "relationship_status", label: "Relationship status", defaultVisibility: "private" },
];

export const createEmptyProfilePersonalDetails = () => Object.fromEntries(
  PROFILE_PERSONAL_DETAIL_FIELDS.map(({ key, defaultVisibility }) => [
    key,
    { value: "", visibility: defaultVisibility },
  ]),
);

export const normalizeProfilePersonalDetails = (rows = []) => {
  const details = createEmptyProfilePersonalDetails();

  rows.forEach((row) => {
    if (!details[row?.field_key]) return;
    details[row.field_key] = {
      value: typeof row.value === "string" ? row.value : "",
      visibility: row.visibility === "public" ? "public" : "private",
    };
  });

  return details;
};

export const loadProfilePersonalDetails = async (profileId) => {
  if (!profileId) throw new Error("A profile ID is required to load personal details.");

  const { data, error } = await supabase
    .from("xrd_identity_details")
    .select("field_key,value,visibility")
    .eq("profile_id", profileId)
    .in("field_key", PROFILE_PERSONAL_DETAIL_FIELDS.map(({ key }) => key));

  if (error) throw error;
  return normalizeProfilePersonalDetails(data || []);
};

export const saveProfilePersonalDetails = async (profileId, details) => {
  if (!profileId) throw new Error("A profile ID is required to save personal details.");

  const updatedAt = new Date().toISOString();
  const rows = PROFILE_PERSONAL_DETAIL_FIELDS.map(({ key, defaultVisibility }) => {
    const visibility = details?.[key]?.visibility;
    return {
      profile_id: profileId,
      field_key: key,
      value: String(details?.[key]?.value || "").trim(),
      visibility: visibility === "public" || visibility === "private" ? visibility : defaultVisibility,
      updated_at: updatedAt,
    };
  });
  const { data, error } = await supabase
    .from("xrd_identity_details")
    .upsert(rows, { onConflict: "profile_id,field_key" })
    .select("field_key,value,visibility");

  if (error) throw error;
  return normalizeProfilePersonalDetails(data || rows);
};
