# AI Doc Architect

A full-stack **Multi-Agent RAG (Retrieval-Augmented Generation)** platform that indexes technical documentation into a vector database and answers engineering queries with verified citations.

**Live Demo:** [ai-doc-architect.vercel.app](https://ai-doc-architect.vercel.app)

## Architecture

1. **Ingestion Pipeline:** Technical docs are chunked, embedded using **Gemini Embeddings (`gemini-embedding-001`, 768-dim)**, and stored in **Supabase (`pgvector`)**.
2. **Semantic Retrieval:** User queries are embedded and matched against stored chunks via a custom PostgreSQL RPC (`match_documents`) using cosine similarity.
3. **Multi-Agent Reasoning:**
   - **Research Agent:** Extracts only verified technical facts from retrieved chunks with strict `[Source N: filename]` citations—zero hallucination.
   - **Architect Agent:** Synthesizes the Research Agent's verified notes into a structured, production-grade Markdown response, explicitly flagging any missing details.

## Tech Stack

- **Framework:** Next.js (App Router), TypeScript, Tailwind CSS
- **Vector Database:** Supabase (`pgvector` + custom SQL RPC)
- **Embeddings:** Google Gemini API (`gemini-embedding-001`)
- **LLM Inference:** OpenRouter API (`openrouter/free` dynamic routing with serverless timeout handling)
- **Deployment:** Vercel

## Local Setup

1. Clone the repository:
   ```bash
   git clone [https://github.com/ImranBhatti18/ai-doc-architect.git](https://github.com/ImranBhatti18/ai-doc-architect.git)
   cd ai-doc-architect
