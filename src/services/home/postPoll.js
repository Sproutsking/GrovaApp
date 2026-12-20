const ALLOWED_DURATIONS = new Set([null, 24, 72, 168]);
const MIN_OPTIONS = 2;
const MAX_OPTIONS = 6;
const MAX_QUESTION_LENGTH = 180;
const MAX_OPTION_LENGTH = 100;
export const MAX_POLL_VOTE_COST_EP = 100000;

export function validatePostPollDraft(poll) {
  if (!poll) return { valid: true, error: null };

  const question = typeof poll.question === "string" ? poll.question.trim() : "";
  const options = Array.isArray(poll.options)
    ? poll.options.map((option) => typeof option === "string" ? option.trim() : "")
    : [];

  if (!question) return { valid: false, error: "Add a question to your poll." };
  if (question.length > MAX_QUESTION_LENGTH) {
    return { valid: false, error: `Keep the poll question under ${MAX_QUESTION_LENGTH} characters.` };
  }
  if (options.length < MIN_OPTIONS || options.length > MAX_OPTIONS) {
    return { valid: false, error: `A poll needs ${MIN_OPTIONS}–${MAX_OPTIONS} answer options.` };
  }
  if (options.some((option) => !option)) {
    return { valid: false, error: "Complete every poll answer option." };
  }
  if (options.some((option) => option.length > MAX_OPTION_LENGTH)) {
    return { valid: false, error: `Keep each answer under ${MAX_OPTION_LENGTH} characters.` };
  }
  if (new Set(options.map((option) => option.toLocaleLowerCase())).size !== options.length) {
    return { valid: false, error: "Poll answer options must be unique." };
  }
  if (!ALLOWED_DURATIONS.has(poll.durationHours ?? null)) {
    return { valid: false, error: "Choose a valid poll duration." };
  }
  if (poll.chargeEp) {
    const voteCost = Number(poll.voteCostEP);
    if (!Number.isInteger(voteCost) || voteCost < 1 || voteCost > MAX_POLL_VOTE_COST_EP) {
      return { valid: false, error: `Set a whole-number vote price from 1 to ${MAX_POLL_VOTE_COST_EP} EP.` };
    }
  }

  return { valid: true, error: null };
}

export function createPostPollData(poll, now = new Date()) {
  const validation = validatePostPollDraft(poll);
  if (!validation.valid) throw new Error(validation.error);

  const durationHours = poll.durationHours ?? null;
  const options = poll.options.map((option) => option.trim());
  return {
    version: 1,
    question: poll.question.trim(),
    options,
    vote_cost_ep: poll.chargeEp ? Number(poll.voteCostEP) : 0,
    ends_at: durationHours === null
      ? null
      : new Date(now.getTime() + durationHours * 60 * 60 * 1000).toISOString(),
  };
}
