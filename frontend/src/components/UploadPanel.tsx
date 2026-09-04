import { useRef, useState } from "react";
import { uploadDocument } from "../utils/api";

interface Props {
  onUpload: () => void;
}

export default function UploadPanel({ onUpload }: Props) {
  const fileRef = useRef<HTMLInputElement>(null);
  const [uploading, setUploading] = useState(false);
  const [dragOver, setDragOver] = useState(false);

  const handleFile = async (file: File) => {
    setUploading(true);
    try {
      await uploadDocument(file);
      onUpload();
    } finally {
      setUploading(false);
    }
  };

  const onDrop = (e: React.DragEvent) => {
    e.preventDefault();
    setDragOver(false);
    const file = e.dataTransfer.files[0];
    if (file) handleFile(file);
  };

  return (
    <div
      className={`upload-zone ${dragOver ? "drag-over" : ""}`}
      onDragOver={(e) => {
        e.preventDefault();
        setDragOver(true);
      }}
      onDragLeave={() => setDragOver(false)}
      onDrop={onDrop}
      onClick={() => fileRef.current?.click()}
    >
      <input
        ref={fileRef}
        type="file"
        accept=".txt,.pdf,.md"
        hidden
        onChange={(e) => e.target.files?.[0] && handleFile(e.target.files[0])}
      />
      <div className="upload-icon">{uploading ? "⏳" : "📄"}</div>
      <span>{uploading ? "Processing..." : "Drop file or click to upload"}</span>
      <small>.txt, .pdf, .md</small>
    </div>
  );
}
