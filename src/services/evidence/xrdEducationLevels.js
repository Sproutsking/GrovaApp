export const XRD_EDUCATION_LEVELS = [
  { id: "primary", label: "Primary", description: "Primary or elementary education" },
  { id: "secondary", label: "Secondary", description: "Secondary or high school education" },
  { id: "tertiary", label: "Tertiary", description: "College, university, polytechnic, or other advanced study" },
];

export const XRD_EDUCATION_LEVEL_IDS = new Set(XRD_EDUCATION_LEVELS.map(({ id }) => id));

export const educationLevelLabel = (level) => (
  XRD_EDUCATION_LEVELS.find(({ id }) => id === level)?.label || ""
);

export const educationVerificationFields = (level) => {
  if (level === "primary") {
    return [
      { id: "institution", label: "School or education provider" },
      { id: "start_date", label: "Start date" },
      { id: "completion_date", label: "Completion date" },
    ];
  }
  if (level === "secondary") {
    return [
      { id: "institution", label: "Secondary school" },
      { id: "exam_board", label: "Examination board" },
      { id: "credential_title", label: "Examination or qualification" },
      { id: "exam_year", label: "Examination year" },
      { id: "completion_date", label: "Completion date" },
      { id: "result_status", label: "Result status" },
    ];
  }
  if (level === "tertiary") {
    return [
      { id: "credential_title", label: "Credential or degree" },
      { id: "institution", label: "Institution" },
      { id: "start_date", label: "Start date" },
      { id: "completion_date", label: "Completion date" },
    ];
  }
  return [];
};
