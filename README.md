<div align="center">

# ScholarSync

### AI-Powered PDF Study Assistant

Upload your PDFs. Ask questions across all your documents. Get cited answers with page numbers in seconds.

[![MIT License](https://img.shields.io/badge/License-MIT-violet.svg)](LICENSE)
[![GitHub Stars](https://img.shields.io/github/stars/lekhanpro/scholarsync?style=flat&color=violet)](https://github.com/lekhanpro/scholarsync/stargazers)
[![GitHub Forks](https://img.shields.io/github/forks/lekhanpro/scholarsync?style=flat&color=indigo)](https://github.com/lekhanpro/scholarsync/network/members)
[![GitHub Issues](https://img.shields.io/github/issues/lekhanpro/scholarsync?style=flat)](https://github.com/lekhanpro/scholarsync/issues)
[![PRs Welcome](https://img.shields.io/badge/PRs-welcome-brightgreen.svg)](CONTRIBUTING.md)
[![Built with TypeScript](https://img.shields.io/badge/TypeScript-5.9-blue?logo=typescript&logoColor=white)](https://www.typescriptlang.org/)
[![Built with React](https://img.shields.io/badge/React-19-61DAFB?logo=react&logoColor=white)](https://react.dev/)
[![Powered by Groq](https://img.shields.io/badge/Powered_by-Groq-orange)](https://groq.com/)
[![Supabase](https://img.shields.io/badge/Supabase-pgvector-3ECF8E?logo=supabase&logoColor=white)](https://supabase.com/)

</div>

---

## About

ScholarSync is a full-stack Retrieval-Augmented Generation (RAG) application that transforms your PDF documents into an intelligent, searchable knowledge base. Built for students, researchers, and anyone who works with large volumes of documents, ScholarSync lets you upload multiple PDFs, ask natural language questions across all of them, and receive accurate, cited answers with exact page references.

The system parses your PDFs, splits them into semantic chunks, generates vector embeddings using HuggingFace models, stores them in a Supabase pgvector database, and uses a model hosted by Groq to generate answers grounded in your actual documents.

## Features

- **Multi-PDF Upload** -- Drag and drop multiple lecture notes, textbooks, and papers. Each PDF is parsed and indexed automatically.
- **Hybrid Retrieval Pipeline** -- Retrieval combines multi-query vector search, lightweight lexical fusion, and MMR-style context selection for better recall and less duplicate evidence.
- **Cross-Document Queries** -- Ask questions that span multiple documents. Follow-up questions are rewritten into standalone search queries when needed so retrieval stays anchored across turns.
- **Grounded Citations** -- Every response is grounded in curated source blocks with stable `[S1]`, `[S2]` prompt citations matched by labelled source buttons with file name and page.
- **Streaming Answers** -- Answers appear token by token from Groq's inference API. Click a source to open the cited page.
- **Scanned PDFs** -- Files without a text layer fall back to OCR (Tesseract).
- **Conversation History** -- Multi-turn chat that maintains context across questions for natural follow-up queries.
- **Modern UI** -- Glassmorphism design with smooth Framer Motion animations, dark mode, and responsive layout.
- **Document Management** -- View, manage, and delete uploaded documents. Track processing status in real time.

## Architecture

```
                          ScholarSync Architecture
 ============================================================================

  User Browser (React SPA)
       |
       |  HTTP / REST
       v
  Express API Server (Node.js)
       |
       |--- POST /api/upload -----> PDF Parsing (PDF.js / OCR)
       |                                 |
       |                                 v
       |                           Text Chunking (LangChain)
       |                                 |
       |                                 v
       |                           Embedding (HuggingFace API)
       |                                 |
       |                                 v
       |                           Store in Supabase pgvector
       |
       |--- POST /api/chat ------> Query Rewrite + Expansion (Groq)
       |                                 |
       |                                 v
       |                      Hybrid Retrieval + Fusion (pgvector + lexical)
       |                                 |
       |                                 v
       |                    Diverse Context Packing + Grounded Answer (Groq)
       |                                 |
       |                                 v
       |                           Return cited response
       |
       |--- GET /api/documents --> List documents from Supabase
       |--- DELETE /api/documents/:id --> Remove document + chunks
       |--- GET /api/health -----> Health check

 ============================================================================
```

## Tech Stack

| Category | Technology | Purpose |
|----------|-----------|---------|
| **Frontend** | React 19, TypeScript | Component-based UI with type safety |
| **Styling** | Tailwind CSS, Framer Motion | Utility-first CSS with smooth animations |
| **Backend** | Node.js, Express, TypeScript | REST API server |
| **LLM** | Groq API (`openai/gpt-oss-120b` by default) | Answer generation |
| **Embeddings** | HuggingFace Inference Providers | all-MiniLM-L6-v2 model, 384-dim vectors |
| **Vector DB** | Supabase pgvector | PostgreSQL with vector similarity search |
| **PDF Parsing** | PDF.js, Tesseract | Extract text per page, with OCR for scans |
| **Text Splitting** | LangChain | RecursiveCharacterTextSplitter for semantic chunking |
| **Build Tools** | Vite, tsx | Fast development and build tooling |

## Getting Started

### Prerequisites

- **Node.js** >= 22.22.0 (`.nvmrc` selects 24)
- A **Groq** account ([console.groq.com](https://console.groq.com/keys))
- A **Supabase** project ([supabase.com](https://supabase.com/))
- A **HuggingFace** account ([huggingface.co](https://huggingface.co/settings/tokens))

### 1. Clone the Repository

```bash
git clone https://github.com/lekhanpro/scholarsync.git
cd scholarsync
```

### 2. Install Dependencies

```bash
npm run install:all   # root, client/ and server/
```

### 3. Set Up Environment Variables

Copy the example environment file and fill in your API keys:

```bash
cp .env.example .env
```

| Variable | Description | Where to Get It |
|----------|-------------|-----------------|
| `GROQ_API_KEY` | API key for Groq LLM inference | [console.groq.com/keys](https://console.groq.com/keys) |
| `SUPABASE_URL` | Your Supabase project URL | Supabase Dashboard > Settings > API |
| `SUPABASE_SERVICE_ROLE_KEY` | Supabase service role key (server-side) | Supabase Dashboard > Settings > API |
| `VITE_SUPABASE_URL`, `VITE_SUPABASE_ANON_KEY` | Same project URL and the public anon key, for the web client | Supabase Dashboard > Settings > API |
| `HF_API_KEY` | HuggingFace token allowed to make Inference Providers calls | [huggingface.co/settings/tokens](https://huggingface.co/settings/tokens) |
| `GROQ_MODEL` | Groq model ID (default: `openai/gpt-oss-120b`) | Optional |
| `RAG_*` | Optional retrieval/chunking tuning knobs (see `.env.example`) | Optional |
| `PORT` | Server port (default: `3001`) | Optional |
| `NODE_ENV` | Environment (`development` or `production`) | Optional |
| `CLIENT_URL` | Frontend URL for CORS in production | Required for production |

### 4. Set Up Supabase

1. Run [`supabase/schema.sql`](supabase/schema.sql) once in the Supabase SQL Editor. It creates the tables, the vector search function and the row level security policies.
2. Create a **private** Storage bucket named `documents`.

Row level security is not optional. The web client contains the public anon key, so without it anyone could read all documents through Supabase's own API.

### 5. Run the Application

```bash
npm run dev
```

This starts both the frontend and backend concurrently:

- **Frontend:** [http://localhost:5173](http://localhost:5173)
- **Backend:** [http://localhost:3001](http://localhost:3001)

PDFs are processed during the upload request, so large or scanned files take a while.

## Testing

```bash
npm run typecheck
npm test
npm run build
```

The API tests run the real server against in-memory stand-ins for Supabase, HuggingFace and Groq, so they need no accounts or network.

## API Endpoints

| Method | Endpoint | Description |
|--------|----------|-------------|
| `POST` | `/api/upload` | Upload a PDF file (multipart form, field: `pdf`) |
| `GET` | `/api/documents` | List all uploaded documents |
| `GET` | `/api/documents/:id/url` | Get a signed URL for PDF preview |
| `DELETE` | `/api/documents/:id` | Delete a document and its chunks |
| `POST` | `/api/chat` | Send a chat query (JSON body: `{ query, documentIds?, conversationHistory? }`) |
| `POST` | `/api/chat/stream` | Stream a chat response (SSE) |
| `GET` | `/api/health` | Health check endpoint |

All endpoints except `/api/health` require `Authorization: Bearer <supabase_access_token>`. Errors are JSON: `{ "error": "message" }`.

Uploads are limited to 50 MB by the server. On Vercel, the platform refuses request bodies above 4.5 MB before they reach it.

### Chat Request Example

```json
{
  "query": "What is the definition of pointers?",
  "documentIds": ["uuid-1", "uuid-2"],
  "conversationHistory": [
    { "role": "user", "content": "Previous question" },
    { "role": "assistant", "content": "Previous answer" }
  ]
}
```

### Chat Response Example

```json
{
  "answer": "Based on your documents, a pointer is a variable that stores a memory address...",
  "sources": [
    {
      "document_id": "uuid-1",
      "filename": "lecture_notes.pdf",
      "page_number": 12,
      "excerpt": "A pointer is a variable that stores...",
      "similarity": 0.89
    }
  ],
  "model": "openai/gpt-oss-120b"
}
```

## Mobile App (React Native)

The bare React Native client lives in `ScholarSyncMobile/`.

1. Configure `ScholarSyncMobile/src/config.ts` with your API base URL and Supabase keys.
2. Install dependencies:

```bash
cd ScholarSyncMobile
npm install
```

3. Run on Android:

```bash
npm run android
```

To check it without a device: `npm run typecheck` and `npm test`.

For iOS, open `ScholarSyncMobile/ios/ScholarSyncMobile.xcworkspace` in Xcode and run.

## Deploy to Vercel

`vercel.json` builds the web client and serves `api/` as functions. Set the server and `VITE_*` variables from step 3 in the Vercel project; leave `VITE_API_BASE` unset.

## Deploy to Render

This repo includes a Render Blueprint in `render.yaml` that provisions:
- `scholarsync-web` (web service)

### Steps
1. Render Dashboard → **New** → **Blueprint**
2. Select the `lekhanpro/scholarsync` repo (branch `main`)
3. Set required environment variables (below), then deploy.

### Required Environment Variables

**Web service**
- `SUPABASE_URL`
- `SUPABASE_SERVICE_ROLE_KEY`
- `SUPABASE_STORAGE_BUCKET` (e.g. `documents`)
- `HF_API_KEY`
- `GROQ_API_KEY`
- `POSTHOG_KEY`
- `POSTHOG_HOST` (default `https://app.posthog.com`)
- `VITE_SUPABASE_URL`
- `VITE_SUPABASE_ANON_KEY`
- `VITE_POSTHOG_KEY`
- `VITE_POSTHOG_HOST`
- `CLIENT_URL` (set to your Render URL after first deploy, then redeploy)

## Deploy to GitHub Pages

GitHub Pages hosts only the frontend. API calls must go to a deployed backend URL.

### Steps
1. GitHub repo → **Settings** → **Pages**
2. Under **Build and deployment**, set **Source** to **GitHub Actions**
3. In repo **Settings** → **Secrets and variables** → **Actions**, add:
- `VITE_SUPABASE_URL`
- `VITE_SUPABASE_ANON_KEY`
- `VITE_POSTHOG_KEY`
- `VITE_POSTHOG_HOST`
- `VITE_API_BASE` (example: `https://scholarsync-dun.vercel.app/api`)
4. Push to `main`; workflow `.github/workflows/pages.yml` deploys automatically once Pages is enabled

## Project Structure

```
scholarsync/
├── api/                     # Vercel functions, thin wrappers around server/src
├── client/                  # React web app
│   └── src/
│       ├── components/
│       ├── context/         # Sign-in state
│       ├── hooks/
│       ├── lib/             # Supabase and PostHog clients
│       ├── pages/
│       └── services/        # API client
├── server/                  # Express API
│   ├── src/
│   │   ├── config/
│   │   ├── controllers/
│   │   ├── lib/             # Validation, errors, upload and stream helpers
│   │   ├── middleware/
│   │   ├── routes/
│   │   ├── services/        # PDF parsing, chunking, embedding, retrieval, answers
│   │   ├── app.ts           # Express app
│   │   ├── index.ts         # Starts the server
│   │   └── serverless.ts    # Shared wrapper for api/
│   └── tests/
├── supabase/schema.sql      # Database setup
├── ScholarSyncMobile/       # React Native app
├── render.yaml              # Render deployment
└── vercel.json              # Vercel deployment
```

## Contributing

Contributions are welcome! Please read our [Contributing Guide](CONTRIBUTING.md) to learn about our development process, how to propose bug fixes and improvements, and how to build and test your changes.

Please note that this project is released with a [Code of Conduct](CODE_OF_CONDUCT.md). By participating in this project you agree to abide by its terms.

## License

This project is licensed under the MIT License. See the [LICENSE](LICENSE) file for details.

## Acknowledgments

- [Groq](https://groq.com/) -- For providing lightning-fast LLM inference
- [Supabase](https://supabase.com/) -- For the PostgreSQL database with pgvector support
- [HuggingFace](https://huggingface.co/) -- For the embedding models and Inference API
- [LangChain](https://www.langchain.com/) -- For the text splitting utilities
- [Tailwind CSS](https://tailwindcss.com/) -- For the utility-first CSS framework
- [Framer Motion](https://www.framer.com/motion/) -- For the animation library
- [Lucide](https://lucide.dev/) -- For the icon set

---

<div align="center">

Built by [lekhanpro](https://github.com/lekhanpro)

If this project helped you, consider giving it a star on GitHub.

</div>

