import { useEffect, useRef, useState } from "react";

const API = import.meta.env.VITE_API_URL || "";

export default function App() {
  const [docs, setDocs] = useState([]);
  const [messages, setMessages] = useState([]);
  const [input, setInput] = useState("");
  const [uploading, setUploading] = useState(false);
  const [streaming, setStreaming] = useState(false);
  const [error, setError] = useState("");
  const [health, setHealth] = useState(null);
  const [expanded, setExpanded] = useState({});
  const fileRef = useRef(null);
  const endRef = useRef(null);

  const loadState = async () => {
    try {
      const [hRes, dRes] = await Promise.all([
        fetch(`${API}/api/health`),
        fetch(`${API}/api/documents`),
      ]);
      if (hRes.ok) setHealth(await hRes.json());
      if (dRes.ok) setDocs(await dRes.json());
    } catch {
      /* backend starting up */
    }
  };

  useEffect(() => {
    loadState();
  }, []);

  useEffect(() => {
    endRef.current?.scrollIntoView({ behavior: "smooth" });
  }, [messages]);

  const handleUpload = async (file) => {
    if (!file) return;
    setError("");
    setUploading(true);
    try {
      const form = new FormData();
      form.append("file", file);
      const res = await fetch(`${API}/api/upload`, { method: "POST", body: form });
      const data = await res.json();
      if (!res.ok) throw new Error(data.detail || "Upload failed");
      setDocs((prev) => [...prev, data]);
    } catch (err) {
      setError(err.message);
    } finally {
      setUploading(false);
      if (fileRef.current) fileRef.current.value = "";
    }
  };

  const handleDelete = async (id) => {
    setError("");
    try {
      const res = await fetch(`${API}/api/documents/${id}`, { method: "DELETE" });
      if (!res.ok) throw new Error("Failed to delete document");
      setDocs((prev) => prev.filter((d) => d.id !== id));
    } catch (err) {
      setError(err.message);
    }
  };

  const sendQuestion = async (e) => {
    e.preventDefault();
    const question = input.trim();
    if (!question || streaming) return;

    setInput("");
    setError("");
    setStreaming(true);

    let answer = "";
    let citations = [];
    setMessages((prev) => [
      ...prev,
      { role: "user", content: question },
      { role: "assistant", content: "", citations: [] },
    ]);

    const updateLast = (patch) =>
      setMessages((prev) => {
        const next = [...prev];
        next[next.length - 1] = { ...next[next.length - 1], ...patch };
        return next;
      });

    try {
      const res = await fetch(`${API}/api/query`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ question }),
      });
      if (!res.ok) {
        const data = await res.json().catch(() => ({}));
        throw new Error(data.detail || "Query failed");
      }

      const reader = res.body.getReader();
      const decoder = new TextDecoder();
      let buffer = "";

      while (true) {
        const { done, value } = await reader.read();
        if (done) break;
        buffer += decoder.decode(value, { stream: true });
        const events = buffer.split("\n\n");
        buffer = events.pop() || "";

        for (const raw of events) {
          if (!raw.startsWith("data: ")) continue;
          const event = JSON.parse(raw.slice(6));
          if (event.type === "citations") {
            citations = event.data;
            updateLast({ citations });
          } else if (event.type === "token") {
            answer += event.data;
            updateLast({ content: answer, citations });
          } else if (event.type === "error") {
            throw new Error(event.data);
          }
        }
      }
    } catch (err) {
      setError(err.message);
      updateLast({ content: answer || `Error: ${err.message}`, citations });
    } finally {
      setStreaming(false);
    }
  };

  const toggleCitation = (key) =>
    setExpanded((prev) => ({ ...prev, [key]: !prev[key] }));

  return (
    <div className="app">
      <aside className="sidebar">
        <div className="brand">
          <div className="brand-dot" />
          <div>
            <h1>ResearchAI</h1>
            <p>RAG Document Assistant</p>
          </div>
        </div>

        <button
          className="upload-box"
          disabled={uploading}
          onClick={() => fileRef.current?.click()}
          onDragOver={(e) => e.preventDefault()}
          onDrop={(e) => {
            e.preventDefault();
            handleUpload(e.dataTransfer.files?.[0]);
          }}
        >
          <input
            ref={fileRef}
            type="file"
            accept=".pdf,.txt,.md"
            hidden
            onChange={(e) => handleUpload(e.target.files?.[0])}
          />
          <strong>{uploading ? "Indexing..." : "Upload Document"}</strong>
          <span>Drop or click (.pdf, .txt, .md)</span>
        </button>

        <div className="doc-section">
          <h2>Indexed Documents ({docs.length})</h2>
          {docs.length === 0 ? (
            <p className="muted">No documents indexed in FAISS yet.</p>
          ) : (
            <ul className="doc-list">
              {docs.map((d) => (
                <li key={d.id} className="doc-item">
                  <div>
                    <div className="doc-name" title={d.filename}>{d.filename}</div>
                    <div className="doc-meta">{d.chunk_count} chunks</div>
                  </div>
                  <button
                    className="delete-btn"
                    title="Delete document"
                    onClick={() => handleDelete(d.id)}
                  >
                    ×
                  </button>
                </li>
              ))}
            </ul>
          )}
        </div>

        <div className="stack-info">
          <span className="pill">LangChain</span>
          <span className="pill">FAISS</span>
          <span className="pill">Hugging Face</span>
          <span className="pill">Groq · Llama 3</span>
          {health && (!health.groq_configured || !health.hf_configured) && (
            <p className="warn-text">
              Missing API keys:{" "}
              {!health.groq_configured && "GROQ_API_KEY "}
              {!health.hf_configured && "HUGGINGFACEHUB_API_TOKEN"}
            </p>
          )}
        </div>
      </aside>

      <main className="chat">
        {error && <div className="error-banner">{error}</div>}

        <div className="messages">
          {messages.length === 0 && (
            <div className="empty">
              <h2>Ask your documents anything</h2>
              <p>
                Upload a PDF, TXT, or Markdown file. Answers stream in real time
                from Llama 3 via Groq with traceable FAISS source citations.
              </p>
            </div>
          )}

          {messages.map((msg, i) => (
            <div key={i} className={`msg ${msg.role}`}>
              <div className="msg-label">
                {msg.role === "user" ? "You" : "ResearchAI"}
              </div>
              <div className="msg-body">
                {msg.content}
                {msg.role === "assistant" && streaming && i === messages.length - 1 && (
                  <span className="cursor" />
                )}
              </div>

              {msg.citations?.length > 0 && (
                <div className="citations">
                  {msg.citations.map((c) => {
                    const key = `${i}-${c.source}`;
                    const open = !!expanded[key];
                    return (
                      <div
                        key={key}
                        className="citation-card"
                        onClick={() => toggleCitation(key)}
                      >
                        <div className="citation-head">
                          <span className="citation-tag">Source {c.source}</span>
                          <span className="citation-file">
                            {c.filename}
                            {c.page ? ` · p.${c.page}` : ""}
                          </span>
                          <span className="citation-score">
                            {Math.round(c.score * 100)}% match
                          </span>
                        </div>
                        <p className={open ? "" : "clamped"}>{c.content}</p>
                      </div>
                    );
                  })}
                </div>
              )}
            </div>
          ))}
          <div ref={endRef} />
        </div>

        <form className="composer" onSubmit={sendQuestion}>
          <input
            type="text"
            value={input}
            onChange={(e) => setInput(e.target.value)}
            placeholder="Ask a question about your uploaded documents..."
            disabled={streaming}
          />
          <button type="submit" disabled={streaming || !input.trim()}>
            {streaming ? "Streaming..." : "Send"}
          </button>
        </form>
      </main>
    </div>
  );
}
