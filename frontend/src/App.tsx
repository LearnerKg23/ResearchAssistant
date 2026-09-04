import { useState, useEffect, useCallback } from "react";
import { Document } from "./types";
import { getDocuments } from "./utils/api";
import ChatPanel from "./components/ChatPanel";
import UploadPanel from "./components/UploadPanel";
import DocumentList from "./components/DocumentList";
import SettingsPanel from "./components/SettingsPanel";

export default function App() {
  const [docs, setDocs] = useState<Document[]>([]);

  const refresh = useCallback(async () => {
    try {
      setDocs(await getDocuments());
    } catch {
      /* backend not ready */
    }
  }, []);

  useEffect(() => {
    refresh();
  }, [refresh]);

  return (
    <div className="app">
      <aside className="sidebar">
        <div className="sidebar-header">
          <h1>🔬 Research<span>AI</span></h1>
        </div>
        <UploadPanel onUpload={refresh} />
        <DocumentList documents={docs} onRefresh={refresh} />
        <div className="sidebar-footer">
          <SettingsPanel />
        </div>
      </aside>
      <main className="main">
        <ChatPanel />
      </main>
    </div>
  );
}
