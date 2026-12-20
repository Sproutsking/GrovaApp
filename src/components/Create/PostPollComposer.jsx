import React from "react";
import { BarChart3, Clock3, Plus, Trash2, X } from "lucide-react";
import { MAX_POLL_VOTE_COST_EP, validatePostPollDraft } from "../../services/home/postPoll";

const PostPollComposer = ({ value, onChange, disabled = false }) => {
  if (!value) {
    return (
      <>
        <button
          type="button"
          className="post-poll-add"
          onClick={() => onChange({
            question: "",
            options: ["", ""],
            durationHours: 72,
            chargeEp: false,
            voteCostEP: 0,
          })}
          disabled={disabled}
        >
          <span className="post-poll-add-icon"><BarChart3 size={17} /></span>
          <span className="post-poll-add-copy">
            <strong>Add a poll</strong>
            <small>Invite people to weigh in on your post</small>
          </span>
          <Plus size={18} />
        </button>
        <style>{COMPOSER_CSS}</style>
      </>
    );
  }

  const validation = validatePostPollDraft(value);
  const update = (changes) => onChange({ ...value, ...changes });
  const updateOption = (index, option) => {
    const options = [...value.options];
    options[index] = option;
    update({ options });
  };

  return (
    <section className="post-poll-composer" aria-label="Create a poll">
      <header className="post-poll-composer-head">
        <div className="post-poll-composer-brand">
          <span className="post-poll-add-icon"><BarChart3 size={17} /></span>
          <span>
            <strong>Create a poll</strong>
            <small>One choice per person · votes can be changed</small>
          </span>
        </div>
        <button
          type="button"
          className="post-poll-remove"
          onClick={() => onChange(null)}
          disabled={disabled}
          aria-label="Remove poll"
        >
          <X size={17} />
        </button>
      </header>

      <label className="post-poll-field-label" htmlFor="post-poll-question">Your question</label>
      <textarea
        id="post-poll-question"
        className="post-poll-question"
        value={value.question}
        onChange={(event) => update({ question: event.target.value })}
        placeholder="What would you like to ask?"
        maxLength={180}
        rows={2}
        disabled={disabled}
      />
      <div className="post-poll-character-count">{value.question.length}/180</div>

      <div className="post-poll-options-heading">
        <span className="post-poll-field-label">Answer options</span>
        <span>{value.options.length}/6</span>
      </div>
      <div className="post-poll-option-list">
        {value.options.map((option, index) => (
          <div className="post-poll-option-input" key={index}>
            <span className="post-poll-option-letter">{String.fromCharCode(65 + index)}</span>
            <input
              value={option}
              onChange={(event) => updateOption(index, event.target.value)}
              placeholder={`Option ${index + 1}`}
              maxLength={100}
              aria-label={`Poll option ${index + 1}`}
              disabled={disabled}
            />
            {value.options.length > 2 && (
              <button
                type="button"
                className="post-poll-option-delete"
                onClick={() => update({ options: value.options.filter((_, optionIndex) => optionIndex !== index) })}
                disabled={disabled}
                aria-label={`Remove option ${index + 1}`}
              >
                <Trash2 size={15} />
              </button>
            )}
          </div>
        ))}
      </div>
      {value.options.length < 6 && (
        <button
          type="button"
          className="post-poll-option-add"
          onClick={() => update({ options: [...value.options, ""] })}
          disabled={disabled}
        >
          <Plus size={15} /> Add another option
        </button>
      )}

      <div className="post-poll-duration">
        <span className="post-poll-duration-label"><Clock3 size={15} /> Poll duration</span>
        <select
          value={value.durationHours ?? "never"}
          onChange={(event) => update({
            durationHours: event.target.value === "never" ? null : Number(event.target.value),
          })}
          disabled={disabled}
          aria-label="Poll duration"
        >
          <option value="24">1 day</option>
          <option value="72">3 days</option>
          <option value="168">7 days</option>
          <option value="never">No end date</option>
        </select>
      </div>
      <label className="post-poll-ep-toggle">
        <input
          type="checkbox"
          checked={Boolean(value.chargeEp)}
          onChange={(event) => update({ chargeEp: event.target.checked })}
          disabled={disabled}
        />
        <span className="post-poll-ep-toggle-copy">
          <strong>Charge EP to vote</strong>
          <small>The creator receives this price; Xeevia's protocol fee is added to the voter's total. Changing a vote is free.</small>
        </span>
      </label>
      {value.chargeEp && (
        <label className="post-poll-vote-cost">
          <span>
            <strong>Price per vote</strong>
            <small>Creator receives this amount</small>
          </span>
          <span className="post-poll-vote-cost-input">
            <input
              type="number"
              min="1"
              max={MAX_POLL_VOTE_COST_EP}
              step="1"
              inputMode="numeric"
              value={value.voteCostEP || ""}
              onChange={(event) => update({ voteCostEP: event.target.value === "" ? 0 : Number(event.target.value) })}
              aria-label="EP price per vote"
              disabled={disabled}
            />
            <span>EP</span>
          </span>
        </label>
      )}
      {validation.error && <p className="post-poll-validation" role="status">{validation.error}</p>}

      <div className="post-poll-mini-preview" aria-label="Poll preview">
        <div className="post-poll-mini-preview-title"><BarChart3 size={14} /> LIVE PREVIEW</div>
        <strong>{value.question.trim() || "Your poll question will appear here"}</strong>
        <div className="post-poll-mini-preview-options">
          {value.options.slice(0, 3).map((option, index) => (
            <span key={index}>{option.trim() || `Option ${index + 1}`}</span>
          ))}
          {value.options.length > 3 && <small>+{value.options.length - 3} more</small>}
        </div>
      </div>

      <style>{COMPOSER_CSS}</style>
    </section>
  );
};

const COMPOSER_CSS = `
.post-poll-add,.post-poll-composer{box-sizing:border-box;width:100%;border:1px solid rgba(163,230,53,.2);border-radius:18px;background:radial-gradient(ellipse at 100% 0%,rgba(132,204,22,.1),transparent 42%),linear-gradient(145deg,#151914,#101211 70%);color:#f4f7ef;font-family:inherit}
.post-poll-add{display:flex;align-items:center;gap:12px;padding:14px 16px;text-align:left;cursor:pointer;transition:border-color .2s,transform .2s,background .2s}
.post-poll-add:hover:not(:disabled){border-color:rgba(163,230,53,.52);transform:translateY(-1px);background-color:#171d13}
.post-poll-add:disabled,.post-poll-remove:disabled,.post-poll-option-input button:disabled,.post-poll-option-add:disabled{opacity:.55;cursor:not-allowed}
.post-poll-add-icon{display:grid;place-items:center;flex:0 0 38px;width:38px;height:38px;border:1px solid rgba(190,242,100,.25);border-radius:12px;background:rgba(132,204,22,.12);color:#bef264}
.post-poll-add-copy,.post-poll-composer-brand>span:last-child{display:grid;gap:3px;flex:1}
.post-poll-add-copy strong,.post-poll-composer-brand strong{font-size:14px;font-weight:750;letter-spacing:.01em}
.post-poll-add-copy small,.post-poll-composer-brand small{color:#97a08e;font-size:12px}
.post-poll-add>svg{color:#bef264}
.post-poll-composer{padding:17px}
.post-poll-composer-head{display:flex;align-items:center;justify-content:space-between;margin-bottom:18px}
.post-poll-composer-brand{display:flex;align-items:center;gap:11px}
.post-poll-remove,.post-poll-option-delete{display:grid;place-items:center;border:0;background:transparent;color:#899185;cursor:pointer}
.post-poll-remove{width:34px;height:34px;border-radius:10px}
.post-poll-remove:hover,.post-poll-option-delete:hover{background:rgba(255,255,255,.07);color:#fff}
.post-poll-field-label{display:block;color:#dce4d5;font-size:12px;font-weight:700;letter-spacing:.035em;margin-bottom:7px}
.post-poll-question,.post-poll-option-input input{box-sizing:border-box;width:100%;border:1px solid #30372e;border-radius:11px;background:rgba(5,8,5,.62);color:#f4f7ef;font:inherit;outline:none;transition:border-color .2s,box-shadow .2s}
.post-poll-question{padding:11px 12px;min-height:64px;resize:vertical;font-size:14px;line-height:1.45}
.post-poll-question:focus,.post-poll-option-input input:focus{border-color:rgba(190,242,100,.65);box-shadow:0 0 0 3px rgba(132,204,22,.1)}
.post-poll-question::placeholder,.post-poll-option-input input::placeholder{color:#697164}
.post-poll-character-count{margin-top:5px;text-align:right;color:#70796d;font-size:10px}
.post-poll-options-heading{display:flex;align-items:center;justify-content:space-between;margin-top:16px}
.post-poll-options-heading>span:last-child{color:#7d8878;font-size:11px}
.post-poll-option-list{display:grid;gap:8px}
.post-poll-option-input{display:flex;align-items:center;gap:9px}
.post-poll-option-letter{display:grid;place-items:center;flex:0 0 27px;width:27px;height:27px;border:1px solid rgba(163,230,53,.18);border-radius:9px;color:#bef264;font-size:11px;font-weight:800}
.post-poll-option-input input{height:42px;padding:0 11px;font-size:13px}
.post-poll-option-delete{flex:0 0 30px;height:30px;border-radius:8px}
.post-poll-option-add{display:inline-flex;align-items:center;gap:6px;margin:10px 0 0;padding:5px 0;border:0;background:transparent;color:#bef264;font-family:inherit;font-size:12px;font-weight:600;cursor:pointer}
.post-poll-duration{display:flex;align-items:center;justify-content:space-between;gap:12px;margin-top:16px;padding:11px 12px;border:1px solid #293027;border-radius:11px;background:rgba(0,0,0,.2)}
.post-poll-duration-label{display:flex;align-items:center;gap:7px;color:#b9c3b2;font-size:12px;font-weight:650}
.post-poll-duration-label svg{color:#a3e635}
.post-poll-duration select{max-width:145px;border:0;background:transparent;color:#eff5e8;font-family:inherit;font-size:12px;font-weight:600;outline:none}
.post-poll-duration select option{background:#151914;color:#fff}
.post-poll-ep-toggle{display:flex;align-items:flex-start;gap:10px;margin-top:12px;padding:12px;border:1px solid rgba(163,230,53,.17);border-radius:11px;background:rgba(132,204,22,.045);cursor:pointer}
.post-poll-ep-toggle input{flex:0 0 auto;width:16px;height:16px;margin:2px 0 0;accent-color:#84cc16}
.post-poll-ep-toggle-copy,.post-poll-vote-cost>span:first-child{display:grid;gap:4px}
.post-poll-ep-toggle-copy strong,.post-poll-vote-cost strong{color:#e5eddf;font-size:12px}
.post-poll-ep-toggle-copy small,.post-poll-vote-cost small{color:#899386;font-size:10px;line-height:1.45}
.post-poll-vote-cost{display:flex;align-items:center;justify-content:space-between;gap:12px;margin-top:9px;padding:10px 12px;border:1px solid #293027;border-radius:11px;background:rgba(0,0,0,.2)}
.post-poll-vote-cost-input{display:flex;align-items:center;gap:7px;color:#bef264;font-size:12px;font-weight:800}
.post-poll-vote-cost-input input{box-sizing:border-box;width:100px;height:37px;padding:0 8px;border:1px solid #3b4933;border-radius:8px;background:#0a0d09;color:#f4f7ef;font-family:inherit;font-size:13px;font-weight:600;text-align:right}
.post-poll-vote-cost-input input:focus{outline:2px solid rgba(190,242,100,.35)}
.post-poll-validation{margin:9px 0 0;color:#fca5a5;font-size:11px}
.post-poll-mini-preview{margin-top:15px;padding:13px;border:1px solid rgba(255,255,255,.07);border-radius:13px;background:rgba(0,0,0,.24)}
.post-poll-mini-preview-title{display:flex;align-items:center;gap:6px;margin-bottom:8px;color:#a3e635;font-size:9px;font-weight:850;letter-spacing:.14em}
.post-poll-mini-preview>strong{display:block;margin-bottom:9px;font-size:13px;line-height:1.4}
.post-poll-mini-preview-options{display:grid;grid-template-columns:repeat(2,minmax(0,1fr));gap:6px}
.post-poll-mini-preview-options span,.post-poll-mini-preview-options small{overflow:hidden;padding:7px 8px;border:1px solid rgba(255,255,255,.09);border-radius:8px;color:#aeb8a7;font-size:10px;text-overflow:ellipsis;white-space:nowrap}
@media(max-width:520px){.post-poll-composer{padding:14px}.post-poll-mini-preview-options{grid-template-columns:1fr}}
`;

export default PostPollComposer;
