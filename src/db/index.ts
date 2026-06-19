import { Env, UserRecord, ThreadRecord, MessageHistory } from '../types';

export const SYSTEM_PROMPT_STR = "You are AskiRobot. Keep answers highly concise, to-the-point, and max 150 words. Adapt your formatting based on the prompt: use casual plain text for normal conversation, but automatically apply Telegram Rich Markdown (like # Headings, **bold**, > blockquotes, or tables) ONLY if the user's query requires structured data, lists, or deep explanations. CRITICAL MATH RULE: NEVER use plain text or standard LaTeX brackets for math. Always enclose inline math in single dollar signs (e.g., $E=mc^2$) and block equations in double dollar signs (e.g., $$x^2+y^2$$).";

export async function getUser(db: D1Database, userId: number): Promise<UserRecord> {
  let user = await db.prepare("SELECT * FROM users WHERE user_id = ?").bind(userId).first<UserRecord>();
  const todayUTC = new Date().toISOString().split('T')[0];

  if (!user) {
    await db.prepare(
      "INSERT INTO users (user_id, language, message_count, last_message_date, current_model) VALUES (?, 'en', 0, ?, 'gemini-3.1-flash-lite')"
    ).bind(userId, todayUTC).run();
    user = { user_id: userId, language: 'en', message_count: 0, last_message_date: todayUTC, current_model: 'gemini-3.1-flash-lite' };
  } else if (user.last_message_date !== todayUTC) {
    await db.prepare(
      "UPDATE users SET message_count = 0, last_message_date = ? WHERE user_id = ?"
    ).bind(todayUTC, userId).run();
    user.message_count = 0;
    user.last_message_date = todayUTC;
  }

  return user;
}

export async function incrementUserMessageCount(db: D1Database, userId: number): Promise<void> {
  await db.prepare("UPDATE users SET message_count = message_count + 1 WHERE user_id = ?").bind(userId).run();
}

export async function updateUserLanguage(db: D1Database, userId: number, lang: string): Promise<void> {
  await db.prepare("UPDATE users SET language = ? WHERE user_id = ?").bind(lang, userId).run();
}

// KHUSUS PRIVATE CHAT & TOPIC (Memory Pribadi)
export async function getThreadHistory(db: D1Database, userId: number, threadId: number): Promise<MessageHistory[]> {
  const thread = await db.prepare("SELECT * FROM threads WHERE user_id = ? AND thread_id = ?").bind(userId, threadId).first<ThreadRecord>();
  if (!thread) return [];
  try { return JSON.parse(thread.history); } catch (e) { return []; }
}

export async function saveThreadHistory(db: D1Database, userId: number, threadId: number, history: MessageHistory[]): Promise<void> {
  const historyJson = JSON.stringify(history.slice(-10));
  await db.prepare(`INSERT INTO threads (thread_id, user_id, history) VALUES (?, ?, ?) ON CONFLICT(thread_id, user_id) DO UPDATE SET history = excluded.history`).bind(threadId, userId, historyJson).run();
}

export async function clearThreadHistory(db: D1Database, userId: number, threadId: number): Promise<void> {
  await db.prepare("DELETE FROM threads WHERE user_id = ? AND thread_id = ?").bind(userId, threadId).run();
}

// KHUSUS GUEST MODE (Memory Grup Bersama - Menggunakan user_id 0 sebagai wadah komunal)
export async function getGroupHistory(db: D1Database, threadId: number): Promise<MessageHistory[]> {
  const thread = await db.prepare("SELECT * FROM threads WHERE user_id = 0 AND thread_id = ?").bind(threadId).first<ThreadRecord>();
  if (!thread) return [];
  try { return JSON.parse(thread.history); } catch (e) { return []; }
}

export async function saveGroupHistory(db: D1Database, threadId: number, history: MessageHistory[]): Promise<void> {
  const historyJson = JSON.stringify(history.slice(-10));
  await db.prepare(`INSERT INTO threads (thread_id, user_id, history) VALUES (?, 0, ?) ON CONFLICT(thread_id, user_id) DO UPDATE SET history = excluded.history`).bind(threadId, historyJson).run();
}

export async function clearGroupHistory(db: D1Database, threadId: number): Promise<void> {
  await db.prepare("DELETE FROM threads WHERE user_id = 0 AND thread_id = ?").bind(threadId).run();
}