import { NextResponse } from "next/server";
import { ai, supabase } from "@/lib/clients";

export const maxDuration = 60;

interface MatchedChunk {
  id: number;
  doc_name: string;
  content: string;
  similarity: number;
}

function withTimeout<T>(promise: Promise<T>, ms: number, label: string): Promise<T> {
  return Promise.race([
    promise,
    new Promise<never>((_, reject) =>
      setTimeout(() => reject(new Error(`${label} timed out after ${ms / 1000}s`)), ms)
    ),
  ]);
}

async function generateWithRetry(prompt: string, agentName: string): Promise<string> {
  const apiKey = process.env.OPENROUTER_API_KEY || process.env.GROQ_API_KEY;
  if (!apiKey) {
    throw new Error("OPENROUTER_API_KEY Vercel Environment Variables mein missing hai.");
  }

  const res = await fetch("https://openrouter.ai/api/v1/chat/completions", {
    method: "POST",
    headers: {
      "Content-Type": "application/json",
      Authorization: `Bearer ${apiKey}`,
    },
    body: JSON.stringify({
      model: "meta-llama/llama-3.3-70b-instruct:free",
      messages: [{ role: "user", content: prompt }],
      max_tokens: 600,
    }),
    signal: AbortSignal.timeout(25000),
  });

  const data = await res.json();

  if (!res.ok) {
    throw new Error(`[OpenRouter] HTTP ${res.status}: ${data?.error?.message || JSON.stringify(data)}`);
  }

  const text = data?.choices?.[0]?.message?.content;
  if (!text) {
    throw new Error(`[OpenRouter] ${agentName} ne khali response bheja.`);
  }

  return text;
}

export async function POST(req: Request) {
  try {
    const { question } = await req.json();

    if (!question || !question.trim()) {
      return NextResponse.json({ error: "Question zaroori hai." }, { status: 400 });
    }

    // Step 1: Embedding
    const embedRes = await withTimeout(
      ai.models.embedContent({
        model: "gemini-embedding-001",
        contents: question.trim(),
        config: { outputDimensionality: 768 },
      }),
      15000,
      "Step 1 (Embedding)"
    );

    const queryEmbedding = embedRes.embeddings?.[0]?.values;
    if (!queryEmbedding) {
      return NextResponse.json({ error: "Query embedding generate nahi ho saki." }, { status: 500 });
    }

    // Step 2: Supabase pgvector RPC
    const { data: chunks, error: matchError } = await withTimeout(
      Promise.resolve(
        supabase.rpc("match_documents", {
          query_embedding: queryEmbedding,
          match_threshold: 0.4,
          match_count: 5,
        })
      ),
      15000,
      "Step 2 (Supabase RPC)"
    );

    if (matchError) {
      return NextResponse.json({ error: `Supabase RPC error: ${matchError.message}` }, { status: 500 });
    }

    const matchedChunks = (chunks || []) as MatchedChunk[];
    if (matchedChunks.length === 0) {
      return NextResponse.json({
        answer: "Uploaded documents mein is sawal se related koi relevant information nahi mili.",
        researchNotes: "No matching vector chunks found above threshold.",
        sources: [],
      });
    }

    const contextText = matchedChunks
      .map((chunk, i) => `[Source ${i + 1}: ${chunk.doc_name}]\n${chunk.content}`)
      .join("\n\n---\n\n");

    // Step 3: Research Agent
    const researchPrompt = `You are a strict Technical Research Agent.
Extract ONLY the verified technical facts from the provided context that answer the user's question.
- Cite sources using [Source N: filename].
- Do NOT invent or assume anything not present in the context.
- Return concise bullet points.

Context:
${contextText}

Question: ${question}`;

    const researchNotes = await generateWithRetry(researchPrompt, "Step 3 (Research Agent)");

    // Step 4: Architect Agent
    const architectPrompt = `You are a Senior Software Architect.
Using ONLY the Research Agent's verified notes below, write a clear, well-structured technical answer in Markdown (use headings, bullet points, and inline code formatting where helpful).
- Preserve source citations like [Source 1: filename].
- If any detail is missing from the notes, briefly state that it is not specified.

Research Notes:
${researchNotes}

User Question: ${question}`;

    const answer = await generateWithRetry(architectPrompt, "Step 4 (Architect Agent)");

    const sources = matchedChunks.map((chunk) => ({
      docName: chunk.doc_name,
      similarity: Number((chunk.similarity * 100).toFixed(1)),
      preview: chunk.content.length > 160 ? chunk.content.slice(0, 160) + "..." : chunk.content,
    }));

    return NextResponse.json({ answer, researchNotes, sources });
  } catch (err: unknown) {
    const message = err instanceof Error ? err.message : "Unknown error";
    return NextResponse.json({ error: message }, { status: 500 });
  }
}