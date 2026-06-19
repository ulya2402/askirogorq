export interface Env {
  DB: D1Database;
  TELEGRAM_BOT_TOKEN: string;
  GROQ_API_KEYS: string;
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

export interface MessageHistory {
  role: 'user' | 'assistant' | 'system';
  content: string;
}