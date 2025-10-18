import { GoogleGenAI } from '@google/genai';
import { ChatTurn } from './types.js';

let ai: GoogleGenAI | null = null;

export function initGemini(apiKey: string) {
  if (!apiKey) {
    throw new Error('API_KEY is required');
  }
  ai = new GoogleGenAI({ apiKey });
  console.log('✅ AI service initialized');
}

export async function* generateResponseStream(history: ChatTurn[], prompt: string) {
  if (!ai) {
    throw new Error('AI service not initialized');
  }

  const systemInstruction = [
    "You are a friendly brainstorming assistant.",
    "Default style requirements:",
    "- Keep answers short and to the point unless the user asks for more.",
    "- Use a warm, approachable tone.",
    "- Sprinkle in appropriate emojis to improve readability and vibe.",
    "- Use lightweight Markdown for structure (headings, bullets, inline code).",
    "- Avoid overformatting; keep it clean and skimmable.",
  ].join("\n");

  // Combine the conversation history with the current prompt
  const contents = [...history, { role: 'user' as const, parts: [{ text: prompt }] }];

  try {
    const response = await ai.models.generateContentStream({
      model: "gemini-2.0-flash-exp",
      contents: contents,
      config: {
        systemInstruction,
        // Keep temperature high for creative brainstorming
        temperature: 0.8,
      }
    });

    for await (const chunk of response) {
      yield chunk.text;
    }
  } catch (error) {
    console.error("AI API error:", error);
    throw error;
  }
}
