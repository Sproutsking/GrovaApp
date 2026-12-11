import React from "react";
import { Check, CheckCheck, Clock3 } from "lucide-react";

const MessageStatusIcon = ({ status, size = 14 }) => {
  if (status === "failed") {
    return <span aria-hidden="true">!</span>;
  }
  if (status === "sending") {
    return <Clock3 size={size} aria-hidden="true" focusable="false" />;
  }

  const Icon = status === "read" || status === "delivered" ? CheckCheck : Check;
  return <Icon size={size} strokeWidth={2.25} aria-hidden="true" focusable="false" />;
};

export default MessageStatusIcon;
