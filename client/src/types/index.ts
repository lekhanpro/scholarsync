export interface Document {
  id: string;
  user_id?: string;
  filename: string;
  original_name: string;
  total_pages: number;
  total_chunks: number;
  status: "processing" | "ready" | "error";
  error_message?: string;
  storage_path?: string;
  created_at: string;
}

export interface ChatMessage {
  id: string;
  role: "user" | "assistant";
  content: string;
  sources?: Source[];
  model?: string;
  /** An error notice rather than an answer; never sent back as history. */
  failed?: boolean;
  timestamp: Date;
}

export interface Source {
  document_id?: string;
  filename: string;
  page_number: number;
  excerpt: string;
  similarity: number;
}
