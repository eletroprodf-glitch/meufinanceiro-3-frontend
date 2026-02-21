
import { GoogleGenAI, Type } from "@google/genai";
import { ReplicatedApp } from "../types";

const SYSTEM_INSTRUCTION = `You are a world-class senior frontend engineer and UI/UX designer.
Your task is to analyze a provided screenshot of an application and write a complete, functional React component (using TypeScript and Tailwind CSS) that replicates the design as closely as possible.

Guidelines:
1. Output a SINGLE valid .tsx file content.
2. Use Tailwind CSS for all styling.
3. Use 'lucide-react' for all icons (assume it's available).
4. Do not use external libraries other than React, Lucide, and Tailwind.
5. Create high-fidelity replicas including hover states, layout, and spacing.
6. If there are charts, use simple SVG representations or CSS bars.
7. Return a JSON object with 'code' (the React code), 'explanation' (short summary of what you built), and 'technologies' (list of UI patterns used).`;

export async function replicateAppFromImage(base64Image: string): Promise<ReplicatedApp> {
  // Always create a new instance before making an API call to ensure it uses the correct API key.
  const ai = new GoogleGenAI({ apiKey: process.env.API_KEY });
  
  try {
    const response = await ai.models.generateContent({
      model: 'gemini-3-pro-preview',
      // Correct multi-part content structure: use an object with a 'parts' array.
      contents: {
        parts: [
          { inlineData: { mimeType: 'image/png', data: base64Image.split(',')[1] } },
          { text: "Analyze this app screenshot and recreate its frontend as a React/Tailwind component. Output the result in JSON format." }
        ]
      },
      config: {
        systemInstruction: SYSTEM_INSTRUCTION,
        responseMimeType: "application/json",
        responseSchema: {
          type: Type.OBJECT,
          properties: {
            code: { type: Type.STRING, description: "The full functional React code" },
            explanation: { type: Type.STRING, description: "Brief overview of the replica" },
            technologies: { 
              type: Type.ARRAY, 
              items: { type: Type.STRING },
              description: "List of key features detected" 
            }
          },
          required: ["code", "explanation", "technologies"]
        }
      }
    });

    // Directly access the 'text' property from the response.
    const result = JSON.parse(response.text || '{}');
    return {
      code: result.code || '// Failed to generate code',
      explanation: result.explanation || 'No explanation provided.',
      technologies: result.technologies || []
    };
  } catch (error) {
    console.error("Gemini Replication Error:", error);
    throw new Error("Failed to replicate app. Please try a different image.");
  }
}
