export interface Env {
  DB: D1Database;
  TELEGRAM_BOT_TOKEN: string;
  GEMINI_API_KEYS: string; // Ganti nama secret
}

export interface UserRecord {
  user_id: number;
  language: string;
  message_count: number;
  last_message_date: string;
  current_model: string;
}

export interface ThreadRecord {
  thread_id: number;
  user_id: number;
  history: string;
}

// Struktur pesan disesuaikan dengan Gemini API
export interface MessagePart {
  text: string;
}

export interface MessageHistory {
  role: 'user' | 'model'; // Gemini menggunakan 'model' alih-alih 'assistant'
  parts: MessagePart[];
}