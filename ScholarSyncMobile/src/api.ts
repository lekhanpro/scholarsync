import { API_BASE_URL } from './config';
import { supabase } from './supabase';
import type { DocumentPickerResponse } from 'react-native-document-picker';

export interface DocumentItem {
  id: string;
  original_name: string;
  status: 'processing' | 'ready' | 'error';
}

export interface SourceItem {
  filename: string;
  page_number: number;
  excerpt: string;
  similarity: number;
}

export interface ChatResponse {
  answer: string;
  sources: SourceItem[];
  model: string;
}

export interface ChatMessage {
  role: 'user' | 'assistant';
  content: string;
  sources?: SourceItem[];
}

async function request(path: string, init: RequestInit = {}): Promise<Response> {
  const { data } = await supabase.auth.getSession();
  const headers = new Headers(init.headers);
  if (data.session) {
    headers.set('Authorization', `Bearer ${data.session.access_token}`);
  }

  const response = await fetch(`${API_BASE_URL}${path}`, { ...init, headers });
  if (!response.ok) {
    const body = await response.json().catch(() => null);
    throw new Error(body?.error || `The server could not complete the request (${response.status})`);
  }
  return response;
}

export async function fetchDocuments(): Promise<DocumentItem[]> {
  const data = await (await request('/documents')).json();
  return data.documents || [];
}

export async function uploadPdf(file: DocumentPickerResponse) {
  const formData = new FormData();
  formData.append('pdf', {
    uri: file.uri,
    name: file.name || 'document.pdf',
    type: file.type || 'application/pdf',
  } as any);

  return (await request('/upload', { method: 'POST', body: formData })).json();
}

export async function deleteDocument(id: string) {
  await request(`/documents/${id}`, { method: 'DELETE' });
}

export async function chatQuery(query: string, documentIds?: string[]): Promise<ChatResponse> {
  const response = await request('/chat', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ query, documentIds }),
  });
  return response.json();
}
