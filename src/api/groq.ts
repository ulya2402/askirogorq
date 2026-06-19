import { Env, MessageHistory } from '../types';

export async function fetchGroq(env: Env, model: string, messages: MessageHistory[]): Promise<string> {
  const keys = env.GROQ_API_KEYS.split(',').map(k => k.trim());
  let lastError: Error | null = null;

  for (const key of keys) {
    try {
      const response = await fetch('https://api.groq.com/openai/v1/chat/completions', {
        method: 'POST',
        headers: {
          'Authorization': `Bearer ${key}`,
          'Content-Type': 'application/json'
        },
        body: JSON.stringify({
          model: model,
          messages: messages
        })
      });

      const data = await response.json() as any;

      if (!response.ok) {
        console.error(`Groq API HTTP Error: ${response.status}`, JSON.stringify(data));
        throw new Error(`API returned ${response.status}: ${data?.error?.message || 'Unknown error'}`);
      }

      if (!data.choices || !data.choices[0] || !data.choices[0].message) {
        console.error(`Groq Invalid Data Format:`, JSON.stringify(data));
        throw new Error("Invalid response structure from Groq");
      }

      return data.choices[0].message.content;
    } catch (error: any) {
      console.error(`Failed with current key on model ${model}, rotating. Error: ${error.message}`);
      lastError = error;
    }
  }

  throw lastError || new Error("All Groq API keys failed.");
}