import { NextResponse } from "next/server";
import { getEmbedding, supabase } from "@/lib/clients";

// Bare text ko chote chunks (tukron) mein torne ka function
function chunkText(text: string, chunkSize = 800, overlap = 100): string[] {
  const chunks: string[] = [];
  let start = 0;
  const cleaned = text.replace(/\s+/g, " ").trim();

  while (start < cleaned.length) {
    const end = start + chunkSize;
    chunks.push(cleaned.slice(start, end));
    start += chunkSize - overlap;
  }
  return chunks;
}

export async function POST(req: Request) {
  try {
    const { docName, content } = await req.json();

    if (!docName || !content) {
      return NextResponse.json(
        { error: "Document name aur content dono zaroori hain." },
        { status: 400 }
      );
    }

    // Agar same naam ka doc pehle se maujood hai toh purane chunks delete kar dein
    await supabase.from("document_chunks").delete().eq("doc_name", docName.trim());

    const chunks = chunkText(content);

    for (const chunk of chunks) {
      const embedding = await getEmbedding(chunk);

      const { error } = await supabase.from("document_chunks").insert({
        doc_name: docName.trim(),
        content: chunk,
        embedding,
      });

      if (error) {
        console.error("Supabase insert error:", error);
        return NextResponse.json({ error: error.message }, { status: 500 });
      }
    }

    return NextResponse.json({
      success: true,
      message: `"${docName}" successfully save ho gaya (${chunks.length} chunks).`,
      chunksCount: chunks.length,
    });
  } catch (err: unknown) {
    const message = err instanceof Error ? err.message : "Unknown error";
    return NextResponse.json({ error: message }, { status: 500 });
  }
}