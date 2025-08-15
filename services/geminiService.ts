import { GoogleGenAI } from "@google/genai";
import { type ChatTurn } from "../types";

let ai: GoogleGenAI | null = null;

const getAI = (): GoogleGenAI => {
    if (!ai) {
        if (!process.env.API_KEY) {
            throw new Error("API_KEY is not set in environment variables.");
        }
        ai = new GoogleGenAI({ apiKey: process.env.API_KEY });
    }
    return ai;
};

export async function* generateResponseStream(history: ChatTurn[], prompt: string) {
    const aiInstance = getAI();
    
    const systemInstruction = "You are a brainstorming assistant.";

    // Combine the conversation history with the current prompt.
    const contents = [...history, { role: 'user' as const, parts: [{ text: prompt }] }];

    try {
        const response = await aiInstance.models.generateContentStream({
            model: "gemini-2.5-flash",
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
        console.error("Gemini API error:", error);
        yield "Error: Could not get a response from the AI. Check the console for details.";
    }
}