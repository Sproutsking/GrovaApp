import React, { useCallback, useEffect, useState } from "react";
import { BarChart3, Check, Clock3, LoaderCircle, LockKeyhole } from "lucide-react";
import postPollService from "../../services/home/postPollService";

const PostPollCard = ({ postId, poll, currentUser }) => {
  const [results, setResults] = useState(null);
  const [loading, setLoading] = useState(true);
  const [voting, setVoting] = useState(false);
  const [error, setError] = useState("");

  const loadResults = useCallback(async () => {
    setLoading(true);
    setError("");
    try {
      const currentResults = await postPollService.getResults(postId);
      setResults(currentResults);
    } catch (loadError) {
      setError(loadError.message || "Poll results could not be loaded.");
    } finally {
      setLoading(false);
    }
  }, [postId]);

  useEffect(() => {
    let active = true;
    setLoading(true);
    postPollService.getResults(postId)
      .then((currentResults) => {
        if (active) setResults(currentResults);
      })
      .catch((loadError) => {
        if (active) setError(loadError.message || "Poll results could not be loaded.");
      })
      .finally(() => {
        if (active) setLoading(false);
      });
    return () => { active = false; };
  }, [postId]);

  const handleVote = async (optionIndex) => {
    if (!currentUser?.id || voting || loading) return;
    setVoting(true);
    setError("");
    try {
      setResults(await postPollService.vote(postId, optionIndex));
    } catch (voteError) {
      setError(voteError.message || "Your vote could not be saved.");
    } finally {
      setVoting(false);
    }
  };

  const pollOptions = Array.isArray(poll?.options) ? poll.options : [];
  const displayedOptions = results?.options || pollOptions.map((text, index) => ({
    index,
    text,
    votes: 0,
  }));
  const selectedOption = results?.selectedOption;
  const hasVoted = Number.isInteger(selectedOption);
  const endsAt = results?.endsAt || poll?.ends_at;
  const expired = Boolean(endsAt && new Date(endsAt).getTime() <= Date.now());
  const showResults = hasVoted || expired;
  const totalVotes = results?.totalVotes || 0;
  const canVote = Boolean(currentUser?.id) && !expired && !loading && !voting;

  return (
    <section className="post-poll-card" aria-label="Poll">
      <div className="post-poll-card-topline">
        <span className="post-poll-card-icon"><BarChart3 size={16} /></span>
        <span className="post-poll-card-label">COMMUNITY POLL</span>
        <span className={`post-poll-card-status${expired ? " ended" : ""}`}>
          <i />{expired ? "ENDED" : "OPEN"}
        </span>
      </div>
      <h3 className="post-poll-card-question">{results?.question || poll?.question}</h3>

      <div className="post-poll-card-options">
        {displayedOptions.map((option) => {
          const percentage = totalVotes > 0 ? Math.round((option.votes / totalVotes) * 100) : 0;
          const isSelected = selectedOption === option.index;
          const optionClass = [
            "post-poll-card-option",
            showResults ? "results" : "",
            isSelected ? "selected" : "",
            canVote ? "interactive" : "",
          ].filter(Boolean).join(" ");

          return (
            <button
              key={option.index}
              type="button"
              className={optionClass}
              onClick={() => handleVote(option.index)}
              disabled={!canVote}
              aria-pressed={isSelected}
              aria-label={showResults
                ? `${option.text}, ${percentage} percent, ${option.votes} votes`
                : `Vote for ${option.text}`}
            >
              {showResults && (
                <span className="post-poll-card-bar" style={{ width: `${percentage}%` }} />
              )}
              <span className="post-poll-card-option-copy">
                <span className="post-poll-card-choice-mark">
                  {isSelected ? <Check size={13} /> : null}
                </span>
                <span>{option.text}</span>
              </span>
              {showResults && (
                <span className="post-poll-card-percentage">{percentage}%</span>
              )}
            </button>
          );
        })}
      </div>

      <footer className="post-poll-card-footer">
        <span>{totalVotes.toLocaleString()} {totalVotes === 1 ? "vote" : "votes"}</span>
        {endsAt && (
          <span className="post-poll-card-ending">
            <Clock3 size={13} /> {expired ? "Poll ended" : `Ends ${new Date(endsAt).toLocaleDateString()}`}
          </span>
        )}
        {loading && <LoaderCircle size={14} className="post-poll-card-spinner" aria-label="Loading poll" />}
      </footer>
      {!currentUser?.id && !expired && (
        <div className="post-poll-card-sign-in"><LockKeyhole size={13} /> Sign in to vote</div>
      )}
      {error && (
        <div className="post-poll-card-error" role="alert">
          {error}
          <button type="button" onClick={loadResults} disabled={loading}>Retry</button>
        </div>
      )}

      <style>{CARD_CSS}</style>
    </section>
  );
};

const CARD_CSS = `
.post-poll-card{position:relative;box-sizing:border-box;margin:14px 14px 16px;padding:18px;border:1px solid rgba(163,230,53,.2);border-radius:18px;overflow:hidden;background:radial-gradient(ellipse at 100% 0%,rgba(132,204,22,.1),transparent 42%),linear-gradient(145deg,#141914,#0d100e 70%);color:#f3f6ef;font-family:inherit}
.post-poll-card:before{content:"";position:absolute;inset:0 auto 0 0;width:2px;background:linear-gradient(180deg,#d9f99d,#65a30d 72%,transparent)}
.post-poll-card-topline{display:flex;align-items:center;gap:8px}
.post-poll-card-icon{display:grid;place-items:center;width:30px;height:30px;border:1px solid rgba(190,242,100,.24);border-radius:10px;background:rgba(132,204,22,.11);color:#bef264}
.post-poll-card-label{color:#a3e635;font-size:9px;font-weight:850;letter-spacing:.16em}
.post-poll-card-status{display:flex;align-items:center;gap:5px;margin-left:auto;padding:5px 8px;border:1px solid rgba(163,230,53,.2);border-radius:99px;color:#b5ed65;font-size:8px;font-weight:800;letter-spacing:.1em}
.post-poll-card-status i{width:5px;height:5px;border-radius:50%;background:#a3e635;box-shadow:0 0 8px rgba(163,230,53,.7)}
.post-poll-card-status.ended{border-color:rgba(255,255,255,.12);color:#899187}
.post-poll-card-status.ended i{background:#6b7280;box-shadow:none}
.post-poll-card-question{margin:12px 0 15px;font-size:16px;line-height:1.45;font-weight:740;letter-spacing:-.01em;white-space:pre-wrap;overflow-wrap:anywhere}
.post-poll-card-options{display:grid;gap:8px}
.post-poll-card-option{position:relative;display:flex;align-items:center;justify-content:space-between;gap:10px;min-height:44px;width:100%;padding:0 12px;overflow:hidden;border:1px solid rgba(255,255,255,.1);border-radius:11px;background:rgba(255,255,255,.035);color:#e2e8dd;text-align:left;font-family:inherit;font-size:13px;font-weight:500;cursor:default}
.post-poll-card-option.interactive{cursor:pointer;transition:border-color .16s,background .16s,transform .16s}
.post-poll-card-option.interactive:hover:not(:disabled){transform:translateY(-1px);border-color:rgba(190,242,100,.52);background:rgba(132,204,22,.08)}
.post-poll-card-option:disabled{opacity:1}
.post-poll-card-option.selected{border-color:rgba(190,242,100,.48)}
.post-poll-card-option-copy{position:relative;z-index:1;display:flex;align-items:center;gap:9px;min-width:0;overflow-wrap:anywhere}
.post-poll-card-choice-mark{display:grid;place-items:center;flex:0 0 19px;width:19px;height:19px;border:1px solid rgba(255,255,255,.2);border-radius:50%;color:#0a0c08}
.post-poll-card-option.selected .post-poll-card-choice-mark{border-color:#bef264;background:#bef264}
.post-poll-card-bar{position:absolute;inset:0 auto 0 0;background:linear-gradient(90deg,rgba(132,204,22,.25),rgba(163,230,53,.09));transition:width .45s cubic-bezier(.2,.8,.2,1)}
.post-poll-card-percentage{position:relative;z-index:1;flex:0 0 auto;color:#c5d2ba;font-size:12px;font-weight:800}
.post-poll-card-footer{display:flex;align-items:center;gap:12px;margin-top:12px;color:#899386;font-size:11px}
.post-poll-card-ending{display:flex;align-items:center;gap:5px}
.post-poll-card-ending svg{color:#a3e635}
.post-poll-card-spinner{margin-left:auto;color:#a3e635;animation:postPollSpin .9s linear infinite}
.post-poll-card-sign-in{display:flex;align-items:center;gap:5px;margin-top:10px;color:#788174;font-size:10px}
.post-poll-card-sign-in svg{color:#a3e635}
.post-poll-card-error{display:flex;align-items:center;justify-content:space-between;gap:10px;margin-top:10px;color:#fca5a5;font-size:11px}
.post-poll-card-error button{border:0;background:transparent;color:#bef264;font-family:inherit;font-size:11px;font-weight:600;cursor:pointer}
@keyframes postPollSpin{to{transform:rotate(360deg)}}
@media(max-width:520px){.post-poll-card{margin:12px 10px 14px;padding:15px}.post-poll-card-question{font-size:15px}}
`;

export default PostPollCard;
