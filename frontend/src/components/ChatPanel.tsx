import { useState, useRef, useEffect } from "react";
import { Message, Citation } from "../types";
import { queryStream } from "../utils/api";
import { handleStream } from "../utils/StreamHandler";
import CitationCard from "./CitationCard";

export default function ChatPanel() {
  const [messages, setMessages] = useState<Message[]>([]);
  const [input, setInput] = useState("");
  const [streaming, setStreaming] = useState(false);
  const endRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    endRef.current?.scrollIntoView({ behavior: "smooth" });
  }, [messages]);

  const send = async () => {
    if (!input.trim() || streaming) return;
    const question = input;
    setInput("");
    setMessages((m) => [...m, { role: "user", content: question }]);
    setStreaming(true);

    let assistantContent = "";
    let citations: Citation[] = [];

    setMessages((m) => [
      ...m,
      { role: "assistant", content: "", citations: [] },
    ]);

    try {
      const res = await queryStream(question);
      await handleStream(res, {
        onToken: (token) => {
          assistantContent += token;
          setMessages((m) => {
            const updated = [...m];
            updated[updated.length - 1] = {
              role: "assistant",
              content: assistantContent,
              citations,
            };
            return updated;
          });
        },
        onCitations: (c) => {
          citations = c;
        },
        onDone: () => setStreaming(false),
        onError: () => setStreaming(false),
      });
    } catch {
      setStreaming(false);
    }
  };

  return (
    <div className="chat-panel">
      <div className="chat-messages">
        {messages.length === 0 && (
          <div className="empty-state">
            <div className="empty-icon">🔬</div>
            <h2>Research Assistant</h2>
            <p>Upload documents and ask questions to get citation-backed answers</p>
          </div>
        )}
        {messages.map((msg, i) => (
          <div key={i} className={`message ${msg.role}`}>
            <div className="message-label">
              {msg.role === "user" ? "You" : "Assistant"}
            </div>
            <div className="message-content">{msg.content}
              {msg.role === "assistant" && streaming && i === messages.length - 1 && (
                <span className="cursor">▊</span>
              )}
            </div>
            {msg.citations && msg.citations.length > 0 && (
              <div className="citations-row">
                {msg.citations.map((c, j) => (
                  <CitationCard key={j} citation={c} index={j + 1} />
                ))}
              </div>
            )}
          </div>
        ))}
        <div ref={endRef} />
      </div>

      <div className="chat-input-bar">
        <input
          id="chat-input"
          type="text"
          placeholder="Ask a question about your documents..."
          value={input}
          onChange={(e) => setInput(e.target.value)}
          onKeyDown={(e) => e.key === "Enter" && send()}
          disabled={streaming}
        />
        <button id="send-btn" onClick={send} disabled={streaming || !input.trim()}>
          {streaming ? "..." : "→"}
        </button>
      </div>
    </div>
  );
}
