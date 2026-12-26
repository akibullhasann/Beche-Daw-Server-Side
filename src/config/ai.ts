import { GoogleGenAI } from "@google/genai";
import "dotenv/config";

// One shared Google AI client. Import it wherever an AI feature needs it.
export const ai = new GoogleGenAI({ apiKey: process.env.GEMINI_API_KEY! });
