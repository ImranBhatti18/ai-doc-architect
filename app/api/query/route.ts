import { NextResponse } from "next/server";
import { ai, supabase } from "@/lib/clients";

export const maxDuration = 60;

interface MatchedChunk {
  id: number;
  doc_name: string;
  content: string;
  similarity: number;
}

async function generateWithRetry(prompt: string, retries = 2): Promise<string> {
  const models = ["gemini-2.5-flash", "gemini-2.0-flash"];
  let lastError = "Unknown error";

  for (const model of models) {
    for (let attempt = 1; attempt <= retries; attempt++) {
      try {
        const res = await ai.models.generateContent({
          model,
          contents: prompt,
        });
        if (res.text) return res.text;
      } catch (err: unknown) {
        const msg = err instanceof Error ? err.message : String(err);
        lastError = `[${model}] ${msg}`;

        // Agar API key invalid ho toh foran ruk jao
        if (
          msg.includes("401") ||
          msg.includes("403") ||
          msg.includes("API_KEY_INVALID")
        ) {
          throw new Error(lastError);
        }

        // Agar model not found ho toh agle model par shift ho jao
        if (msg.includes("404") || msg.includes("NOT_FOUND")) {
          break;
        }

        // 503 ya 429 par 2 second ruk kar retry karo
        if (attempt < retries) {
          await new Promise((r) => setTimeout(r, 2000));
        }
      }
    }
  }

  throw new Error(lastError);
}

export async function POST(req: Request) {
  try {
    const { question } = await req.json();

    if (!question || !question.trim()) {
      return NextResponse.json(
        { error: "Question zaroori hai." },
        { status: 400 }
      );
    }

    // 1. User ke sawal ka embedding banana
    const embedRes = await ai.models.embedContent({
      model: "gemini-embedding-001",
      contents: question.trim(),
      config: { outputDimensionality: 768 },
    });

    const queryEmbedding = embedRes.embeddings?.[0]?.values;
    if (!queryEmbedding) {
      return NextResponse.json(
        { error: "Query embedding generate nahi ho saki." },
        { status: 500 }
      );
    }

    // 2. Supabase pgvector se relevant chunks search karna
    const { data: chunks, error: matchError } = await supabase.rpc(
      "match_documents",
      {
        query_embedding: queryEmbedding,
        match_threshold: 0.4,
        match_count: 5,
      }
    );

    if (matchError) {
      return NextResponse.json(
        { error: `Supabase RPC error: ${matchError.message}` },
        { status: 500 }
      );
    }

    const matchedChunks = (chunks || []) as MatchedChunk[];

    if (matchedChunks.length === 0) {
      return NextResponse.json({
        answer:
          "Uploaded documents mein is sawal se related koi relevant information nahi mili.",
        researchNotes: "No matching vector chunks found above threshold.",
        sources: [],
      });
    }

    // Context tayyar karna
    const contextText = matchedChunks
      .map(
        (chunk, i) =>
          `[Source ${i + 1}: ${chunk.doc_name}]\n${chunk.content}`
      )
      .join("\n\n---\n\n");

    // 3. Agent 1: Research Agent (sirf verified facts extract karna)
    const researchPrompt = `You are a strict Technical Research Agent.
Extract ONLY the verified technical facts from the provided context that answer the user's question.
- Cite sources using [Source N: filename].
- Do NOT invent or assume anything not present in the context.
- Return concise bullet points.

Context:
${contextText}

Question: ${question}`;

    const researchNotes = await generateWithRetry(researchPrompt);

    // 4. Agent 2: Architect Agent (structured final answer banana)
    const architectPrompt = `You are a Senior Software Architect.
Using ONLY the Research Agent's verified notes below, write a clear, well-structured technical answer in Markdown (use headings, bullet points, and inline code formatting where helpful).
- Preserve source citations like [Source 1: filename].
- If any detail is missing from the notes, briefly state that it is not specified.

Research Notes:
${researchNotes}

User Question: ${question}`;

    const answer = await generateWithRetry(architectPrompt);

    const sources = matchedChunks.map((chunk) => ({
      docName: chunk.doc_name,
      similarity: Number((chunk.similarity * 100).toFixed(1)),
      preview:
        chunk.content.length > 160
          ? chunk.content.slice(0, 160) + "..."
          : chunk.content,
    }));

    return NextResponse.json({
      answer,
      researchNotes,
      sources,
    });
  } catch (err: unknown) {
    const message = err instanceof Error ? err.message : "Unknown error";
    return NextResponse.json({ error: message }, { status: 500 });
  }
}