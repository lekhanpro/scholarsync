-- Enable pgvector extension
create extension if not exists vector;

-- Documents table (per-user)
create table if not exists documents (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null,
  filename text not null,
  original_name text not null,
  storage_path text,
  total_pages integer default 0,
  total_chunks integer default 0,
  status text default 'processing' check (status in ('processing', 'ready', 'error')),
  error_message text,
  created_at timestamptz default now()
);

-- Document chunks with vector embeddings
create table if not exists document_chunks (
  id uuid primary key default gen_random_uuid(),
  document_id uuid references documents(id) on delete cascade,
  user_id uuid not null,
  content text not null,
  page_number integer not null,
  chunk_index integer not null,
  metadata jsonb default '{}', -- stores source metadata such as section hints, offsets, and neighbor links
  embedding vector(384),
  created_at timestamptz default now()
);

-- IVFFlat index for fast similarity search
create index if not exists document_chunks_embedding_idx
  on document_chunks using ivfflat (embedding vector_cosine_ops)
  with (lists = 100);

-- RPC function for similarity search (scoped by user)
create or replace function match_documents(
  query_embedding text,
  match_threshold float default 0.3,
  match_count int default 8,
  filter_document_ids uuid[] default null,
  filter_user_id uuid default null
)
returns table (
  id uuid,
  document_id uuid,
  content text,
  page_number integer,
  chunk_index integer,
  metadata jsonb,
  similarity float
)
language plpgsql
as $$
begin
  return query
  select
    dc.id,
    dc.document_id,
    dc.content,
    dc.page_number,
    dc.chunk_index,
    dc.metadata,
    1 - (dc.embedding <=> query_embedding::vector) as similarity
  from document_chunks dc
  where
    (filter_document_ids is null or dc.document_id = any(filter_document_ids))
    and (filter_user_id is null or dc.user_id = filter_user_id)
    and 1 - (dc.embedding <=> query_embedding::vector) > match_threshold
  order by dc.embedding <=> query_embedding::vector
  limit match_count;
end;
$$;

-- Row level security. Required: the anon key ships in the web client, so
-- without it anyone could read every user's documents through Supabase's API.
-- Users may only read: all writes go through the server, whose service role
-- key bypasses these policies.
alter table documents enable row level security;
alter table document_chunks enable row level security;
create policy "Users can read own documents" on documents
  for select using (auth.uid() = user_id);

create policy "Users can read own chunks" on document_chunks
  for select using (auth.uid() = user_id);
