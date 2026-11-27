import { GoogleGenAI } from "@google/genai";
import { createClient } from "@supabase/supabase-js";

export const ai = new GoogleGenAI({
  apiKey: process.env.GEMINI_API_KEY!,
});

export const supabase = createClient(
  process.env.NEXT_PUBLIC_SUPABASE_URL!,
  process.env.SUPABASE_SERVICE_ROLE_KEY!
);

// Text ko 768-dimension vector (numbers) mein badalne ka function
export async function getEmbedding(text: string): Promise<number[]> {
  const response = await ai.models.embedContent({
    model: "gemini-embedding-001",
    contents: text,
    config: { outputDimensionality: 768 },
  });

  if (!response.embeddings?.[0]?.values) {
    throw new Error("Embedding generate nahi ho saki.");
  }

  return response.embeddings[0].values;
}