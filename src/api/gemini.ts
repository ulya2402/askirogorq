import { Env, MessageHistory } from '../types';

export async function fetchGemini(
  env: Env, 
  model: string, 
  history: MessageHistory[], 
  systemPromptStr: string
): Promise<string> {
  // Gemini memisahkan instruksi sistem dari riwayat chat
  const systemInstruction = {
    parts: [{ text: systemPromptStr }]
  };

  const payload = {
    system_instruction: systemInstruction,
    contents: history,
  };

  const keys = env.GEMINI_API_KEYS.split(',').map(k => k.trim());
  let lastError: Error | null = null;

  for (const key of keys) {
    try {
      // Endpoint REST resmi Gemini
      const url = `https://generativelanguage.googleapis.com/v1beta/models/${model}:generateContent?key=${key}`;
      
      const response = await fetch(url, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json'
        },
        body: JSON.stringify(payload)
      });

      const data = await response.json() as any;

      if (!response.ok) {
        console.error(`Gemini API HTTP Error: ${response.status}`, JSON.stringify(data));
        throw new Error(`API returned ${response.status}: ${data?.error?.message || 'Unknown error'}`);
      }

      if (!data.candidates || !data.candidates[0] || !data.candidates[0].content || !data.candidates[0].content.parts[0].text) {
        console.error(`Gemini Invalid Data Format:`, JSON.stringify(data));
        throw new Error("Invalid response structure from Gemini");
      }

      return data.candidates[0].content.parts[0].text;
    } catch (error: any) {
      console.error(`Failed with current key on model ${model}, rotating. Error: ${error.message}`);
      lastError = error;
    }
  }

  throw lastError || new Error("All Gemini API keys failed.");
}   