import { useEffect, useRef, useState } from "react";

const API = import.meta.env.VITE_API_URL || "";

const TABS = [
  { id: "ask", label: "Ask" },
  { id: "documents", label: "Documents" },
  { id: "sources", label: "Sources" },
];

const STARTERS = [
  "Summarize the key takeaways from my documents",
  "What numbers, dates, or targets are mentioned?",
  "List the main recommendations with citations",
];

const MAX_UPLOAD_BYTES = 4 * 1024 * 1024;
const DOCS_STORAGE_KEY = "researchai_docs_v1";

function loadSavedDocs() {
  try {
    const raw = localStorage.getItem(DOCS_STORAGE_KEY);
    const parsed = raw ? JSON.parse(raw) : [];
    return Array.isArray(parsed) ? parsed : [];
  } catch {
    return [];
  }
}

// Safely render **bold**, `code`, and [Source N] / 【Source N】 citations as React elements
function renderRichText(text) {
  const parts = text.split(/(\*\*[^*]+\*\*|`[^`]+`|[\[【]Source[\s\u202f]*\d+[\]】])/g);
  return parts.map((part, idx) => {
    if (part.startsWith("**") && part.endsWith("**")) {
      return <strong key={idx}>{part.slice(2, -2)}</strong>;
    }
    if (part.startsWith("`") && part.endsWith("`")) {
      return (
        <code key={idx} className="inline-code">
          {part.slice(1, -1)}
        </code>
      );
    }
    if (/^[\[【]Source[\s\u202f]*\d+[\]】]$/.test(part)) {
      const num = part.match(/\d+/)?.[0];
      return (
        <span key={idx} className="cite-inline">
          Source {num}
        </span>
      );
    }
    return part;
  });
}

function Icon({ name }) {
  const paths = {
    grid: (
      <>
        <rect x="3" y="3" width="7" height="7" rx="2" />
        <rect x="14" y="3" width="7" height="7" rx="2" />
        <rect x="3" y="14" width="7" height="7" rx="2" />
        <rect x="14" y="14" width="7" height="7" rx="2" />
      </>
    ),
    chat: (
      <path d="M21 11.5a8.5 8.5 0 0 1-8.5 8.5c-1.4 0-2.7-.3-3.9-.9L3 20l1-5A8.5 8.5 0 1 1 21 11.5Z" />
    ),
    file: (
      <>
        <path d="M14 2H6a2 2 0 0 0-2 2v16a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2V8Z" />
        <path d="M14 2v6h6M8 13h8M8 17h5" />
      </>
    ),
    layers: (
      <>
        <path d="m12 2 9 5-9 5-9-5 9-5Z" />
        <path d="m3 12 9 5 9-5M3 17l9 5 9-5" />
      </>
    ),
    upload: (
      <>
        <path d="M21 15v4a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2v-4" />
        <path d="m17 8-5-5-5 5M12 3v12" />
      </>
    ),
    send: <path d="m22 2-7 20-4-9-9-4 20-7ZM22 2 11 13" />,
    trash: (
      <>
        <path d="M3 6h18M8 6V4h8v2M19 6l-1 14a2 2 0 0 1-2 2H8a2 2 0 0 1-2-2L5 6" />
      </>
    ),
    cpu: (
      <>
        <rect x="6" y="6" width="12" height="12" rx="2" />
        <path d="M9 1v5M15 1v5M9 18v5M15 18v5M1 9h5M1 15h5M18 9h5M18 15h5" />
      </>
    ),
  };

  return (
    <svg
      width="18"
      height="18"
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth="1.9"
      strokeLinecap="round"
      strokeLinejoin="round"
    >
      {paths[name]}
    </svg>
  );
}

export default function App() {
  const [tab, setTab] = useState("ask");
  const [docs, setDocs] = useState(loadSavedDocs);
  const [messages, setMessages] = useState([]);
  const [input, setInput] = useState("");
  const [uploading, setUploading] = useState(false);
  const [streaming, setStreaming] = useState(false);
  const [dragging, setDragging] = useState(false);
  const [error, setError] = useState("");
  const [health, setHealth] = useState(null);
  const [latestSources, setLatestSources] = useState([]);
  const [expanded, setExpanded] = useState({});
  const fileRef = useRef(null);
  const endRef = useRef(null);

  useEffect(() => {
    try {
      localStorage.setItem(DOCS_STORAGE_KEY, JSON.stringify(docs));
    } catch {
      /* ignore storage quota issues */
    }
  }, [docs]);

  useEffect(() => {
    (async () => {
      try {
        const hRes = await fetch(`${API}/api/health`);
        if (hRes.ok) setHealth(await hRes.json());
      } catch {
        /* backend waking up */
      }
    })();
  }, []);

  useEffect(() => {
    endRef.current?.scrollIntoView({ behavior: "smooth" });
  }, [messages]);

  const totalChunks = docs.reduce((sum, d) => sum + (d.chunk_count || 0), 0);
  const queryCount = messages.filter((m) => m.role === "user").length;
  const topScore = latestSources.length
    ? Math.round(Math.max(...latestSources.map((s) => s.score)) * 100)
    : null;
  const modelLabel = health?.llm_model
    ? health.llm_model.split("/").pop()
    : "gpt-oss-120b";

  const handleUpload = async (file) => {
    if (!file) return;
    setError("");
    if (file.size > MAX_UPLOAD_BYTES) {
      setError("File is too large (max 4 MB per upload on Vercel).");
      if (fileRef.current) fileRef.current.value = "";
      return;
    }
    setUploading(true);
    try {
      const form = new FormData();
      form.append("file", file);
      const res = await fetch(`${API}/api/upload`, { method: "POST", body: form });
      const raw = await res.text();
      let data = {};
      try {
        data = raw ? JSON.parse(raw) : {};
      } catch {
        data = { detail: raw || "Upload failed" };
      }
      if (!res.ok) throw new Error(data.detail || "Upload failed");
      setDocs((prev) => [...prev, data]);
    } catch (err) {
      setError(err.message);
    } finally {
      setUploading(false);
      setDragging(false);
      if (fileRef.current) fileRef.current.value = "";
    }
  };

  const handleDelete = async (id) => {
    setError("");
    setDocs((prev) => prev.filter((d) => d.id !== id));
    setLatestSources((prev) => prev.filter((s) => s.doc_id !== id));
    // Best-effort server cleanup (silently ignores 404 on stateless serverless instances)
    fetch(`${API}/api/documents/${id}`, { method: "DELETE" }).catch(() => {});
  };

  const ask = async (rawQuestion) => {
    const question = rawQuestion.trim();
    if (!question || streaming) return;

    setTab("ask");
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
      const allChunks = docs.flatMap((d) => d.chunks || []);
      const res = await fetch(`${API}/api/query`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ question, chunks: allChunks }),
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
            setLatestSources(citations);
            updateLast({ citations });
          } else if (event.type === "token" && event.data) {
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

  const toggleSource = (key) =>
    setExpanded((prev) => ({ ...prev, [key]: !prev[key] }));

  return (
    <div className="shell">
      <input
        ref={fileRef}
        id="file-upload"
        name="file-upload"
        type="file"
        accept=".pdf,.txt,.md"
        hidden
        onChange={(e) => handleUpload(e.target.files?.[0])}
      />

      {/* Left slim icon rail */}
      <aside className="rail" aria-label="Workspace navigation">
        <div className="logo" title="ResearchAI">
          <span className="logo-mark" />
        </div>

        <nav className="rail-nav">
          <button
            className={`rail-btn ${tab === "ask" ? "active" : ""}`}
            onClick={() => setTab("ask")}
            title="Ask documents"
          >
            <Icon name="chat" />
          </button>
          <button
            className={`rail-btn ${tab === "documents" ? "active" : ""}`}
            onClick={() => setTab("documents")}
            title="Manage documents"
          >
            <Icon name="file" />
          </button>
          <button
            className={`rail-btn ${tab === "sources" ? "active" : ""}`}
            onClick={() => setTab("sources")}
            title="Inspect sources"
          >
            <Icon name="layers" />
          </button>
        </nav>

        <div className="rail-foot">
          <button
            className="rail-btn"
            onClick={() => fileRef.current?.click()}
            disabled={uploading}
            title="Upload file"
          >
            <Icon name="upload" />
          </button>
        </div>
      </aside>

      {/* Main workspace */}
      <div className="workspace">
        {/* Top bar */}
        <header className="topbar">
          <div className="greeting">
            <h1>
              Research<span>AI</span>
            </h1>
            <p>
              {health?.groq_configured
                ? `Connected · ${modelLabel} & FAISS ready`
                : health
                ? "Add GROQ_API_KEY in Vercel to enable answers"
                : "Connecting to backend..."}
            </p>
          </div>

          <nav className="tabs" aria-label="Main views">
            {TABS.map((t) => (
              <button
                key={t.id}
                className={`tab-pill ${tab === t.id ? "active" : ""}`}
                onClick={() => setTab(t.id)}
              >
                {t.label}
              </button>
            ))}
          </nav>

          <div className="top-actions">
            <button
              className="circle-action"
              onClick={() => fileRef.current?.click()}
              disabled={uploading}
              title="Upload document"
            >
              <Icon name="upload" />
            </button>
            <div className="status-badge" title={`Embedding: ${health?.embedding_model || "all-MiniLM-L6-v2"}`}>
              <span className={`dot ${health?.groq_configured ? "ok" : "warn"}`} />
              <span>{uploading ? "Indexing..." : health?.groq_configured ? "Live" : "Setup"}</span>
            </div>
          </div>
        </header>

        {error && (
          <div className="alert-bar">
            <span>{error}</span>
            <button onClick={() => setError("")}>Dismiss</button>
          </div>
        )}

        {/* KPI summary strip */}
        <section className="kpi-strip" aria-label="Workspace metrics">
          <div className="kpi">
            <span className="kpi-label">
              <Icon name="file" /> Indexed documents
            </span>
            <div className="kpi-row">
              <strong>{docs.length}</strong>
              <span className="kpi-note positive">FAISS active</span>
            </div>
          </div>
          <div className="kpi">
            <span className="kpi-label">
              <Icon name="grid" /> Vector chunks
            </span>
            <div className="kpi-row">
              <strong>{totalChunks}</strong>
              <span className="kpi-note">250-word window</span>
            </div>
          </div>
          <div className="kpi">
            <span className="kpi-label">
              <Icon name="chat" /> Questions asked
            </span>
            <div className="kpi-row">
              <strong>{queryCount}</strong>
              <span className="kpi-note">this session</span>
            </div>
          </div>
          <div className="kpi">
            <span className="kpi-label">
              <Icon name="cpu" /> Top relevance
            </span>
            <div className="kpi-row">
              <strong>{topScore !== null ? `${topScore}%` : "—"}</strong>
              <span className="kpi-note positive">
                {topScore !== null ? "cosine match" : "ask to score"}
              </span>
            </div>
          </div>
        </section>

        {/* Two-column content grid */}
        <div className="content-grid">
          <main className="primary-col">
            {tab === "ask" && (
              <section className="card chat-card">
                <div className="card-head">
                  <h2>Research Assistant</h2>
                  <span className="chip-soft">
                    LangChain · Groq · {modelLabel}
                  </span>
                </div>

                <div className="thread">
                  {messages.length === 0 ? (
                    <div className="welcome">
                      <h3>Ask grounded questions across your files</h3>
                      <p>
                        Upload a PDF, TXT, or Markdown file. Responses stream in
                        real time with traceable source citations from FAISS.
                      </p>
                      <div className="starter-row">
                        {docs.length === 0 ? (
                          <button
                            className="btn-primary"
                            onClick={() => fileRef.current?.click()}
                            disabled={uploading}
                          >
                            {uploading ? "Indexing file..." : "Upload your first document"}
                          </button>
                        ) : (
                          STARTERS.map((s) => (
                            <button
                              key={s}
                              className="starter-pill"
                              onClick={() => ask(s)}
                            >
                              {s}
                            </button>
                          ))
                        )}
                      </div>
                    </div>
                  ) : (
                    messages.map((msg, i) => (
                      <div key={i} className={`bubble-wrap ${msg.role}`}>
                        <span className="bubble-role">
                          {msg.role === "user" ? "You" : "ResearchAI"}
                        </span>
                        <div className={`bubble ${msg.role}`}>
                          {msg.role === "assistant"
                            ? renderRichText(msg.content)
                            : msg.content}
                          {msg.role === "assistant" &&
                            streaming &&
                            i === messages.length - 1 && (
                              <span className="stream-cursor" />
                            )}
                        </div>
                        {msg.citations?.length > 0 && (
                          <div className="inline-sources">
                            {msg.citations.map((c) => {
                              const key = `${i}-${c.source}`;
                              const open = !!expanded[key];
                              return (
                                <button
                                  key={key}
                                  type="button"
                                  className={`source-chip ${open ? "open" : ""}`}
                                  onClick={() => toggleSource(key)}
                                >
                                  <div className="source-chip-head">
                                    <strong>Source {c.source}</strong>
                                    <span>
                                      {c.filename}
                                      {c.page ? ` p.${c.page}` : ""}
                                    </span>
                                    <em>{Math.round(c.score * 100)}%</em>
                                  </div>
                                  {open && <p>{c.content}</p>}
                                </button>
                              );
                            })}
                          </div>
                        )}
                      </div>
                    ))
                  )}
                  <div ref={endRef} />
                </div>

                <form
                  className="composer"
                  onSubmit={(e) => {
                    e.preventDefault();
                    ask(input);
                  }}
                >
                  <input
                    id="question-input"
                    name="question"
                    type="text"
                    value={input}
                    onChange={(e) => setInput(e.target.value)}
                    placeholder="Ask anything about your indexed documents..."
                    disabled={streaming}
                  />
                  <button
                    type="submit"
                    className="send-circle"
                    disabled={streaming || !input.trim()}
                    title="Send question"
                  >
                    <Icon name="send" />
                  </button>
                </form>
              </section>
            )}

            {tab === "documents" && (
              <>
                <section
                  className={`card drop-card ${dragging ? "drag" : ""}`}
                  onDragOver={(e) => {
                    e.preventDefault();
                    setDragging(true);
                  }}
                  onDragLeave={() => setDragging(false)}
                  onDrop={(e) => {
                    e.preventDefault();
                    handleUpload(e.dataTransfer.files?.[0]);
                  }}
                >
                  <div>
                    <h3>Add research material</h3>
                    <p>
                      Drop a <strong>.pdf</strong>, <strong>.txt</strong>, or{" "}
                      <strong>.md</strong> file to chunk, embed with
                      all-MiniLM-L6-v2, and index into FAISS.
                    </p>
                  </div>
                  <button
                    className="btn-primary"
                    onClick={() => fileRef.current?.click()}
                    disabled={uploading}
                  >
                    {uploading ? "Indexing..." : "Choose file"}
                  </button>
                </section>

                <section className="card table-card">
                  <div className="card-head">
                    <h2>Documents</h2>
                    <span className="muted-sm">{docs.length} indexed</span>
                  </div>
                  {docs.length === 0 ? (
                    <p className="empty-inline">
                      No documents uploaded yet. Choose a file above to get started.
                    </p>
                  ) : (
                    <table className="doc-table">
                      <thead>
                        <tr>
                          <th>Document</th>
                          <th>ID</th>
                          <th>Chunks</th>
                          <th>Action</th>
                        </tr>
                      </thead>
                      <tbody>
                        {docs.map((d) => (
                          <tr key={d.id}>
                            <td className="td-name">
                              <span className="file-avatar">
                                {d.filename.split(".").pop()?.toUpperCase()}
                              </span>
                              <span title={d.filename}>{d.filename}</span>
                            </td>
                            <td className="td-id">#{d.id}</td>
                            <td>{d.chunk_count} chunks</td>
                            <td>
                              <button
                                className="btn-ghost-danger"
                                onClick={() => handleDelete(d.id)}
                                title="Remove from FAISS"
                              >
                                <Icon name="trash" /> Remove
                              </button>
                            </td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  )}
                </section>
              </>
            )}

            {tab === "sources" && (
              <section className="card sources-card">
                <div className="card-head">
                  <h2>Retrieved Context</h2>
                  <span className="muted-sm">
                    {latestSources.length} passages from last query
                  </span>
                </div>
                {latestSources.length === 0 ? (
                  <p className="empty-inline">
                    Ask a question on the Ask tab to inspect the exact FAISS
                    chunks retrieved for that answer.
                  </p>
                ) : (
                  <div className="source-full-list">
                    {latestSources.map((s) => (
                      <article key={s.source} className="source-full">
                        <div className="source-full-head">
                          <span className="pill-violet">Source {s.source}</span>
                          <strong>
                            {s.filename}
                            {s.page ? ` · Page ${s.page}` : ""}
                          </strong>
                          <span className="match-pill">
                            {Math.round(s.score * 100)}% match
                          </span>
                        </div>
                        <p>{s.content}</p>
                      </article>
                    ))}
                  </div>
                )}
              </section>
            )}
          </main>

          {/* Right insight column */}
          <aside className="side-col">
            <section className="card insight-card">
              <div className="card-head">
                <h2>Source Relevance</h2>
              </div>
              {latestSources.length === 0 ? (
                <p className="side-empty">
                  Similarity bars appear here after you ask your first question.
                </p>
              ) : (
                <ul className="bar-list">
                  {latestSources.map((s) => {
                    const pct = Math.round(s.score * 100);
                    return (
                      <li key={s.source}>
                        <div className="bar-label">
                          <span className="bar-badge">S{s.source}</span>
                          <span className="bar-name" title={s.filename}>
                            {s.filename}
                          </span>
                          <strong>{pct}%</strong>
                        </div>
                        <div className="bar-track">
                          <div className="bar-fill" style={{ width: `${pct}%` }} />
                        </div>
                      </li>
                    );
                  })}
                </ul>
              )}
            </section>

            <section className="card recent-card">
              <div className="card-head">
                <h2>Indexed Files</h2>
              </div>
              {docs.length === 0 ? (
                <p className="side-empty">
                  Upload a PDF, TXT, or MD file to start searching.
                </p>
              ) : (
                <ul className="recent-list">
                  {docs.slice(-4).reverse().map((d) => (
                    <li key={d.id}>
                      <span className="ext-circle">
                        {d.filename.split(".").pop()?.toUpperCase().slice(0, 3)}
                      </span>
                      <div className="recent-info">
                        <strong title={d.filename}>{d.filename}</strong>
                        <button
                          className="link-btn"
                          onClick={() => setTab("documents")}
                        >
                          {d.chunk_count} chunks · View
                        </button>
                      </div>
                    </li>
                  ))}
                </ul>
              )}
              <button
                className="btn-soft-full"
                onClick={() => fileRef.current?.click()}
                disabled={uploading}
              >
                {uploading ? "Indexing..." : "+ Upload document"}
              </button>
            </section>
          </aside>
        </div>
      </div>
    </div>
  );
}
