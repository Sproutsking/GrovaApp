import React from "react";
import { Globe, Lock, ShieldCheck, UserRound } from "lucide-react";

export const POST_AUDIENCES = [
  { value: "public", label: "Public", detail: "Anyone can see this post", Icon: Globe },
  { value: "followers", label: "Followers", detail: "People who follow you", Icon: UserRound },
  { value: "verified", label: "Verified", detail: "Verified members only", Icon: ShieldCheck },
  { value: "private", label: "Only me", detail: "Only you can see this post", Icon: Lock },
];

export const getPostAudienceOption = (value) =>
  POST_AUDIENCES.find((option) => option.value === value) || POST_AUDIENCES[0];

const PostAudiencePicker = ({ value, onChange, disabled = false }) => (
  <div className="create-audience-picker" role="radiogroup" aria-label="Post audience">
    {POST_AUDIENCES.map(({ value: audience, label, detail, Icon }) => (
      <button
        key={audience}
        type="button"
        role="radio"
        aria-checked={value === audience}
        className={`create-audience-option${value === audience ? " active" : ""}`}
        onClick={() => onChange(audience)}
        disabled={disabled}
      >
        <Icon size={16} aria-hidden="true" />
        <span><strong>{label}</strong><small>{detail}</small></span>
        <i aria-hidden="true" />
      </button>
    ))}
  </div>
);

export default PostAudiencePicker;
