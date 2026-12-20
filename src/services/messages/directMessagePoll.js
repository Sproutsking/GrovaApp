export const DIRECT_MESSAGE_POLL_PREFIX = "__GROVA_DM_POLL_V1__:";
const LEGACY_DIRECT_MESSAGE_POLL_PREFIX = "_GROVA_DM_POLL_V1_:";
const MAX_QUESTION_LENGTH = 120;
const MAX_OPTION_LENGTH = 80;
const MAX_OPTIONS = 6;

const getDirectMessagePollPrefix = (content) => {
  if (typeof content !== "string") return null;
  return [DIRECT_MESSAGE_POLL_PREFIX, LEGACY_DIRECT_MESSAGE_POLL_PREFIX]
    .find((prefix) => content.startsWith(prefix)) || null;
};

export const isDirectMessagePollContent = (content) => Boolean(getDirectMessagePollPrefix(content));

export const createDirectMessagePollContent = (question, options) => {
  const cleanQuestion = String(question || "").trim();
  const cleanOptions = Array.isArray(options)
    ? options.map((option) => String(option || "").trim())
    : [];

  if (!cleanQuestion || cleanQuestion.length > MAX_QUESTION_LENGTH) {
    throw new Error(`Poll question must be between 1 and ${MAX_QUESTION_LENGTH} characters.`);
  }
  if (cleanOptions.length < 2 || cleanOptions.length > MAX_OPTIONS) {
    throw new Error(`A poll must have between 2 and ${MAX_OPTIONS} options.`);
  }
  if (cleanOptions.some((option) => !option || option.length > MAX_OPTION_LENGTH)) {
    throw new Error(`Poll options must be between 1 and ${MAX_OPTION_LENGTH} characters.`);
  }
  if (new Set(cleanOptions.map((option) => option.toLocaleLowerCase())).size !== cleanOptions.length) {
    throw new Error("Poll options must be unique.");
  }

  return `${DIRECT_MESSAGE_POLL_PREFIX}${JSON.stringify({
    version: 1,
    question: cleanQuestion,
    options: cleanOptions,
  })}`;
};

export const parseDirectMessagePoll = (content) => {
  const prefix = getDirectMessagePollPrefix(content);
  if (!prefix) return null;

  try {
    const poll = JSON.parse(content.slice(prefix.length));
    if (poll?.version !== 1 || typeof poll.question !== "string" || !Array.isArray(poll.options)) {
      return null;
    }
    return JSON.parse(createDirectMessagePollContent(poll.question, poll.options).slice(DIRECT_MESSAGE_POLL_PREFIX.length));
  } catch {
    return null;
  }
};

export const getDirectMessagePollPreview = (content) => {
  if (!isDirectMessagePollContent(content)) return null;
  const poll = parseDirectMessagePoll(content);
  return poll ? `📊 Poll: ${poll.question}` : "📊 Poll";
};
