import { Document } from "../types";
import { deleteDocument } from "../utils/api";

interface Props {
  documents: Document[];
  onRefresh: () => void;
}

export default function DocumentList({ documents, onRefresh }: Props) {
  const handleDelete = async (id: string) => {
    await deleteDocument(id);
    onRefresh();
  };

  if (documents.length === 0) {
    return <div className="doc-empty">No documents uploaded yet</div>;
  }

  return (
    <div className="doc-list">
      {documents.map((doc) => (
        <div key={doc.id} className="doc-item">
          <div className="doc-info">
            <span className="doc-name" title={doc.filename}>
              {doc.filename}
            </span>
            <span className="doc-meta">{doc.chunk_count} chunks</span>
          </div>
          <button
            className="doc-delete"
            onClick={() => handleDelete(doc.id)}
            title="Delete"
          >
            ×
          </button>
        </div>
      ))}
    </div>
  );
}
