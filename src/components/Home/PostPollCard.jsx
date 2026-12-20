import React, { useCallback, useEffect, useState } from "react";
import { BarChart3, Check, Clock3, LoaderCircle, LockKeyhole } from "lucide-react";
import postPollService from "../../services/home/postPollService";

const PostPollCard = ({ postId, poll, currentUser, creatorId }) => {
  const [results, setResults] = useState(null);
  const [loading, setLoading] = useState(true);
  const [voting, setVoting] = useState(false);
  const [error, setError] = useState("");
  const [pendingVoteOption, setPendingVoteOption] = useState(null);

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
      setPendingVoteOption(null);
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
  const voteCostEP = Number(results?.voteCostEP ?? poll?.vote_cost_ep ?? 0);
  const voteFeeEP = Number(results?.voteFeeEP ?? 0);
  const totalCostEP = Number(results?.totalCostEP ?? (voteCostEP + voteFeeEP));
  const isCreator = Boolean(results?.isCreator || (currentUser?.id && creatorId === currentUser.id));
  const endsAt = results?.endsAt || poll?.ends_at;
  const expired = Boolean(endsAt && new Date(endsAt).getTime() <= Date.now());
  const showResults = hasVoted || expired;
  const totalVotes = results?.totalVotes || 0;
  const canVote = Boolean(currentUser?.id) && Boolean(results) && !expired && !loading && !voting;

  const handleOptionClick = (optionIndex) => {
    if (!canVote) return;
    if (voteCostEP > 0 && !hasVoted && !isCreator) {
      setPendingVoteOption(optionIndex);
      return;
    }
    handleVote(optionIndex);
  };
  const confirmVote = () => {
    if (pendingVoteOption === null) return;
    handleVote(pendingVoteOption);
  };
  const formatEP = (amount) => Number(amount).toLocaleString(undefined, { maximumFractionDigits: 4 });

  return (
    <section className="post-poll-card" aria-label="Poll">
      <div className="post-poll-card-topline">
        <span className="post-poll-card-icon"><BarChart3 size={16} /></span>
        <span className="post-poll-card-label">
          <strong>COMMUNITY POLL</strong>
          <small>GROVA · YOUR VOICE COUNTS</small>
        </span>
        <span className={`post-poll-card-status${expired ? " ended" : ""}`}>
          <i />{expired ? "ENDED" : "OPEN"}
        </span>
      </div>
      <h3 className="post-poll-card-question">{results?.question || poll?.question}</h3>
      <div className="post-poll-card-price">
        {voteCostEP > 0
          ? isCreator
            ? "Creator votes are free"
            : `${formatEP(voteCostEP)} EP per vote + Xeevia fee`
          : "Free to vote"}
        {hasVoted && voteCostEP > 0 && <span> · vote changes are free</span>}
      </div>
      {!showResults && !expired && (
        <div className="post-poll-card-instruction">Choose one answer</div>
      )}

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
              onClick={() => handleOptionClick(option.index)}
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
              {showResults && (
                <span className="post-poll-card-vote-count">
                  {option.votes} {option.votes === 1 ? "vote" : "votes"}
                </span>
              )}
              {isSelected && showResults && <span className="post-poll-card-your-vote">YOUR VOTE</span>}
            </button>
          );
        })}
      </div>

      {pendingVoteOption !== null && (
        <div className="post-poll-vote-confirm" role="dialog" aria-label="Confirm paid poll vote">
          <strong>Confirm your vote</strong>
          <p>
            Your choice: {displayedOptions.find((option) => option.index === pendingVoteOption)?.text}
          </p>
          <div className="post-poll-vote-breakdown">
            <span>Poll creator receives <b>{formatEP(voteCostEP)} EP</b></span>
            <span>Xeevia protocol fee <b>{formatEP(voteFeeEP)} EP</b></span>
            <strong>Total charged <b>{formatEP(totalCostEP)} EP</b></strong>
          </div>
          <small>You can change your choice later without another charge.</small>
          <div className="post-poll-vote-confirm-actions">
            <button type="button" onClick={confirmVote} disabled={voting}>
              {voting ? "Processing…" : `Confirm · ${formatEP(totalCostEP)} EP`}
            </button>
            <button type="button" onClick={() => setPendingVoteOption(null)} disabled={voting}>
              Cancel
            </button>
          </div>
        </div>
      )}

      <footer className="post-poll-card-footer">
        <span className="post-poll-card-total">
          <span className="post-poll-card-total-dot" />
          {totalVotes.toLocaleString()} {totalVotes === 1 ? "vote cast" : "votes cast"}
        </span>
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
.post-poll-card{position:relative;isolation:isolate;box-sizing:border-box;margin:14px 14px 16px;padding:19px;border:1px solid rgba(190,242,100,.17);border-radius:20px;overflow:hidden;background:radial-gradient(ellipse at 92% -12%,rgba(163,230,53,.14),transparent 44%),radial-gradient(ellipse at 0% 100%,rgba(132,204,22,.055),transparent 40%),linear-gradient(145deg,#141812 0%,#10120f 52%,#0d0f0d 100%);box-shadow:0 14px 34px rgba(0,0,0,.24),inset 0 1px 0 rgba(255,255,255,.045);color:#f3f6ef;font-family:inherit}
.post-poll-card-topline{display:flex;align-items:center;gap:10px}
.post-poll-card-icon{display:grid;place-items:center;flex:0 0 36px;width:36px;height:36px;border:1px solid rgba(190,242,100,.24);border-radius:12px;background:linear-gradient(145deg,rgba(163,230,53,.18),rgba(132,204,22,.07));box-shadow:inset 0 1px 0 rgba(255,255,255,.08),0 4px 12px rgba(0,0,0,.15);color:#bef264}
.post-poll-card-label{display:grid;gap:3px}
.post-poll-card-label strong{color:#c3ef79;font-size:9px;font-weight:850;letter-spacing:.15em}
.post-poll-card-label small{color:#737e6c;font-size:8px;font-weight:650;letter-spacing:.08em}
.post-poll-card-status{display:flex;align-items:center;gap:6px;margin-left:auto;padding:6px 9px;border:1px solid rgba(163,230,53,.2);border-radius:99px;background:rgba(132,204,22,.07);color:#c5ec83;font-size:8px;font-weight:800;letter-spacing:.1em}
.post-poll-card-status i{width:6px;height:6px;border-radius:50%;background:#a3e635;box-shadow:0 0 10px rgba(163,230,53,.7)}
.post-poll-card-status.ended{border-color:rgba(255,255,255,.1);background:rgba(255,255,255,.035);color:#899187}
.post-poll-card-status.ended i{background:#6b7280;box-shadow:none}
.post-poll-card-question{margin:16px 0 10px;font-size:17px;line-height:1.48;font-weight:720;letter-spacing:-.025em;white-space:pre-wrap;overflow-wrap:anywhere}
.post-poll-card-price{display:inline-flex;align-items:center;min-height:23px;margin:0 0 13px;padding:0 8px;border:1px solid rgba(190,242,100,.12);border-radius:7px;background:rgba(132,204,22,.055);color:#b4d987;font-size:10px;font-weight:650}
.post-poll-card-price span{color:#7f8a78;font-weight:500}
.post-poll-card-instruction{margin:0 0 8px;color:#7f8978;font-size:10px;font-weight:600;letter-spacing:.025em}
.post-poll-card-options{display:grid;gap:8px}
.post-poll-card-option{position:relative;display:flex;align-items:center;justify-content:space-between;gap:9px;min-height:48px;width:100%;padding:0 13px;overflow:hidden;border:1px solid rgba(255,255,255,.09);border-radius:13px;background:linear-gradient(145deg,rgba(255,255,255,.045),rgba(255,255,255,.018));color:#e2e8dd;text-align:left;font-family:inherit;font-size:13px;font-weight:550;cursor:default;isolation:isolate;transition:border-color .18s,background .18s,transform .18s,box-shadow .18s}
.post-poll-card-option.results:before{content:"";position:absolute;inset:3px;border-radius:9px;background:rgba(4,8,4,.22);box-shadow:inset 0 1px 0 rgba(255,255,255,.025);z-index:0}
.post-poll-card-option.interactive{cursor:pointer}
.post-poll-card-option.interactive:hover:not(:disabled){transform:translateY(-1px);border-color:rgba(190,242,100,.42);background:linear-gradient(110deg,rgba(132,204,22,.09),rgba(255,255,255,.025));box-shadow:0 5px 15px rgba(0,0,0,.16)}
.post-poll-card-option:disabled{opacity:1}
.post-poll-card-option.selected{border-color:rgba(190,242,100,.5);box-shadow:0 0 0 1px rgba(190,242,100,.06),0 0 20px rgba(132,204,22,.08)}
.post-poll-card-option-copy{position:relative;z-index:1;display:flex;align-items:center;gap:10px;min-width:0;overflow-wrap:anywhere}
.post-poll-card-choice-mark{display:grid;place-items:center;flex:0 0 19px;width:19px;height:19px;border:1px solid rgba(255,255,255,.22);border-radius:50%;background:rgba(0,0,0,.12);color:#11160c;transition:background .18s,border-color .18s}
.post-poll-card-option.selected .post-poll-card-choice-mark{border-color:#c3ef79;background:#c3ef79;box-shadow:0 0 12px rgba(163,230,53,.18)}
.post-poll-card-bar{position:absolute;inset:0 auto 0 0;z-index:0;max-width:100%;border-radius:12px;background:linear-gradient(100deg,rgba(101,163,13,.34) 0%,rgba(132,204,22,.25) 54%,rgba(190,242,100,.17) 100%);box-shadow:inset 0 1px 0 rgba(217,249,157,.14),inset 0 -1px 0 rgba(101,163,13,.16),0 0 18px rgba(132,204,22,.06);transition:width .5s cubic-bezier(.2,.8,.2,1)}
.post-poll-card-option.selected .post-poll-card-bar{background:linear-gradient(100deg,rgba(101,163,13,.4) 0%,rgba(132,204,22,.3) 54%,rgba(190,242,100,.2) 100%)}
.post-poll-card-percentage{position:relative;z-index:1;flex:0 0 auto;min-width:38px;padding:4px 7px;border:1px solid rgba(190,242,100,.15);border-radius:99px;background:rgba(8,12,7,.55);color:#d9f99d;font-size:11px;font-weight:850;text-align:center;font-variant-numeric:tabular-nums}
.post-poll-card-vote-count{position:absolute;right:12px;bottom:4px;z-index:1;color:#85917c;font-size:8px;font-weight:550;opacity:0;transition:opacity .15s}
.post-poll-card-option.results{min-height:55px;padding-bottom:5px}
.post-poll-card-option.results .post-poll-card-vote-count{opacity:1}
.post-poll-card-your-vote{position:absolute;right:12px;bottom:4px;z-index:1;color:#c8ed8c;font-size:7px;font-weight:850;letter-spacing:.1em}
.post-poll-card-option.selected .post-poll-card-vote-count{right:70px}
.post-poll-card-option.selected .post-poll-card-percentage{align-self:flex-start;margin-top:8px}
.post-poll-card-option.selected .post-poll-card-your-vote{bottom:5px}
.post-poll-vote-confirm{margin-top:11px;padding:13px;border:1px solid rgba(190,242,100,.32);border-radius:12px;background:rgba(132,204,22,.075)}
.post-poll-vote-confirm>strong{font-size:13px}
.post-poll-vote-confirm>p{margin:6px 0 9px;color:#dce6d5;font-size:12px}
.post-poll-vote-breakdown{display:grid;gap:5px;padding:9px 10px;border-radius:8px;background:rgba(0,0,0,.24);color:#aab5a2;font-size:10px}
.post-poll-vote-breakdown span,.post-poll-vote-breakdown>strong{display:flex;justify-content:space-between;gap:10px}
.post-poll-vote-breakdown b{color:#ecf4e4;font-weight:700}
.post-poll-vote-breakdown>strong{padding-top:5px;border-top:1px solid rgba(255,255,255,.09);color:#bef264;font-size:11px}
.post-poll-vote-confirm>small{display:block;margin-top:8px;color:#899386;font-size:10px}
.post-poll-vote-confirm-actions{display:flex;gap:8px;margin-top:10px}
.post-poll-vote-confirm-actions button{min-height:34px;padding:0 10px;border:1px solid rgba(190,242,100,.4);border-radius:8px;background:#84cc16;color:#10140c;font-family:inherit;font-size:11px;font-weight:700;cursor:pointer}
.post-poll-vote-confirm-actions button+button{border-color:rgba(255,255,255,.12);background:transparent;color:#bec8b7}
.post-poll-vote-confirm-actions button:disabled{opacity:.6;cursor:wait}
.post-poll-card-footer{display:flex;align-items:center;gap:10px;margin-top:14px;color:#899386;font-size:10px}
.post-poll-card-total{display:flex;align-items:center;gap:6px;color:#aab5a2;font-weight:650}
.post-poll-card-total-dot{width:5px;height:5px;border-radius:50%;background:#9cd849}
.post-poll-card-ending{display:flex;align-items:center;gap:5px}
.post-poll-card-ending svg{color:#a3e635}
.post-poll-card-spinner{margin-left:auto;color:#a3e635;animation:postPollSpin .9s linear infinite}
.post-poll-card-sign-in{display:flex;align-items:center;gap:5px;margin-top:10px;color:#788174;font-size:10px}
.post-poll-card-sign-in svg{color:#a3e635}
.post-poll-card-error{display:flex;align-items:center;justify-content:space-between;gap:10px;margin-top:10px;color:#fca5a5;font-size:11px}
.post-poll-card-error button{border:0;background:transparent;color:#bef264;font-family:inherit;font-size:11px;font-weight:600;cursor:pointer}
@keyframes postPollSpin{to{transform:rotate(360deg)}}
@media(max-width:520px){.post-poll-card{margin:12px 10px 14px;padding:15px;border-radius:17px}.post-poll-card-question{font-size:15px}.post-poll-card-option{min-height:46px}.post-poll-card-footer{flex-wrap:wrap;row-gap:7px}}
`;

export default PostPollCard;
