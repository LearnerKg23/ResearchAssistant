export interface Document {
  id: string;
  filename: string;
  chunk_count: number;
  uploaded_at: string;
}

export interface Citation {
  id: string;
  content: string;
  score: number;
}

export interface Message {
  role: "user" | "assistant";
  content: string;
  citations?: Citation[];
}

export interface ProviderInfo {
  active: string;
  available: string[];
}

export interface Stats {
  total_documents: number;
  total_chunks: number;
  active_provider: string;
  available_providers: string[];
}
