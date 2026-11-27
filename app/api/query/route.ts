import { NextResponse } from "next/server";
import { ai, getEmbedding, supabase } from "@/lib/clients";

export const maxDuration = 60;

interface MatchedChunk {
  id: number;
  doc_name: string;
  content: string;
  similarity: number;
}

// 503 error aane par khud retry aur fallback karne wala helper function
async function generateWithRetry(prompt: string, retries = 3): Promise<string> {
  const models = ["gemini-3.8-flash", "gemini-3.8-flash-lite", "gemini-3.8-pro"];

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
        const isOverloaded = msg.includes("503") || msg.includes("UNAVAILABLE");
        const isNotFound = msg.includes("404") || msg.includes("NOT_FOUND");

        if (isNotFound) break; // Agle model par shift ho jao

        if (isOverloaded && attempt < retries) {
          await new Promise((r) => setTimeout(r, attempt * 2000));
          continue;
        }
        if (model === models[models.length - 1] && attempt === retries) {
          throw err;
        }
      }
    }
  }
  throw new Error("Tamam models is waqt busy hain. Thori der baad try karein.");
}

export async function POST(req: Request) {
  try {
    const { question } = await req.json();

    if (!question || typeof question !== "string") {
      return NextResponse.json(
        { error: "Sawal (question) likhna zaroori hai." },
        { status: 400 }
      );
    }

    // 1. Sawal ko vector (embedding) mein badalna
    const queryEmbedding = await getEmbedding(question);

    // 2. Supabase pgvector se milte-julte chunks dhoondna
    const { data: chunks, error } = await supabase.rpc("match_document_chunks", {
      query_embedding: queryEmbedding,
      match_threshold: 0.3,
      match_count: 5,
    });

    if (error) {
      console.error("Supabase search error:", error);
      return NextResponse.json({ error: error.message }, { status: 500 });
    }

    const matchedChunks = (chunks || []) as MatchedChunk[];

    if (matchedChunks.length === 0) {
      return NextResponse.json({
        answer:
          "Mujhe aapke uploaded documents mein is sawal se related koi maloomat nahi mili. Pehle koi relevant document upload karein.",
        researchNotes: "No matching document chunks found in vector database.",
        sources: [],
      });
    }

    const contextText = matchedChunks
      .map(
        (c, i) =>
          `[Source ${i + 1}: ${c.doc_name} | Match: ${(c.similarity * 100).toFixed(1)}%]\n${c.content}`
      )
      .join("\n\n---\n\n");

    // 3. AGENT 1: Research Agent
    const researchNotes = await generateWithRetry(`You are a meticulous Technical Research Agent.
Analyze the retrieved document excerpts below and extract ONLY the verified technical facts, definitions, and details relevant to the user's question.
Always tag each extracted point with its [Source X: doc_name]. Do not invent anything outside the provided text.

User Question: ${question}

Retrieved Excerpts:
${contextText}`);

    // 4. AGENT 2: Architect Agent
    const answer = await generateWithRetry(`You are a Senior Software Architect.
Using ONLY the verified findings from the Research Agent below, write a clear, well-structured, and actionable answer to the user's question.
- Use bullet points or code blocks where helpful.
- Include exact inline citations like [Source 1: doc_name].
- If the research findings don't fully answer part of the question, state that clearly.

User Question: ${question}

Research Agent Findings:
${researchNotes}`);

    return NextResponse.json({
      answer,
      researchNotes,
      sources: matchedChunks.map((c) => ({
        docName: c.doc_name,
        similarity: Number((c.similarity * 100).toFixed(1)),
        preview: c.content.slice(0, 180) + "...",
      })),
    });
  } catch (err: unknown) {
    const message = err instanceof Error ? err.message : "Unknown error";
    return NextResponse.json({ error: message }, { status: 500 });
  }
}