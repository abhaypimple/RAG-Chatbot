import { useState, useRef, useEffect, useCallback } from "react";

const API_BASE = "http://localhost:8000";

function generateSessionId() {
  return "sess_" + Math.random().toString(36).slice(2, 11);
}

const SESSION_ID = generateSessionId();

const COLORS = {
  bg: "#F7F6F3",
  surface: "#FFFFFF",
  border: "#E5E3DC",
  borderStrong: "#C9C6BC",
  text: "#1A1916",
  textMuted: "#7A7870",
  textFaint: "#A8A69F",
  accent: "#2C5F8A",
  accentLight: "#EAF1F8",
  accentMid: "#4A8BC4",
  success: "#2A6E4A",
  successLight: "#E8F5EE",
  userBubble: "#1A1916",
  userText: "#F7F6F3",
  aiBubble: "#FFFFFF",
  aiText: "#1A1916",
  tag: "#EEF2F7",
  tagText: "#2C5F8A",
};

const SUGGESTIONS = [
  "What was NVIDIA's first graphics accelerator called?",
  "Which company did NVIDIA acquire for mobile processors?",
  "How much did Microsoft pay to acquire GitHub?",
  "What was Tesla's first production car?",
];

function SourceChip({ source }) {
  const [open, setOpen] = useState(false);
  return (
    <div
      style={{
        border: `1px solid ${COLORS.border}`,
        borderRadius: 6,
        overflow: "hidden",
        fontSize: 12,
        background: COLORS.bg,
      }}
    >
      <button
        onClick={() => setOpen((o) => !o)}
        style={{
          width: "100%",
          display: "flex",
          alignItems: "center",
          gap: 6,
          padding: "5px 10px",
          background: "none",
          border: "none",
          cursor: "pointer",
          textAlign: "left",
          color: COLORS.textMuted,
          fontFamily: "inherit",
          fontSize: 12,
        }}
      >
        <svg width="12" height="12" viewBox="0 0 16 16" fill="none">
          <rect x="2" y="1" width="10" height="13" rx="1.5" stroke={COLORS.textFaint} strokeWidth="1.3" />
          <line x1="5" y1="5" x2="9" y2="5" stroke={COLORS.textFaint} strokeWidth="1.3" strokeLinecap="round" />
          <line x1="5" y1="8" x2="11" y2="8" stroke={COLORS.textFaint} strokeWidth="1.3" strokeLinecap="round" />
          <line x1="5" y1="11" x2="9" y2="11" stroke={COLORS.textFaint} strokeWidth="1.3" strokeLinecap="round" />
        </svg>
        <span style={{ fontWeight: 500, color: COLORS.accent }}>{source.doc_name}</span>
        <span style={{ marginLeft: "auto", color: COLORS.textFaint }}>
          chunk {source.chunk_index + 1}/{source.total_chunks}
        </span>
        <svg
          width="10"
          height="10"
          viewBox="0 0 10 10"
          style={{
            transform: open ? "rotate(180deg)" : "rotate(0deg)",
            transition: "transform 0.15s",
            flexShrink: 0,
          }}
        >
          <polyline points="2,3 5,7 8,3" stroke={COLORS.textFaint} strokeWidth="1.4" fill="none" strokeLinecap="round" strokeLinejoin="round" />
        </svg>
      </button>
      {open && (
        <div
          style={{
            padding: "6px 10px 8px",
            borderTop: `1px solid ${COLORS.border}`,
            color: COLORS.textMuted,
            lineHeight: 1.5,
            fontStyle: "italic",
          }}
        >
          "{source.preview}{source.preview.length >= 200 ? "…" : ""}"
        </div>
      )}
    </div>
  );
}

function Message({ msg }) {
  const isUser = msg.role === "user";
  return (
    <div
      style={{
        display: "flex",
        flexDirection: isUser ? "row-reverse" : "row",
        gap: 10,
        alignItems: "flex-start",
        maxWidth: "100%",
      }}
    >
      {/* Avatar */}
      <div
        style={{
          width: 30,
          height: 30,
          borderRadius: "50%",
          background: isUser ? COLORS.userBubble : COLORS.accentLight,
          border: `1px solid ${isUser ? COLORS.userBubble : COLORS.border}`,
          display: "flex",
          alignItems: "center",
          justifyContent: "center",
          flexShrink: 0,
          marginTop: 2,
        }}
      >
        {isUser ? (
          <svg width="14" height="14" viewBox="0 0 16 16" fill="none">
            <circle cx="8" cy="5.5" r="2.5" stroke="#F7F6F3" strokeWidth="1.4" />
            <path d="M3 13.5c0-2.76 2.24-5 5-5s5 2.24 5 5" stroke="#F7F6F3" strokeWidth="1.4" strokeLinecap="round" />
          </svg>
        ) : (
          <svg width="14" height="14" viewBox="0 0 16 16" fill="none">
            <rect x="2" y="3" width="12" height="8" rx="2" stroke={COLORS.accent} strokeWidth="1.4" />
            <circle cx="5.5" cy="7" r="1" fill={COLORS.accent} />
            <circle cx="8" cy="7" r="1" fill={COLORS.accent} />
            <circle cx="10.5" cy="7" r="1" fill={COLORS.accent} />
          </svg>
        )}
      </div>

      <div style={{ maxWidth: "78%", display: "flex", flexDirection: "column", gap: 6 }}>
        {/* Bubble */}
        <div
          style={{
            background: isUser ? COLORS.userBubble : COLORS.surface,
            color: isUser ? COLORS.userText : COLORS.aiText,
            border: isUser ? "none" : `1px solid ${COLORS.border}`,
            borderRadius: isUser ? "16px 4px 16px 16px" : "4px 16px 16px 16px",
            padding: "10px 14px",
            fontSize: 14,
            lineHeight: 1.65,
            whiteSpace: "pre-wrap",
            wordBreak: "break-word",
          }}
        >
          {msg.content}
        </div>

        {/* Loading dots */}
        {msg.loading && (
          <div style={{ display: "flex", gap: 4, padding: "0 4px" }}>
            {[0, 1, 2].map((i) => (
              <div
                key={i}
                style={{
                  width: 6,
                  height: 6,
                  borderRadius: "50%",
                  background: COLORS.textFaint,
                  animation: `bounce 1.2s ease-in-out ${i * 0.2}s infinite`,
                }}
              />
            ))}
          </div>
        )}

        {/* Sources */}
        {msg.sources && msg.sources.length > 0 && (
          <div style={{ display: "flex", flexDirection: "column", gap: 4 }}>
            <p style={{ margin: 0, fontSize: 11, color: COLORS.textFaint, letterSpacing: "0.03em", textTransform: "uppercase", fontWeight: 500 }}>
              {msg.sources.length} source{msg.sources.length !== 1 ? "s" : ""} retrieved
            </p>
            {msg.sources.map((s, i) => (
              <SourceChip key={i} source={s} />
            ))}
          </div>
        )}
      </div>
    </div>
  );
}

function StatusBar({ status }) {
  const colors = {
    connected: { dot: COLORS.success, text: COLORS.success, label: "Connected" },
    disconnected: { dot: "#C0392B", text: "#C0392B", label: "Disconnected" },
    checking: { dot: COLORS.textFaint, text: COLORS.textFaint, label: "Checking…" },
  };
  const s = colors[status] || colors.checking;
  return (
    <div style={{ display: "flex", alignItems: "center", gap: 5 }}>
      <div
        style={{
          width: 7,
          height: 7,
          borderRadius: "50%",
          background: s.dot,
          animation: status === "connected" ? "pulse 2.5s ease-in-out infinite" : "none",
        }}
      />
      <span style={{ fontSize: 12, color: s.text, fontWeight: 500 }}>{s.label}</span>
    </div>
  );
}

export default function ChatApp() {
  const [messages, setMessages] = useState([]);
  const [input, setInput] = useState("");
  const [loading, setLoading] = useState(false);
  const [serverStatus, setServerStatus] = useState("checking");
  const [vectorCount, setVectorCount] = useState(null);
  const bottomRef = useRef(null);
  const textareaRef = useRef(null);

  const scrollToBottom = () => {
    bottomRef.current?.scrollIntoView({ behavior: "smooth" });
  };

  useEffect(() => {
    scrollToBottom();
  }, [messages]);

  useEffect(() => {
    fetch(`${API_BASE}/health`)
      .then((r) => r.json())
      .then((d) => {
        setServerStatus("connected");
        setVectorCount(d.vectors_in_db);
      })
      .catch(() => setServerStatus("disconnected"));
  }, []);

  const sendMessage = useCallback(
    async (text) => {
      const question = (text || input).trim();
      if (!question || loading) return;

      setInput("");
      setMessages((prev) => [
        ...prev,
        { role: "user", content: question, id: Date.now() },
        { role: "assistant", content: "", loading: true, id: Date.now() + 1 },
      ]);
      setLoading(true);

      try {
        const res = await fetch(`${API_BASE}/chat`, {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ session_id: SESSION_ID, question }),
        });
        if (!res.ok) throw new Error(`Server error ${res.status}`);
        const data = await res.json();

        setMessages((prev) => {
          const updated = [...prev];
          updated[updated.length - 1] = {
            role: "assistant",
            content: data.answer,
            sources: data.sources,
            id: Date.now() + 2,
          };
          return updated;
        });
      } catch (err) {
        setMessages((prev) => {
          const updated = [...prev];
          updated[updated.length - 1] = {
            role: "assistant",
            content: "⚠ Could not reach the server. Make sure the FastAPI server is running on port 8000.",
            id: Date.now() + 2,
          };
          return updated;
        });
      } finally {
        setLoading(false);
      }
    },
    [input, loading]
  );

  const clearChat = async () => {
    await fetch(`${API_BASE}/clear`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ session_id: SESSION_ID }),
    }).catch(() => {});
    setMessages([]);
  };

  const handleKeyDown = (e) => {
    if (e.key === "Enter" && !e.shiftKey) {
      e.preventDefault();
      sendMessage();
    }
  };

  const autoResize = (e) => {
    const el = e.target;
    el.style.height = "auto";
    el.style.height = Math.min(el.scrollHeight, 140) + "px";
  };

  return (
    <>
      <style>{`
        @import url('https://fonts.googleapis.com/css2?family=DM+Sans:wght@400;500&family=DM+Mono:wght@400&display=swap');

        * { box-sizing: border-box; margin: 0; padding: 0; }

        body {
          background: ${COLORS.bg};
          font-family: 'DM Sans', sans-serif;
          color: ${COLORS.text};
        }

        @keyframes bounce {
          0%, 80%, 100% { transform: translateY(0); opacity: 0.4; }
          40% { transform: translateY(-5px); opacity: 1; }
        }

        @keyframes pulse {
          0%, 100% { opacity: 1; }
          50% { opacity: 0.4; }
        }

        @keyframes fadeUp {
          from { opacity: 0; transform: translateY(8px); }
          to { opacity: 1; transform: translateY(0); }
        }

        .msg-enter { animation: fadeUp 0.2s ease forwards; }

        textarea {
          font-family: 'DM Sans', sans-serif;
          font-size: 14px;
          resize: none;
          outline: none;
          border: none;
          background: transparent;
          color: ${COLORS.text};
          width: 100%;
          line-height: 1.5;
          overflow-y: auto;
        }

        textarea::placeholder { color: ${COLORS.textFaint}; }

        button:focus-visible {
          outline: 2px solid ${COLORS.accent};
          outline-offset: 2px;
        }

        ::-webkit-scrollbar { width: 4px; }
        ::-webkit-scrollbar-track { background: transparent; }
        ::-webkit-scrollbar-thumb { background: ${COLORS.borderStrong}; border-radius: 2px; }
      `}</style>

      <div style={{ display: "flex", flexDirection: "column", height: "100vh", background: COLORS.bg }}>

        {/* Header */}
        <header
          style={{
            background: COLORS.surface,
            borderBottom: `1px solid ${COLORS.border}`,
            padding: "0 24px",
            height: 56,
            display: "flex",
            alignItems: "center",
            gap: 12,
            flexShrink: 0,
          }}
        >
          {/* Logo mark */}
          <div
            style={{
              width: 32,
              height: 32,
              background: COLORS.text,
              borderRadius: 8,
              display: "flex",
              alignItems: "center",
              justifyContent: "center",
              flexShrink: 0,
            }}
          >
            <svg width="16" height="16" viewBox="0 0 16 16" fill="none">
              <path d="M3 13V7l5-4 5 4v6H10V9.5a2 2 0 00-4 0V13H3z" fill="#F7F6F3" />
            </svg>
          </div>

          <div>
            <h1 style={{ fontSize: 15, fontWeight: 500, lineHeight: 1, letterSpacing: "-0.01em" }}>
              RAG Chatbot
            </h1>
            <p style={{ fontSize: 11, color: COLORS.textFaint, marginTop: 1 }}>
              {vectorCount !== null ? `${vectorCount.toLocaleString()} vectors indexed` : "Document Q&A"}
            </p>
          </div>

          <div style={{ marginLeft: "auto", display: "flex", alignItems: "center", gap: 16 }}>
            <StatusBar status={serverStatus} />

            {messages.length > 0 && (
              <button
                onClick={clearChat}
                style={{
                  display: "flex",
                  alignItems: "center",
                  gap: 5,
                  fontSize: 12,
                  color: COLORS.textMuted,
                  background: "none",
                  border: `1px solid ${COLORS.border}`,
                  borderRadius: 6,
                  padding: "4px 10px",
                  cursor: "pointer",
                  fontFamily: "inherit",
                }}
              >
                <svg width="12" height="12" viewBox="0 0 16 16" fill="none">
                  <path d="M3 4h10M6 4V3a1 1 0 011-1h2a1 1 0 011 1v1M5 4v9a1 1 0 001 1h4a1 1 0 001-1V4" stroke={COLORS.textMuted} strokeWidth="1.4" strokeLinecap="round" strokeLinejoin="round" />
                </svg>
                Clear
              </button>
            )}
          </div>
        </header>

        {/* Chat area */}
        <main
          style={{
            flex: 1,
            overflowY: "auto",
            padding: "24px 0",
          }}
        >
          <div style={{ maxWidth: 700, margin: "0 auto", padding: "0 20px", display: "flex", flexDirection: "column", gap: 20 }}>

            {/* Empty state */}
            {messages.length === 0 && (
              <div style={{ textAlign: "center", paddingTop: 48 }}>
                <div
                  style={{
                    width: 52,
                    height: 52,
                    background: COLORS.surface,
                    border: `1px solid ${COLORS.border}`,
                    borderRadius: 14,
                    display: "flex",
                    alignItems: "center",
                    justifyContent: "center",
                    margin: "0 auto 16px",
                  }}
                >
                  <svg width="24" height="24" viewBox="0 0 24 24" fill="none">
                    <rect x="3" y="3" width="18" height="14" rx="3" stroke={COLORS.accent} strokeWidth="1.5" />
                    <line x1="7" y1="8" x2="17" y2="8" stroke={COLORS.accent} strokeWidth="1.5" strokeLinecap="round" />
                    <line x1="7" y1="11.5" x2="13" y2="11.5" stroke={COLORS.accent} strokeWidth="1.5" strokeLinecap="round" />
                    <path d="M8 21l4-4 4 4" stroke={COLORS.accent} strokeWidth="1.5" strokeLinecap="round" strokeLinejoin="round" />
                  </svg>
                </div>
                <h2 style={{ fontSize: 18, fontWeight: 500, marginBottom: 6, letterSpacing: "-0.02em" }}>
                  Ask your documents anything
                </h2>
                <p style={{ fontSize: 14, color: COLORS.textMuted, maxWidth: 360, margin: "0 auto 28px" }}>
                  This assistant searches your indexed knowledge base and answers with cited sources.
                </p>

                {/* Suggestion chips */}
                <div style={{ display: "flex", flexWrap: "wrap", gap: 8, justifyContent: "center" }}>
                  {SUGGESTIONS.map((s, i) => (
                    <button
                      key={i}
                      onClick={() => sendMessage(s)}
                      style={{
                        background: COLORS.surface,
                        border: `1px solid ${COLORS.border}`,
                        borderRadius: 8,
                        padding: "7px 12px",
                        fontSize: 12.5,
                        color: COLORS.textMuted,
                        cursor: "pointer",
                        fontFamily: "inherit",
                        textAlign: "left",
                        maxWidth: 280,
                        transition: "border-color 0.15s, color 0.15s",
                      }}
                      onMouseEnter={(e) => {
                        e.currentTarget.style.borderColor = COLORS.accent;
                        e.currentTarget.style.color = COLORS.accent;
                      }}
                      onMouseLeave={(e) => {
                        e.currentTarget.style.borderColor = COLORS.border;
                        e.currentTarget.style.color = COLORS.textMuted;
                      }}
                    >
                      {s}
                    </button>
                  ))}
                </div>
              </div>
            )}

            {/* Messages */}
            {messages.map((msg, i) => (
              <div key={msg.id || i} className="msg-enter">
                <Message msg={msg} />
              </div>
            ))}

            <div ref={bottomRef} />
          </div>
        </main>

        {/* Input bar */}
        <footer
          style={{
            background: COLORS.surface,
            borderTop: `1px solid ${COLORS.border}`,
            padding: "12px 20px 16px",
            flexShrink: 0,
          }}
        >
          <div
            style={{
              maxWidth: 700,
              margin: "0 auto",
              background: COLORS.bg,
              border: `1.5px solid ${COLORS.borderStrong}`,
              borderRadius: 12,
              display: "flex",
              alignItems: "flex-end",
              gap: 8,
              padding: "10px 12px",
            }}
          >
            <textarea
              ref={textareaRef}
              rows={1}
              value={input}
              onChange={(e) => { setInput(e.target.value); autoResize(e); }}
              onKeyDown={handleKeyDown}
              placeholder="Ask a question about your documents…"
              disabled={loading || serverStatus === "disconnected"}
              style={{ flex: 1, minHeight: 24 }}
            />

            <button
              onClick={() => sendMessage()}
              disabled={loading || !input.trim() || serverStatus === "disconnected"}
              style={{
                width: 34,
                height: 34,
                borderRadius: 8,
                background: input.trim() && !loading && serverStatus !== "disconnected" ? COLORS.text : COLORS.border,
                border: "none",
                cursor: input.trim() && !loading ? "pointer" : "not-allowed",
                display: "flex",
                alignItems: "center",
                justifyContent: "center",
                flexShrink: 0,
                transition: "background 0.15s",
              }}
            >
              <svg width="14" height="14" viewBox="0 0 16 16" fill="none">
                <path d="M2 8l12-6-5 6 5 6z" fill={input.trim() && !loading ? COLORS.userText : COLORS.textFaint} />
              </svg>
            </button>
          </div>

          <p style={{ fontSize: 11, color: COLORS.textFaint, textAlign: "center", marginTop: 8 }}>
            Enter to send · Shift+Enter for new line
          </p>
        </footer>
      </div>
    </>
  );
}
