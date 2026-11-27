import { NextResponse } from "next/server";
import { supabase } from "@/lib/clients";

// Tamam uploaded documents ki list lana
export async function GET() {
  try {
    const { data, error } = await supabase
      .from("document_chunks")
      .select("doc_name");

    if (error) {
      return NextResponse.json({ error: error.message }, { status: 500 });
    }

    // Har document ke chunks count karna
    const counts: Record<string, number> = {};
    for (const row of data || []) {
      counts[row.doc_name] = (counts[row.doc_name] || 0) + 1;
    }

    const documents = Object.entries(counts).map(([docName, chunks]) => ({
      docName,
      chunks,
    }));

    return NextResponse.json({ documents });
  } catch (err: unknown) {
    const message = err instanceof Error ? err.message : "Unknown error";
    return NextResponse.json({ error: message }, { status: 500 });
  }
}

// Kisi specific document ko delete karna
export async function DELETE(req: Request) {
  try {
    const { docName } = await req.json();

    if (!docName) {
      return NextResponse.json(
        { error: "docName zaroori hai." },
        { status: 400 }
      );
    }

    const { error } = await supabase
      .from("document_chunks")
      .delete()
      .eq("doc_name", docName);

    if (error) {
      return NextResponse.json({ error: error.message }, { status: 500 });
    }

    return NextResponse.json({ success: true });
  } catch (err: unknown) {
    const message = err instanceof Error ? err.message : "Unknown error";
    return NextResponse.json({ error: message }, { status: 500 });
  }
}