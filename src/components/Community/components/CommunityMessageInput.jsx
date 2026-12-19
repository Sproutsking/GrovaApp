import React, { useState, useRef, useCallback, useEffect, useLayoutEffect } from "react";
import ReactDOM from "react-dom";
import { Send, Plus, X, Eye, Palette } from "lucide-react";
import MediaPopup from "../../Messages/MediaPopup";
import VoiceNoteControl from "../../Messages/VoiceNoteControl";
import { validateMessageAttachments } from "../../../services/messages/attachmentPolicy";
import { createCommunityMention } from "../communityMentions";

const ANNOUNCEMENT_BORDER_STYLES = [
  { id: "solid", label: "Solid" },
  { id: "double", label: "Double" },
  { id: "dashed", label: "Dashed" },
  { id: "glow", label: "Glow" },
];

const ANNOUNCEMENT_COLORS = ["#9cff00", "#38bdf8", "#f59e0b", "#f472b6", "#a78bfa"];

const CommunityMessageInput = ({ 
  value, 
  onChange, 
  onSend, 
  disabled = false,
  placeholder = "Type a message...",
  editingMessage = null,
  onCancelEdit = null,
  typingUsers = [],
  replyTo = null,
  onCancelReply = null,
  members = [],
  roles = [],
  channels = [],
  onMentionSelect = null,
  channelType = "text",
  canManageAnnouncement = true,
  canAttachFiles = true,
  canSendVoiceNotes = true,
  focusOnMount = false,
}) => {
  const [showMediaPopup, setShowMediaPopup] = useState(false);
  const [triggerRect, setTriggerRect] = useState(null);
  const [selectedEmojis, setSelectedEmojis] = useState([]);
  const [selectedGif, setSelectedGif] = useState(null);
  const [selectedMeme, setSelectedMeme] = useState(null);
  const [selectedFiles, setSelectedFiles] = useState([]);
  const [announcementTitle, setAnnouncementTitle] = useState("");
  const [announcementBorderStyle, setAnnouncementBorderStyle] = useState("solid");
  const [announcementBorderColor, setAnnouncementBorderColor] = useState("#9cff00");
  const [showAnnouncementPreview, setShowAnnouncementPreview] = useState(false);
  const sendingRef = useRef(false);
  const [isSending, setIsSending] = useState(false);
  const [isVoiceModeActive, setIsVoiceModeActive] = useState(false);
  const hasTypedText = value.length > 0;
  const isTypingMode = hasTypedText && !isVoiceModeActive;
  
  const inputRef = useRef(null);
  const plusBtnRef = useRef(null);
  const selectedFilesRef = useRef(selectedFiles);
  const mentionOptionsRef = useRef([]);
  const [mentionQuery, setMentionQuery] = useState(null);
  const [mentionCursor, setMentionCursor] = useState(0);

  selectedFilesRef.current = selectedFiles;

  useEffect(() => () => {
    selectedFilesRef.current.forEach((item) => item.previewUrl && URL.revokeObjectURL(item.previewUrl));
  }, []);

  useEffect(() => {
    if (!focusOnMount && window.matchMedia?.("(max-width: 768px)").matches) return;
    inputRef.current?.focus({ preventScroll: true });
  }, [focusOnMount]);

  useLayoutEffect(() => {
    const textarea = inputRef.current;
    if (!textarea) return;
    const maxHeight = 140;
    textarea.style.height = "auto";
    textarea.style.height = `${Math.min(Math.max(textarea.scrollHeight, 40), maxHeight)}px`;
    textarea.style.overflowY = textarea.scrollHeight > maxHeight ? "auto" : "hidden";
  }, [value]);

  const handleSend = useCallback(async (filesOverride = null, sendOptions = {}) => {
    const trimmed = sendOptions.voiceOnly ? "" : value.trim();
    const filesToSend = filesOverride || selectedFiles;
    const hasContent = trimmed || selectedEmojis.length > 0 || selectedGif || selectedMeme || filesToSend.length > 0;
    const isAnnouncementLocked = channelType === "announcement" && !canManageAnnouncement && !replyTo;

    if (!hasContent || disabled || sendingRef.current || isAnnouncementLocked
      || (filesToSend.length > 0 && !canAttachFiles && !sendOptions.voiceOnly)
      || (sendOptions.voiceOnly && !canSendVoiceNotes)) return false;

    sendingRef.current = true;
    setIsSending(true);
    const sentFiles = [...filesToSend];
    const sentFileIds = new Set(sentFiles.map((item) => item.id));
    const sentEmojiIds = new Set(selectedEmojis.map((item) => item.id));
    const sentGifId = selectedGif?.id;
    const sentMemeId = selectedMeme?.id;
    const sentAnnouncementTitle = announcementTitle.trim();

    try {
      const sent = await onSend(channelType === "announcement" && canManageAnnouncement ? {
        title: sentAnnouncementTitle,
        borderStyle: announcementBorderStyle,
        borderColor: announcementBorderColor,
      } : undefined, sentFiles, sendOptions);
      if (sent === false) return false;

      sentFiles.forEach((item) => item.previewUrl && URL.revokeObjectURL(item.previewUrl));
      if (!sendOptions.voiceOnly) {
        setSelectedEmojis((items) => items.filter((item) => !sentEmojiIds.has(item.id)));
        setSelectedGif((item) => item?.id === sentGifId ? null : item);
        setSelectedMeme((item) => item?.id === sentMemeId ? null : item);
      }
      setSelectedFiles((items) => items.filter((item) => !sentFileIds.has(item.id)));
      if (channelType === "announcement" && !sendOptions.voiceOnly) {
        setAnnouncementTitle((title) => title === sentAnnouncementTitle ? "" : title);
      }

      if (inputRef.current) inputRef.current.focus();
      return true;
    } finally {
      sendingRef.current = false;
      setIsSending(false);
    }
  }, [value, selectedEmojis, selectedGif, selectedMeme, selectedFiles, announcementTitle, announcementBorderStyle, announcementBorderColor, channelType, disabled, canManageAnnouncement, canAttachFiles, canSendVoiceNotes, replyTo, onSend]);

  const handleKeyDown = useCallback((e) => {
    if (mentionQuery && mentionOptionsRef.current.length) {
      if (e.key === "ArrowDown" || e.key === "ArrowUp") {
        e.preventDefault();
        const direction = e.key === "ArrowDown" ? 1 : -1;
        setMentionCursor((current) => (current + direction + mentionOptionsRef.current.length) % mentionOptionsRef.current.length);
        return;
      }
      if (e.key === "Enter" || e.key === "Tab") {
        e.preventDefault();
        selectMention(mentionOptionsRef.current[mentionCursor]);
        return;
      }
    }
    if (e.key === "Escape" && mentionQuery) {
      setMentionQuery(null);
      return;
    }
    if (e.key === "Enter" && !e.shiftKey) {
      e.preventDefault();
      handleSend();
    }
    if (e.key === "Escape" && editingMessage && onCancelEdit) onCancelEdit();
  }, [handleSend, editingMessage, onCancelEdit, mentionQuery, mentionCursor]);

  const handleChange = (event) => {
    const nextValue = event.target.value;
    onChange(nextValue);
    const cursor = event.target.selectionStart;
    const before = nextValue.slice(0, cursor);
    const match = before.match(/(^|\s)([@#])([^\n@#]*)$/);
    setMentionCursor(0);
    setMentionQuery(match ? { trigger: match[2], query: match[3].trim().toLowerCase(), start: cursor - match[3].length - 1, end: cursor } : null);
  };

  const mentionOptions = mentionQuery ? (mentionQuery.trigger === "#"
    ? channels.filter((channel) => channel.name.toLowerCase().includes(mentionQuery.query)).slice(0, 8).map((channel) => ({ ...channel, type: "channel" }))
    : [
      { id: "everyone", name: "everyone", type: "everyone" },
      { id: "here", name: "here", type: "here" },
      ...roles.map((role) => ({ ...role, type: "role" })),
      ...members.map((member) => ({ ...member.user, type: "user" })),
    ].filter((item) => (item.name || item.full_name || item.username || "").toLowerCase().includes(mentionQuery.query)).slice(0, 8)
  ) : [];
  mentionOptionsRef.current = mentionOptions;

  const selectMention = (item) => {
    if (!item || !mentionQuery) return;
    const replacement = createCommunityMention(item, mentionQuery.trigger);
    const before = value.slice(0, mentionQuery.start);
    const nextCursor = mentionQuery.start + replacement.length;
    onChange(`${before}${replacement}${value.slice(mentionQuery.end)}`);
    onMentionSelect?.(item, mentionQuery.trigger);
    setMentionQuery(null);
    requestAnimationFrame(() => {
      inputRef.current?.focus();
      inputRef.current?.setSelectionRange(nextCursor, nextCursor);
    });
  };

  const handlePlusClick = () => {
    if (plusBtnRef.current) {
      setTriggerRect(plusBtnRef.current.getBoundingClientRect());
    }
    setShowMediaPopup(true);
  };

  const handleEmojiSelect = (emoji) => {
    setSelectedEmojis(prev => [...prev, { id: Date.now() + Math.random(), emoji }]);
  };

  const handleGifSelect = (gif) => {
    setSelectedGif({
      id: Date.now(),
      emoji: gif.emoji || "🎬",
      title: gif.category || gif.title || "GIF"
    });
  };

  const handleMemeSelect = (meme) => {
    setSelectedMeme({
      id: Date.now(),
      emoji: meme.emoji,
      title: meme.text
    });
  };

  const handleFileSelect = (selection) => {
    if (!canAttachFiles) return;
    try {
      const files = (Array.isArray(selection) ? selection : [selection]).filter(Boolean);
      if (!files.length) return;
      validateMessageAttachments([...selectedFiles.map((item) => item.file), ...files], 10);
      setSelectedFiles((previous) => [
        ...previous,
        ...files.map((file) => ({
          id: Date.now() + Math.random(),
          file,
          name: file.name || "Attachment",
          size: (file.size / 1024).toFixed(1) + "KB",
          previewUrl: file.type?.startsWith("image/") || file.type?.startsWith("video/") ? URL.createObjectURL(file) : null,
        })),
      ]);
    } catch (error) { alert(error.message); }
  };

  const appendPastedFiles = useCallback((incomingFiles) => {
    if (!incomingFiles || !incomingFiles.length) return;
    if (!canAttachFiles) {
      alert("You do not have permission to attach media in this channel.");
      return;
    }

    const files = incomingFiles.filter(Boolean);
    if (!files.length) return;

    try {
      validateMessageAttachments([...selectedFiles.map((item) => item.file), ...files], 10);
      setSelectedFiles((prev) => [
        ...prev,
        ...files.map((file) => ({
          id: Date.now() + Math.random(),
          file,
          name: file.name || "Pasted attachment",
          size: `${(file.size / 1024).toFixed(1)}KB`,
          previewUrl: file.type?.startsWith("image/") || file.type?.startsWith("video/") ? URL.createObjectURL(file) : null,
        })),
      ]);
    } catch (error) {
      alert(error.message);
    }
  }, [canAttachFiles, selectedFiles]);

  const handlePaste = useCallback((event) => {
    const items = Array.from(event.clipboardData?.items || []);
    const pastedFiles = items
      .filter((item) => item.kind === "file")
      .map((item) => item.getAsFile())
      .filter(Boolean);

    const directFiles = Array.from(event.clipboardData?.files || []).filter(Boolean);
    const files = [...pastedFiles, ...directFiles].filter((file, index, list) => file && list.findIndex((entry) => entry && entry.name === file.name && entry.size === file.size) === index);

    if (!files.length) return;
    event.preventDefault();
    appendPastedFiles(files);
  }, [appendPastedFiles]);

  const removeEmoji = (id) => {
    setSelectedEmojis(prev => prev.filter(e => e.id !== id));
  };

  const removeGif = () => setSelectedGif(null);
  const removeMeme = () => setSelectedMeme(null);
  
  const removeFile = (id) => {
    setSelectedFiles(prev => {
      const removed = prev.find((file) => file.id === id);
      if (removed?.previewUrl) URL.revokeObjectURL(removed.previewUrl);
      return prev.filter(f => f.id !== id);
    });
  };

  const formatTypingText = () => {
    if (typingUsers.length === 0) return null;
    if (typingUsers.length === 1) return `${typingUsers[0].userName} is typing`;
    if (typingUsers.length === 2) return `${typingUsers[0].userName} and ${typingUsers[1].userName} are typing`;
    if (typingUsers.length <= 9) {
      const names = typingUsers.slice(0, 2).map(u => u.userName).join(", ");
      return `${names} and ${typingUsers.length - 2} others are typing`;
    }
    const names = typingUsers.slice(0, 2).map(u => u.userName).join(", ");
    return `${names} and many others are typing`;
  };

  const typingText = formatTypingText();
  const allMedia = [...selectedEmojis, selectedGif, selectedMeme, ...selectedFiles].filter(Boolean);
  const isAnnouncementLocked = channelType === "announcement" && !canManageAnnouncement && !replyTo;

  return (
    <div className="comm-msg-input-wrapper">
      {showMediaPopup && triggerRect && (
        <MediaPopup
          onEmojiSelect={handleEmojiSelect}
          onGifSelect={handleGifSelect}
          onMemeSelect={handleMemeSelect}
          onFileSelect={handleFileSelect}
          onClose={() => setShowMediaPopup(false)}
          triggerRect={triggerRect}
        />
      )}

      {typingText && (
        <div className="comm-typing-indicator">
          <div className="comm-typing-bubble">
            <div className="comm-typing-dots">
              <span /><span /><span />
            </div>
          </div>
          <span className="comm-typing-text">{typingText}</span>
        </div>
      )}

      {editingMessage && (
        <div className="comm-edit-banner">
          <span>Editing message</span>
          <button onClick={onCancelEdit}>Cancel</button>
        </div>
      )}

      {replyTo && (
        <div className="comm-reply-banner">
          <div className="comm-reply-banner-copy">
            <strong>Replying to {replyTo.user?.full_name || replyTo.user?.username || "member"}</strong>
            <span>{replyTo.content}</span>
          </div>
          <button onClick={onCancelReply} aria-label="Cancel reply"><X size={14} /></button>
        </div>
      )}

      {/* PREVIEW CARDS - Above input */}
      {allMedia.length > 0 && (
        <div className="comm-media-preview-bar">
          {selectedEmojis.map(item => (
            <div key={item.id} className="comm-preview-card emoji">
              <span className="comm-preview-emoji">{item.emoji}</span>
              <button className="comm-preview-remove" onClick={() => removeEmoji(item.id)}>
                <X size={12} />
              </button>
            </div>
          ))}
          
          {selectedGif && (
            <div className="comm-preview-card">
              <div className="comm-preview-icon">{selectedGif.emoji}</div>
              <div className="comm-preview-title">{selectedGif.title}</div>
              <button className="comm-preview-remove" onClick={removeGif}>
                <X size={12} />
              </button>
            </div>
          )}
          
          {selectedMeme && (
            <div className="comm-preview-card">
              <div className="comm-preview-icon">{selectedMeme.emoji}</div>
              <div className="comm-preview-title">{selectedMeme.title}</div>
              <button className="comm-preview-remove" onClick={removeMeme}>
                <X size={12} />
              </button>
            </div>
          )}
          
          {selectedFiles.map(file => (
            <div key={file.id} className="comm-preview-card">
              {file.previewUrl && file.file.type?.startsWith("image/") ? <img className="comm-preview-thumb" src={file.previewUrl} alt="" /> : file.previewUrl && file.file.type?.startsWith("video/") ? <video className="comm-preview-thumb" src={file.previewUrl} muted /> : <div className="comm-preview-icon">📎</div>}
              <div className="comm-preview-info"><div className="comm-preview-title">{file.name}</div><div className="comm-preview-size">{file.size}</div></div>
              <button className="comm-preview-remove" onClick={() => removeFile(file.id)}>
                <X size={12} />
              </button>
            </div>
          ))}
        </div>
      )}

      <div className={`comm-msg-input-bar${channelType === "announcement" ? " announcement-input" : ""}${isTypingMode ? " is-typing" : ""}${isVoiceModeActive ? " voice-mode-active" : ""}`}>
        {channelType === "announcement" && canManageAnnouncement && <>
          <div className="comm-announcement-tools">
            <div className="comm-announcement-tool-group">
              <span className="comm-announcement-tool-label"><Palette size={12} /> Border</span>
              <div className="comm-announcement-style-list">
                {ANNOUNCEMENT_BORDER_STYLES.map((style) => <button key={style.id} type="button" className={`comm-announcement-style ${announcementBorderStyle === style.id ? "selected" : ""}`} onClick={() => setAnnouncementBorderStyle(style.id)}>{style.label}</button>)}
              </div>
            </div>
            <div className="comm-announcement-colors" aria-label="Announcement border color">
              {ANNOUNCEMENT_COLORS.map((color) => <button key={color} type="button" className={`comm-announcement-color ${announcementBorderColor === color ? "selected" : ""}`} style={{ backgroundColor: color }} onClick={() => setAnnouncementBorderColor(color)} aria-label={`Use ${color} border`} />)}
            </div>
            <button type="button" className="comm-announcement-preview-btn" onClick={() => setShowAnnouncementPreview(true)}><Eye size={14} /> Preview</button>
          </div>
          <input className="comm-announcement-title" value={announcementTitle} onChange={(event) => setAnnouncementTitle(event.target.value)} placeholder="Announcement title (optional)" maxLength={150} />
        </>}
        <button
          ref={plusBtnRef}
          className={`comm-plus-btn ${showMediaPopup ? "active" : ""}`}
            onClick={handlePlusClick}
            disabled={!canAttachFiles || disabled || isAnnouncementLocked}
        >
          <Plus size={20} />
        </button>
        <VoiceNoteControl
          disabled={!canSendVoiceNotes || disabled || isSending || isAnnouncementLocked || Boolean(editingMessage) || isTypingMode}
          permissionDenied={!canSendVoiceNotes}
          onModeChange={setIsVoiceModeActive}
          onSend={(voiceNote) => handleSend([voiceNote], { voiceOnly: true })}
          ariaHidden={isTypingMode}
        />

        <textarea
          ref={inputRef}
          className="comm-textarea"
          value={value}
          onChange={handleChange}
          onKeyDown={handleKeyDown}
          onPaste={handlePaste}
          placeholder={isAnnouncementLocked ? "Locked · Reply to continue" : placeholder}
          rows={1}
          disabled={disabled || isAnnouncementLocked}
        />

        {mentionQuery && mentionOptions.length > 0 && (
          <div className="comm-mention-menu" role="listbox" aria-label="Mention suggestions">
            {mentionOptions.map((item, index) => <button key={`${item.type}-${item.id}`} role="option" aria-selected={index === mentionCursor} className={index === mentionCursor ? "selected" : ""} onMouseDown={(event) => { event.preventDefault(); selectMention(item); }}>
              <span className={`comm-mention-icon ${item.type}`}>{item.type === "user" ? (item.full_name || item.username || "?").charAt(0).toUpperCase() : item.type === "role" ? (item.icon || "♟") : item.type === "channel" ? "#" : "@"}</span>
              <span><strong>{item.name || item.full_name || item.username}</strong><small>{item.type === "user" ? `@${item.username || "user"}` : item.type}</small></span>
              <kbd>{index === mentionCursor ? "↵" : ""}</kbd>
            </button>)}
          </div>
        )}

        <button
          type="button"
          className={`comm-send-btn ${value.trim() || allMedia.length > 0 ? "active" : ""}`}
          onClick={() => handleSend()}
          disabled={(!value.trim() && allMedia.length === 0) || disabled || isSending || isAnnouncementLocked}
          aria-label="Send message"
        >
          <Send size={18} />
        </button>
      </div>

      {showAnnouncementPreview && channelType === "announcement" && ReactDOM.createPortal(
        <div className="comm-announcement-preview-overlay" onClick={() => setShowAnnouncementPreview(false)}>
          <section className="comm-announcement-preview-modal" onClick={(event) => event.stopPropagation()}>
            <header className="comm-announcement-preview-header"><div><span>Announcement preview</span><strong>How your post will appear</strong></div><button type="button" onClick={() => setShowAnnouncementPreview(false)} aria-label="Close preview"><X size={18} /></button></header>
            <div className="comm-announcement-preview-stage">
              <article className={`comm-announcement-preview-card announcement-border-${announcementBorderStyle}`} style={{ "--announcement-color": announcementBorderColor }}>
                {announcementTitle.trim() && <h3>{announcementTitle.trim()}</h3>}
                <p className="comm-announcement-preview-body">{(value.trim() || "Your announcement message will appear here.").split(/(\*\*[^*]+\*\*|__[^_]+__)/g).map((part, index) => {
                  const boldMatch = part.match(/^(?:\*\*|__)(.+)(?:\*\*|__)$/s);
                  return boldMatch ? <strong key={index}>{boldMatch[1]}</strong> : <React.Fragment key={index}>{part}</React.Fragment>;
                })}</p>
                <small>Now · You</small>
              </article>
            </div>
            <footer><button type="button" className="comm-announcement-preview-close" onClick={() => setShowAnnouncementPreview(false)}>Back to editor</button></footer>
          </section>
        </div>,
        document.body,
      )}

      <style>{`
        .comm-msg-input-wrapper {
          position: relative;
          width: 100%;
          background: var(--panel);
          border-top: 1px solid var(--surface-border);
          z-index: 1;
        }

        .comm-typing-indicator {
          display: flex;
          align-items: center;
          gap: 6px;
          padding: 4px 12px;
        }
        .comm-reply-banner{display:flex;align-items:flex-start;justify-content:space-between;gap:10px;min-width:0;width:100%;box-sizing:border-box;padding:8px 12px;border-top:1px solid rgba(156,255,0,.18);background:linear-gradient(180deg, rgba(156,255,0,.08), rgba(156,255,0,.02));color:#9cff00;box-shadow:inset 0 1px 0 rgba(255,255,255,.04)}
        .comm-reply-banner-copy{display:flex;flex:1 1 auto;flex-direction:column;gap:3px;min-width:0;overflow:hidden}.comm-reply-banner strong{font-size:calc((10px) + 1px);letter-spacing:.08em;text-transform:uppercase;overflow:hidden;text-overflow:ellipsis;white-space:nowrap}.comm-reply-banner span{display:block;min-width:0;font-size:calc((11px) + 1px);color:#c9d8c5;white-space:nowrap;overflow:hidden;text-overflow:ellipsis;padding-left:8px;border-left:2px solid rgba(156,255,0,.38);max-width:100%}.comm-reply-banner button{width:25px;height:25px;display:flex;align-items:center;justify-content:center;border:0;border-radius:7px;background:rgba(255,255,255,.06);color:#8aa68a;cursor:pointer;flex:0 0 25px}
        .comm-typing-bubble {
          padding: 4px 8px;
          background: var(--surface);
          border: 1px solid var(--surface-border);
          border-radius: 12px;
        }

        .comm-typing-dots {
          display: flex;
          gap: 3px;
        }

        .comm-typing-dots span {
          width: 5px;
          height: 5px;
          border-radius: 50%;
          background: var(--text-muted);
          animation: bounce 1.2s ease infinite;
        }

        .comm-typing-dots span:nth-child(2) { animation-delay: 0.15s; }
        .comm-typing-dots span:nth-child(3) { animation-delay: 0.3s; }

        @keyframes bounce {
          0%, 60%, 100% { transform: translateY(0); opacity: 0.4; }
          30% { transform: translateY(-3px); opacity: 1; }
        }

        .comm-typing-text {
          font-size: calc((11px) + 1px);
          color: var(--text-secondary);
          font-style: italic;
        }

        .comm-edit-banner {
          display: flex;
          align-items: center;
          justify-content: space-between;
          padding: 6px 12px;
          background: var(--accent-bg-soft);
          border-bottom: 1px solid var(--accent-border);
          font-size: calc((12px) + 1px);
          color: var(--accent);
        }

        .comm-edit-banner button {
          padding: 3px 10px;
          background: transparent;
          border: 1px solid var(--accent-border);
          border-radius: 6px;
          color: var(--accent);
          font-size: calc((11px) + 1px);
          cursor: pointer;
          transition: all 0.2s;
        }

        .comm-edit-banner button:hover {
          background: var(--accent-bg-soft);
        }

        /* PREVIEW CARDS - Above input */
        .comm-media-preview-bar {
          display: flex;
          flex-wrap: wrap;
          gap: 6px;
          padding: 8px 12px;
          border-bottom: 1px solid var(--surface-border);
          max-height: 180px;
          overflow-y: auto;
          scrollbar-width: thin;
        }

        .comm-media-preview-bar::-webkit-scrollbar { width: 4px; }
        .comm-media-preview-bar::-webkit-scrollbar-thumb { background: rgba(156, 255, 0, 0.3); }

        .comm-preview-card {
          display: flex;
          align-items: center;
          gap: 6px;
          padding: 6px 10px;
          background: var(--surface);
          border: 1px solid var(--surface-border);
          border-radius: 10px;
          max-width: 180px;
          animation: slideIn 0.2s ease-out;
        }
        .comm-preview-thumb { width: 44px; height: 44px; flex: 0 0 44px; display: block; object-fit: cover; padding: 1px; box-sizing: border-box; border-radius: 7px; background: #070907; border: 1px solid rgba(156,255,0,.24); }

        .comm-preview-card.emoji {
          padding: 4px 8px;
        }

        @keyframes slideIn {
          from { opacity: 0; transform: translateY(-5px); }
          to { opacity: 1; transform: translateY(0); }
        }

        .comm-preview-emoji {
          font-size: calc((24px) + 1px);
          line-height: 1;
        }

        .comm-preview-icon {
          font-size: calc((20px) + 1px);
          line-height: 1;
        }

        .comm-preview-info {
          flex: 1;
          min-width: 0;
        }

        .comm-preview-title {
          font-size: calc((11px) + 1px);
          font-weight: 600;
          color: var(--text);
          white-space: nowrap;
          overflow: hidden;
          text-overflow: ellipsis;
        }

        .comm-preview-size {
          font-size: calc((9px) + 1px);
          color: var(--text-secondary);
          margin-top: 1px;
        }

        .comm-preview-remove {
          width: 18px;
          height: 18px;
          border-radius: 50%;
          background: var(--danger-bg);
          border: 1px solid var(--danger-border);
          color: var(--danger);
          cursor: pointer;
          display: flex;
          align-items: center;
          justify-content: center;
          transition: all 0.2s;
          flex-shrink: 0;
        }

        .comm-preview-remove:hover {
          background: var(--danger-bg-strong);
          transform: scale(1.1);
        }

        .comm-msg-input-bar {
          position: relative;
          display: flex;
          align-items: center;
          gap: 8px;
          padding: 10px 12px;
          z-index: 3;
          touch-action: manipulation;
        }
        .comm-msg-input-bar.is-typing .voice-note-control {
          flex: 0 0 0;
          width: 0;
          min-width: 0;
          margin-right: -8px;
          overflow: hidden;
          opacity: 0;
          transition: flex-basis 0.22s ease, width 0.22s ease, margin-right 0.22s ease, opacity 0.16s ease;
        }
        .comm-msg-input-bar.voice-mode-active {
          min-height: 60px;
          padding: 8px 10px;
        }
        .comm-msg-input-bar.voice-mode-active .comm-plus-btn,
        .comm-msg-input-bar.voice-mode-active .comm-textarea,
        .comm-msg-input-bar.voice-mode-active .comm-send-btn,
        .comm-msg-input-bar.voice-mode-active .comm-announcement-tools,
        .comm-msg-input-bar.voice-mode-active .comm-announcement-title {
          display: none;
        }
        .comm-msg-input-bar.voice-mode-active .voice-note-control {
          flex: 1 1 100%;
          width: 100%;
          min-width: 0;
          min-height: 44px;
        }
        .comm-msg-input-bar.announcement-input{align-items:flex-end;flex-wrap:wrap}
        .comm-announcement-tools{order:-2;flex:1 0 100%;display:flex;align-items:center;gap:10px;min-width:0;padding:2px 0 1px}.comm-announcement-tool-group{display:flex;align-items:center;gap:7px;min-width:0}.comm-announcement-tool-label{display:inline-flex;align-items:center;gap:4px;color:var(--text-secondary);font-size:calc((10px) + 1px);font-weight:800;text-transform:uppercase;letter-spacing:.06em}.comm-announcement-style-list{display:flex;gap:4px}.comm-announcement-style,.comm-announcement-preview-btn{border:1px solid var(--surface-border);border-radius:7px;background:var(--surface);color:var(--text-secondary);font-size:calc((10px) + 1px);font-weight:700;padding:6px 8px;cursor:pointer;white-space:nowrap}.comm-announcement-style:hover,.comm-announcement-style.selected,.comm-announcement-preview-btn:hover{color:var(--accent);border-color:var(--accent-border);background:var(--accent-bg-soft)}.comm-announcement-colors{display:flex;align-items:center;gap:5px;margin-left:auto}.comm-announcement-color{width:17px;height:17px;padding:0;border:2px solid transparent;border-radius:50%;cursor:pointer;box-shadow:0 0 0 1px rgba(255,255,255,.16)}.comm-announcement-color.selected{box-shadow:0 0 0 2px var(--panel),0 0 0 4px currentColor}.comm-announcement-preview-btn{display:inline-flex;align-items:center;gap:5px;color:var(--accent)}
        .comm-announcement-title{order:-1;flex:1 0 calc(100% - 48px);min-width:0;padding:9px 12px;border:1px solid rgba(156,255,0,.24);border-radius:10px;background:rgba(0,0,0,.2);color:var(--text);font:700 13px inherit;outline:none}
        .comm-announcement-title:focus{border-color:var(--accent-border-strong);box-shadow:0 0 0 3px var(--accent-glow)}
        .comm-announcement-preview-overlay{position:fixed;inset:0;z-index:100200;display:flex;align-items:center;justify-content:center;padding:24px;background:rgba(2,5,3,.78);backdrop-filter:blur(12px)}.comm-announcement-preview-modal{width:min(680px,100%);overflow:hidden;border:1px solid var(--accent-border);border-radius:18px;background:var(--panel);box-shadow:0 24px 80px rgba(0,0,0,.65),0 0 40px var(--accent-shadow)}.comm-announcement-preview-header{display:flex;align-items:center;justify-content:space-between;gap:16px;padding:18px 20px;border-bottom:1px solid var(--surface-border)}.comm-announcement-preview-header div{display:flex;flex-direction:column;gap:3px}.comm-announcement-preview-header span{color:var(--accent);font-size:calc((10px) + 1px);font-weight:900;letter-spacing:.1em;text-transform:uppercase}.comm-announcement-preview-header strong{color:var(--text);font-size:calc((17px) + 1px)}.comm-announcement-preview-header button{display:grid;place-items:center;width:32px;height:32px;border:1px solid var(--surface-border);border-radius:8px;background:var(--surface);color:var(--text-secondary);cursor:pointer}.comm-announcement-preview-stage{min-height:250px;display:grid;place-items:center;padding:40px 28px;background:radial-gradient(circle at 50% 10%,rgba(156,255,0,.1),transparent 55%),linear-gradient(145deg,#0d1510,#090d0b)}.comm-announcement-preview-card{width:min(560px,100%);padding:22px 24px 18px;border:1px solid color-mix(in srgb,var(--announcement-color) 32%,transparent);border-top:4px solid var(--announcement-color);border-radius:16px;background:linear-gradient(145deg,rgba(28,42,25,.98),rgba(10,20,13,.98));color:#f1f9e8;box-shadow:0 16px 40px rgba(0,0,0,.3)}.comm-announcement-preview-card h3{margin:0 0 10px;padding-bottom:10px;border-bottom:1px solid color-mix(in srgb,var(--announcement-color) 28%,transparent);font-size:calc((20px) + 1px)}.comm-announcement-preview-card p{margin:0;white-space:pre-wrap;color:#dbe9d8;font-size:calc((15px) + 1px);line-height:1.7}.comm-announcement-preview-card small{display:block;margin-top:14px;color:#829783;font-size:calc((10px) + 1px)}.announcement-border-double{border-top-style:double;border-top-width:6px}.announcement-border-dashed{border-top-style:dashed}.announcement-border-glow{box-shadow:0 0 26px color-mix(in srgb,var(--announcement-color) 26%,transparent),0 16px 40px rgba(0,0,0,.3)}.comm-announcement-preview-modal footer{display:flex;justify-content:flex-end;padding:14px 20px;border-top:1px solid var(--surface-border)}.comm-announcement-preview-close{padding:9px 13px;border:1px solid var(--accent-border);border-radius:8px;background:var(--accent-bg-soft);color:var(--accent);font-weight:800;cursor:pointer}
        .comm-mention-menu{position:absolute;bottom:calc(100% + 8px);left:48px;width:min(300px,calc(100vw - 70px));max-height:280px;overflow-y:auto;padding:6px;background:rgba(9,15,11,.98);border:1px solid rgba(156,255,0,.3);border-radius:13px;box-shadow:0 16px 36px rgba(0,0,0,.65),0 0 24px rgba(156,255,0,.06);backdrop-filter:blur(14px);z-index:20}.comm-mention-menu button{width:100%;display:flex;align-items:center;gap:9px;padding:8px;border:1px solid transparent;border-radius:9px;background:transparent;color:#d9eadb;text-align:left;cursor:pointer;transition:background .15s,border-color .15s}.comm-mention-menu button:hover,.comm-mention-menu button.selected{background:rgba(156,255,0,.1);border-color:rgba(156,255,0,.15)}.comm-mention-icon{width:29px;height:29px;flex:0 0 29px;display:flex;align-items:center;justify-content:center;border-radius:9px;background:rgba(156,255,0,.12);color:#9cff00;font-weight:800}.comm-mention-icon.user{border-radius:50%;background:rgba(59,130,246,.18);color:#a8d3ff}.comm-mention-icon.role{background:rgba(167,139,250,.16);color:#cbb5ff}.comm-mention-icon.channel{background:rgba(56,189,248,.15);color:#8bd8ff}.comm-mention-menu button span:nth-child(2){display:flex;flex:1;min-width:0;flex-direction:column;gap:2px}.comm-mention-menu strong{overflow:hidden;text-overflow:ellipsis;white-space:nowrap;font-size:calc((11px) + 1px)}.comm-mention-menu small{font-size:calc((9px) + 1px);color:#8aa08b}.comm-mention-menu kbd{min-width:18px;color:#9cff00;font:700 10px inherit;text-align:center}

        .comm-plus-btn {
          width: 38px;
          height: 38px;
          border-radius: 50%;
          background: var(--surface);
          border: 1px solid var(--surface-border);
          color: var(--text-secondary);
          cursor: pointer;
          display: flex;
          align-items: center;
          justify-content: center;
          flex-shrink: 0;
          transition: all 0.2s;
        }

        .comm-plus-btn:hover {
          background: var(--accent-bg-soft);
          border-color: var(--accent-border);
          color: var(--accent);
        }

        .comm-plus-btn.active {
          background: var(--accent-bg-soft);
          border-color: var(--accent-border-strong);
          color: var(--accent);
          box-shadow: 0 0 12px var(--accent-shadow);
        }

        .comm-textarea {
          flex: 1;
          min-width: 0;
          background:
            linear-gradient(#080b09, #080b09) padding-box,
            linear-gradient(115deg, rgba(132,204,22,.58), rgba(56,189,248,.26) 52%, rgba(132,204,22,.22)) border-box;
          border: 1px solid transparent;
          border-radius: 20px;
          background-size: 100% 100%, 220% 220%;
          background-position: 0 0, 0% 50%;
          padding: 10px 16px;
          color: var(--text);
          font-size: calc((14px) + 1px);
          font-family: inherit;
          resize: none;
          outline: none;
          line-height: 1.5;
          max-height: 140px;
          overflow-y: hidden;
          box-sizing: border-box;
          animation: commInputBorderDrift 18s ease-in-out infinite alternate;
          transition: box-shadow 0.2s, border-color 0.2s;
        }

        .comm-textarea:focus {
          box-shadow: 0 0 0 1px rgba(132,204,22,.12), 0 0 10px rgba(132,204,22,.08);
        }

        .comm-textarea::placeholder {
          color: var(--text-muted);
        }

        @keyframes commInputBorderDrift {
          to { background-position: 0 0, 100% 50%; }
        }

        @media (prefers-reduced-motion: reduce) {
          .comm-textarea { animation: none; }
          .comm-msg-input-bar.is-typing .voice-note-control { transition: none; }
        }

        .comm-send-btn {
          width: 38px;
          height: 38px;
          border-radius: 50%;
          background: var(--surface);
          border: 1px solid var(--surface-border);
          color: var(--text-secondary);
          cursor: pointer;
          display: flex;
          align-items: center;
          justify-content: center;
          flex-shrink: 0;
          transition: all 0.2s;
          touch-action: manipulation;
          -webkit-tap-highlight-color: transparent;
        }

        .comm-send-btn.active {
          background: var(--accent-gradient);
          border-color: transparent;
          color: var(--accent-contrast);
          box-shadow: 0 3px 12px var(--accent-shadow);
        }

        .comm-send-btn.active:hover {
          transform: scale(1.08);
        }

        @media(max-width:700px){.comm-msg-input-wrapper{position:relative;z-index:10;padding-bottom:12px;padding-bottom:calc(12px + env(safe-area-inset-bottom, 0px))}.comm-msg-input-bar{padding-left:10px;padding-right:10px;gap:7px}.comm-send-btn,.comm-plus-btn{width:44px;height:44px;min-width:44px}.comm-announcement-tools{align-items:flex-start;flex-wrap:wrap;gap:7px}.comm-announcement-tool-group{flex:1 0 100%;justify-content:space-between}.comm-announcement-colors{margin-left:0}.comm-announcement-preview-btn{margin-left:auto}.comm-announcement-preview-overlay{padding:0;align-items:stretch}.comm-announcement-preview-modal{width:100%;height:100%;max-height:none;border:0;border-radius:0;display:flex;flex-direction:column}.comm-announcement-preview-stage{flex:1;min-height:0;padding:24px 16px;overflow:auto}.comm-announcement-preview-modal footer{padding:14px 16px}.comm-announcement-preview-close{width:100%;padding:12px}}
      `}</style>
    </div>
  );
};

export default CommunityMessageInput;