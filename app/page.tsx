"use client";

import { useState, useEffect } from "react";
import ReactMarkdown from "react-markdown";
import {
  FileText,
  Send,
  Database,
  Bot,
  Search,
  CheckCircle2,
  AlertCircle,
  Loader2,
  Sparkles,
  Trash2,
} from "lucide-react";

interface SourceItem {
  docName: string;
  similarity: number;
  preview: string;
}

interface QueryResult {
  answer: string;
  researchNotes: string;
  sources: SourceItem[];
}

interface DocSummary {
  docName: string;
  chunks: number;
}

export default function Home() {
  // Ingestion states
  const [docName, setDocName] = useState("");
  const [content, setContent] = useState("");
  const [ingesting, setIngesting] = useState(false);
  const [ingestStatus, setIngestStatus] = useState<{
    type: "success" | "error";
    text: string;
  } | null>(null);

  // Uploaded documents list
  const [docs, setDocs] = useState<DocSummary[]>([]);
  const [deletingDoc, setDeletingDoc] = useState<string | null>(null);

  // Query states
  const [question, setQuestion] = useState("");
  const [querying, setQuerying] = useState(false);
  const [queryError, setQueryError] = useState<string | null>(null);
  const [result, setResult] = useState<QueryResult | null>(null);

  async function fetchDocuments() {
    try {
      const res = await fetch("/api/documents");
      const data = await res.json();
      if (res.ok && data.documents) {
        setDocs(data.documents);
      }
    } catch {
      // silent fail
    }
  }

  useEffect(() => {
    fetchDocuments();
  }, []);

  async function handleDeleteDoc(name: string) {
    setDeletingDoc(name);
    try {
      const res = await fetch("/api/documents", {
        method: "DELETE",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ docName: name }),
      });
      if (res.ok) {
        setDocs((prev) => prev.filter((d) => d.docName !== name));
      }
    } finally {
      setDeletingDoc(null);
    }
  }

  async function handleIngest(e: React.FormEvent) {
    e.preventDefault();
    if (!docName.trim() || !content.trim()) return;

    setIngesting(true);
    setIngestStatus(null);

    try {
      const res = await fetch("/api/ingest", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ docName, content }),
      });

      const data = await res.json();
      if (!res.ok) throw new Error(data.error || "Ingest fail ho gaya.");

      setIngestStatus({ type: "success", text: data.message });
      setDocName("");
      setContent("");
      fetchDocuments();
    } catch (err: unknown) {
      setIngestStatus({
        type: "error",
        text: err instanceof Error ? err.message : "Koi error aa gaya.",
      });
    } finally {
      setIngesting(false);
    }
  }

  async function handleQuery(e: React.FormEvent) {
    e.preventDefault();
    if (!question.trim()) return;

    setQuerying(true);
    setQueryError(null);

    try {
      const res = await fetch("/api/query", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ question }),
      });

      const data = await res.json();
      if (!res.ok) throw new Error(data.error || "Query fail ho gayi.");

      setResult(data);
    } catch (err: unknown) {
      setQueryError(err instanceof Error ? err.message : "Koi error aa gaya.");
    } finally {
      setQuerying(false);
    }
  }

  return (
    <main className="min-h-screen bg-slate-950 text-slate-100 p-4 md:p-8">
      <div className="max-w-7xl mx-auto space-y-6">
        {/* Header */}
        <header className="flex flex-col md:flex-row md:items-center md:justify-between border-b border-slate-800 pb-5 gap-3">
          <div>
            <div className="flex items-center gap-2 text-emerald-400 text-sm font-medium mb-1">
              <Sparkles className="w-4 h-4" />
              <span>Multi-Agent RAG Architecture</span>
            </div>
            <h1 className="text-2xl md:text-3xl font-bold tracking-tight">
              AI Doc Architect
            </h1>
            <p className="text-slate-400 text-sm mt-1">
              Supabase pgvector + Gemini Embeddings + Research &amp; Architect Agents
            </p>
          </div>
          <div className="flex items-center gap-2 text-xs text-slate-400 bg-slate-900 border border-slate-800 px-3 py-2 rounded-lg w-fit">
            <Database className="w-4 h-4 text-emerald-400" />
            <span>Indexed Docs: {docs.length}</span>
          </div>
        </header>

        {/* Main 2-Column Grid */}
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
          {/* Left Panel: Document Ingestion + Doc List */}
          <section className="lg:col-span-5 space-y-5 h-fit">
            <div className="bg-slate-900/70 border border-slate-800 rounded-xl p-5 flex flex-col gap-4">
              <div className="flex items-center gap-2">
                <FileText className="w-5 h-5 text-emerald-400" />
                <h2 className="text-lg font-semibold">1. Add Technical Doc</h2>
              </div>

              <form onSubmit={handleIngest} className="space-y-4">
                <div>
                  <label className="block text-xs font-medium text-slate-400 mb-1.5">
                    Document Name
                  </label>
                  <input
                    type="text"
                    placeholder="e.g., auth-architecture.md"
                    value={docName}
                    onChange={(e) => setDocName(e.target.value)}
                    className="w-full rounded-lg bg-slate-950 border border-slate-800 px-3 py-2 text-sm focus:outline-none focus:border-emerald-500"
                    required
                  />
                </div>

                <div>
                  <label className="block text-xs font-medium text-slate-400 mb-1.5">
                    Document Content (README, API Docs, Notes)
                  </label>
                  <textarea
                    rows={8}
                    placeholder="Yahan apna technical text paste karein..."
                    value={content}
                    onChange={(e) => setContent(e.target.value)}
                    className="w-full rounded-lg bg-slate-950 border border-slate-800 px-3 py-2 text-sm focus:outline-none focus:border-emerald-500 resize-y"
                    required
                  />
                </div>

                <button
                  type="submit"
                  disabled={ingesting}
                  className="w-full flex items-center justify-center gap-2 bg-emerald-600 hover:bg-emerald-500 disabled:opacity-50 text-white font-medium text-sm py-2.5 rounded-lg transition cursor-pointer"
                >
                  {ingesting ? (
                    <>
                      <Loader2 className="w-4 h-4 animate-spin" />
                      <span>Chunking &amp; Embedding...</span>
                    </>
                  ) : (
                    <>
                      <Database className="w-4 h-4" />
                      <span>Save to Vector Database</span>
                    </>
                  )}
                </button>
              </form>

              {ingestStatus && (
                <div
                  className={`flex items-start gap-2 text-sm p-3 rounded-lg border ${
                    ingestStatus.type === "success"
                      ? "bg-emerald-950/50 border-emerald-800 text-emerald-300"
                      : "bg-red-950/50 border-red-800 text-red-300"
                  }`}
                >
                  {ingestStatus.type === "success" ? (
                    <CheckCircle2 className="w-4 h-4 mt-0.5 shrink-0" />
                  ) : (
                    <AlertCircle className="w-4 h-4 mt-0.5 shrink-0" />
                  )}
                  <span>{ingestStatus.text}</span>
                </div>
              )}
            </div>

            {/* Uploaded Documents List */}
            <div className="bg-slate-900/70 border border-slate-800 rounded-xl p-5 space-y-3">
              <div className="flex items-center justify-between">
                <h3 className="text-sm font-semibold text-slate-200">
                  Knowledge Base ({docs.length})
                </h3>
                <span className="text-xs text-slate-500">Supabase pgvector</span>
              </div>

              {docs.length === 0 ? (
                <p className="text-xs text-slate-500">
                  Abhi koi document upload nahi hua.
                </p>
              ) : (
                <ul className="space-y-2">
                  {docs.map((doc) => (
                    <li
                      key={doc.docName}
                      className="flex items-center justify-between gap-2 bg-slate-950 border border-slate-800 rounded-lg px-3 py-2 text-xs"
                    >
                      <div className="flex items-center gap-2 min-w-0">
                        <FileText className="w-3.5 h-3.5 text-emerald-400 shrink-0" />
                        <span className="text-slate-200 truncate font-medium">
                          {doc.docName}
                        </span>
                        <span className="text-slate-500 shrink-0">
                          ({doc.chunks} {doc.chunks === 1 ? "chunk" : "chunks"})
                        </span>
                      </div>
                      <button
                        onClick={() => handleDeleteDoc(doc.docName)}
                        disabled={deletingDoc === doc.docName}
                        title="Delete document"
                        className="text-slate-500 hover:text-red-400 transition cursor-pointer disabled:opacity-50"
                      >
                        {deletingDoc === doc.docName ? (
                          <Loader2 className="w-3.5 h-3.5 animate-spin" />
                        ) : (
                          <Trash2 className="w-3.5 h-3.5" />
                        )}
                      </button>
                    </li>
                  ))}
                </ul>
              )}
            </div>
          </section>

          {/* Right Panel: Multi-Agent Query */}
          <section className="lg:col-span-7 bg-slate-900/70 border border-slate-800 rounded-xl p-5 flex flex-col gap-5">
            <div className="flex items-center gap-2">
              <Bot className="w-5 h-5 text-sky-400" />
              <h2 className="text-lg font-semibold">2. Ask Multi-Agent Assistant</h2>
            </div>

            <form onSubmit={handleQuery} className="flex gap-2">
              <input
                type="text"
                placeholder="Apne uploaded docs ke baare mein koi bhi technical sawal poochein..."
                value={question}
                onChange={(e) => setQuestion(e.target.value)}
                className="flex-1 rounded-lg bg-slate-950 border border-slate-800 px-4 py-2.5 text-sm focus:outline-none focus:border-sky-500"
                required
              />
              <button
                type="submit"
                disabled={querying}
                className="flex items-center gap-2 bg-sky-600 hover:bg-sky-500 disabled:opacity-50 text-white font-medium text-sm px-4 py-2.5 rounded-lg transition cursor-pointer"
              >
                {querying ? (
                  <Loader2 className="w-4 h-4 animate-spin" />
                ) : (
                  <Send className="w-4 h-4" />
                )}
                <span>Ask</span>
              </button>
            </form>

            {queryError && (
              <div className="flex items-start gap-2 text-sm p-3 rounded-lg bg-red-950/50 border border-red-800 text-red-300">
                <AlertCircle className="w-4 h-4 mt-0.5 shrink-0" />
                <span>{queryError}</span>
              </div>
            )}

            {querying && (
              <div className="p-6 rounded-lg bg-slate-950/60 border border-slate-800 text-center space-y-2">
                <Loader2 className="w-6 h-6 animate-spin text-sky-400 mx-auto" />
                <p className="text-sm text-slate-300">
                  Research Agent vector chunks search kar raha hai aur Architect Agent jawab tayyar kar raha hai...
                </p>
              </div>
            )}

            {result && !querying && (
              <div className="space-y-4">
                {/* Architect Agent Final Answer (Markdown Rendered) */}
                <div className="rounded-lg bg-slate-950 border border-sky-900/60 p-5 space-y-3">
                  <div className="flex items-center gap-2 text-sky-400 text-xs font-semibold uppercase tracking-wider">
                    <Bot className="w-4 h-4" />
                    <span>Architect Agent — Final Answer</span>
                  </div>
                  <div className="text-sm text-slate-200 leading-relaxed space-y-3 [&_h1]:text-lg [&_h1]:font-bold [&_h2]:text-base [&_h2]:font-bold [&_h3]:text-sm [&_h3]:font-semibold [&_h3]:text-sky-300 [&_h3]:mt-4 [&_ul]:list-disc [&_ul]:pl-5 [&_ul]:space-y-1 [&_ol]:list-decimal [&_ol]:pl-5 [&_ol]:space-y-1 [&_strong]:text-white [&_strong]:font-semibold [&_code]:bg-slate-800 [&_code]:px-1.5 [&_code]:py-0.5 [&_code]:rounded [&_code]:text-emerald-300 [&_hr]:border-slate-800">
                    <ReactMarkdown>{result.answer}</ReactMarkdown>
                  </div>
                </div>

                {/* Research Agent Extracted Notes */}
                <details className="rounded-lg bg-slate-950/70 border border-slate-800 p-4">
                  <summary className="cursor-pointer flex items-center gap-2 text-xs font-semibold uppercase tracking-wider text-amber-400">
                    <Search className="w-4 h-4" />
                    <span>Research Agent — Verified Notes (Click to expand)</span>
                  </summary>
                  <div className="mt-3 text-xs text-slate-300 leading-relaxed border-t border-slate-800 pt-3 space-y-2 [&_ul]:list-disc [&_ul]:pl-5 [&_strong]:text-white">
                    <ReactMarkdown>{result.researchNotes}</ReactMarkdown>
                  </div>
                </details>

                {/* Retrieved Sources */}
                {result.sources.length > 0 && (
                  <div className="space-y-2">
                    <h3 className="text-xs font-semibold uppercase tracking-wider text-slate-400">
                      Retrieved Vector Sources ({result.sources.length})
                    </h3>
                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                      {result.sources.map((src, idx) => (
                        <div
                          key={idx}
                          className="rounded-lg bg-slate-950 border border-slate-800 p-3 text-xs space-y-1"
                        >
                          <div className="flex items-center justify-between gap-2">
                            <span className="font-medium text-emerald-400 truncate">
                              {src.docName}
                            </span>
                            <span className="px-1.5 py-0.5 rounded bg-emerald-950 text-emerald-300 border border-emerald-800 shrink-0">
                              {src.similarity}% match
                            </span>
                          </div>
                          <p className="text-slate-400 line-clamp-2">
                            {src.preview}
                          </p>
                        </div>
                      ))}
                    </div>
                  </div>
                )}
              </div>
            )}
          </section>
        </div>
      </div>
    </main>
  );
}