import React, { useCallback, useEffect, useState } from "react";
import ReactDOM from "react-dom";
import { BarChart3, Plus, X } from "lucide-react";
import directMessagePollService from "../../services/messages/directMessagePollService";
import { createDirectMessagePollContent } from "../../services/messages/directMessagePoll";

export const DirectMessagePoll = ({ messageId, poll, isPending = false }) => {
  const [results, setResults] = useState(null);
  const [selectedOption, setSelectedOption] = useState(null);
  const [error, setError] = useState("");
  const [voting, setVoting] = useState(false);

  const refreshResults = useCallback(async () => {
    if (!messageId || isPending || String(messageId).startsWith("temp_")) return;
    try {
      const nextResults = await directMessagePollService.getResults(messageId);
      setResults(nextResults);
      setSelectedOption(nextResults?.selectedOption ?? null);
      setError("");
    } catch (loadError) {
      console.error("[DM] Could not load poll results:", loadError);
      setError("Poll results could not be loaded.");
    }
  }, [messageId, isPending]);

  useEffect(() => {
    if (!messageId || isPending || String(messageId).startsWith("temp_")) return undefined;
    const unsubscribe = directMessagePollService.subscribe(messageId, refreshResults);
    refreshResults();
    return unsubscribe;
  }, [messageId, isPending, refreshResults]);

  const handleVote = async (optionIndex) => {
    if (voting || isPending) return;
    setVoting(true);
    setError("");
    setSelectedOption(optionIndex);
    try {
      const nextResults = await directMessagePollService.vote(messageId, optionIndex);
      setResults(nextResults);
      setSelectedOption(nextResults?.selectedOption ?? optionIndex);
    } catch (voteError) {
      console.error("[DM] Could not submit poll vote:", voteError);
      setSelectedOption(results?.selectedOption ?? null);
      setError(voteError.message || "Your vote could not be submitted.");
    } finally {
      setVoting(false);
    }
  };

  const totalVotes = Number(results?.totalVotes || 0);

  return (
    <section
      className="cv-poll-card"
      aria-label="Chat poll"
      onClick={(event) => event.stopPropagation()}
      onTouchStart={(event) => event.stopPropagation()}
      onContextMenu={(event) => event.stopPropagation()}
    >
      <div className="cv-poll-eyebrow"><BarChart3 size={15} /> Quick poll</div>
      <h3 className="cv-poll-question">{poll.question}</h3>
      <div className="cv-poll-options">
        {poll.options.map((option, index) => {
          const count = Number(results?.options?.[index]?.votes || 0);
          const percentage = totalVotes ? Math.round((count / totalVotes) * 100) : 0;
          const isSelected = selectedOption === index;
          return (
            <button
              key={`${index}-${option}`}
              type="button"
              className={`cv-poll-option${isSelected ? " selected" : ""}`}
              onClick={() => handleVote(index)}
              disabled={voting || isPending}
              aria-pressed={isSelected}
            >
              <span className="cv-poll-option-fill" style={{ width: `${percentage}%` }} />
              <span className="cv-poll-option-copy"><span>{option}</span><strong>{percentage}%</strong></span>
              <span className="cv-poll-option-votes">{count}</span>
            </button>
          );
        })}
      </div>
      <div className="cv-poll-footer">
        {isPending ? "Sending poll…" : `${totalVotes} ${totalVotes === 1 ? "vote" : "votes"}`}
      </div>
      {error && <div className="cv-poll-error" role="alert">{error}</div>}
    </section>
  );
};

export const DirectMessagePollModal = ({ onClose, onSubmit }) => {
  const [question, setQuestion] = useState("");
  const [options, setOptions] = useState(["", ""]);
  const [error, setError] = useState("");
  const [submitting, setSubmitting] = useState(false);

  const addOption = () => {
    setOptions((current) => current.length < 6 ? [...current, ""] : current);
  };

  const updateOption = (index, value) => {
    setOptions((current) => current.map((option, optionIndex) => optionIndex === index ? value : option));
  };

  const removeOption = (index) => {
    setOptions((current) => current.length > 2 ? current.filter((_, optionIndex) => optionIndex !== index) : current);
  };

  const handleSubmit = async (event) => {
    event.preventDefault();
    setError("");
    let content;
    try {
      content = createDirectMessagePollContent(question, options);
    } catch (validationError) {
      setError(validationError.message);
      return;
    }

    setSubmitting(true);
    try {
      const sent = await onSubmit(content);
      if (sent === false) {
        setError("The poll could not be sent. Please try again.");
        return;
      }
      onClose();
    } catch (sendError) {
      setError(sendError.message || "The poll could not be sent. Please try again.");
    } finally {
      setSubmitting(false);
    }
  };

  useEffect(() => {
    const handleKeyDown = (event) => {
      if (event.key === "Escape" && !submitting) onClose();
    };
    document.addEventListener("keydown", handleKeyDown);
    return () => document.removeEventListener("keydown", handleKeyDown);
  }, [onClose, submitting]);

  return ReactDOM.createPortal(
    <div className="dm-poll-overlay" onMouseDown={(event) => {
      if (event.target === event.currentTarget && !submitting) onClose();
    }}>
      <form className="dm-poll-modal" role="dialog" aria-modal="true" aria-labelledby="dm-poll-title" onSubmit={handleSubmit}>
        <header className="dm-poll-header">
          <div><span>CHAT POLL</span><h2 id="dm-poll-title">Create a poll</h2></div>
          <button type="button" className="dm-poll-close" onClick={onClose} disabled={submitting} aria-label="Close poll creator"><X size={19} /></button>
        </header>
        <label className="dm-poll-label" htmlFor="dm-poll-question">Question</label>
        <input
          id="dm-poll-question"
          className="dm-poll-input"
          value={question}
          onChange={(event) => setQuestion(event.target.value)}
          placeholder="Ask your chat…"
          maxLength={120}
          autoFocus
        />
        <div className="dm-poll-options-heading"><span>Answer options</span><span>{options.length}/6</span></div>
        <div className="dm-poll-option-fields">
          {options.map((option, index) => (
            <div className="dm-poll-option-field" key={index}>
              <span>{String.fromCharCode(65 + index)}</span>
              <input
                className="dm-poll-input"
                value={option}
                onChange={(event) => updateOption(index, event.target.value)}
                placeholder={`Option ${index + 1}`}
                maxLength={80}
                aria-label={`Poll option ${index + 1}`}
              />
              {options.length > 2 && (
                <button type="button" className="dm-poll-remove-option" onClick={() => removeOption(index)} aria-label={`Remove option ${index + 1}`}>
                  <X size={16} />
                </button>
              )}
            </div>
          ))}
        </div>
        {options.length < 6 && <button type="button" className="dm-poll-add-option" onClick={addOption}><Plus size={16} /> Add option</button>}
        {error && <div className="dm-poll-form-error" role="alert">{error}</div>}
        <footer className="dm-poll-footer">
          <button type="button" className="dm-poll-cancel" onClick={onClose} disabled={submitting}>Cancel</button>
          <button type="submit" className="dm-poll-submit" disabled={submitting}>{submitting ? "Sending…" : "Send poll"}</button>
        </footer>
      </form>
      <style>{`
        .dm-poll-overlay{position:fixed;inset:0;z-index:100300;display:grid;place-items:center;padding:18px;background:rgba(0,0,0,.76);backdrop-filter:blur(8px)}
        .dm-poll-modal{width:min(440px,100%);max-height:min(90dvh,720px);overflow-y:auto;padding:22px;border:1px solid rgba(156,255,0,.24);border-radius:18px;background:linear-gradient(150deg,#111811,#080b09);color:#eff7eb;box-shadow:0 24px 80px rgba(0,0,0,.7),0 0 36px rgba(156,255,0,.08)}
        .dm-poll-header{display:flex;align-items:flex-start;justify-content:space-between;margin-bottom:22px}
        .dm-poll-header span{color:#9cff00;font-size:10px;font-weight:900;letter-spacing:.14em}
        .dm-poll-header h2{margin:4px 0 0;font-size:22px}
        .dm-poll-close,.dm-poll-remove-option{display:grid;place-items:center;border:1px solid rgba(255,255,255,.1);border-radius:9px;background:rgba(255,255,255,.05);color:#abb8a6;cursor:pointer}
        .dm-poll-close{width:34px;height:34px}
        .dm-poll-label,.dm-poll-options-heading{display:flex;justify-content:space-between;margin-bottom:8px;color:#d9e3d5;font-size:12px;font-weight:800}
        .dm-poll-options-heading{margin-top:20px}
        .dm-poll-options-heading span+span{color:#72806e;font-weight:600}
        .dm-poll-input{width:100%;min-width:0;box-sizing:border-box;padding:12px;border:1px solid rgba(255,255,255,.12);border-radius:10px;outline:none;background:rgba(255,255,255,.045);color:#fff;font:inherit;font-size:14px}
        .dm-poll-input:focus{border-color:rgba(156,255,0,.48);box-shadow:0 0 0 3px rgba(156,255,0,.08)}
        .dm-poll-option-fields{display:flex;flex-direction:column;gap:8px}
        .dm-poll-option-field{display:flex;align-items:center;gap:8px}
        .dm-poll-option-field>span{display:grid;place-items:center;width:28px;height:28px;flex:0 0 28px;border-radius:8px;background:rgba(156,255,0,.1);color:#b9ff76;font-size:11px;font-weight:900}
        .dm-poll-remove-option{width:30px;height:30px;flex:0 0 30px}
        .dm-poll-add-option{display:flex;align-items:center;gap:6px;margin-top:12px;padding:7px 0;border:0;background:none;color:#b9ff76;font-weight:700;cursor:pointer}
        .dm-poll-form-error{margin-top:12px;color:#fb7185;font-size:12px}
        .dm-poll-footer{display:flex;justify-content:flex-end;gap:8px;margin-top:22px;padding-top:16px;border-top:1px solid rgba(255,255,255,.08)}
        .dm-poll-cancel,.dm-poll-submit{min-height:40px;padding:0 15px;border-radius:9px;font-weight:800;cursor:pointer}
        .dm-poll-cancel{border:1px solid rgba(255,255,255,.12);background:rgba(255,255,255,.04);color:#c3ccc0}
        .dm-poll-submit{border:1px solid transparent;background:linear-gradient(135deg,#9cff00,#65a30d);color:#111}
        .dm-poll-cancel:disabled,.dm-poll-submit:disabled{opacity:.55;cursor:wait}
        @media(max-width:480px){.dm-poll-overlay{padding:10px;align-items:end}.dm-poll-modal{padding:18px 16px calc(18px + env(safe-area-inset-bottom,0px));border-radius:18px 18px 12px 12px;max-height:88dvh}}
      `}</style>
    </div>,
    document.body,
  );
};

export default DirectMessagePoll;
