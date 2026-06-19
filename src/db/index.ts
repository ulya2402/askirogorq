import { Env, UserRecord, ThreadRecord, MessageHistory } from '../types';

export const SYSTEM_PROMPT: MessageHistory = {
  role: 'system',
  content: "You are AskiRobot. Keep answers highly concise, to-the-point, and max 150 words. You MUST use Telegram Rich Markdown to structure your output beautifully (use # Headings, **bold**, > blockquotes, and tables). CRITICAL MATH RULE: You must NEVER use plain text or standard LaTeX brackets for math. Always enclose inline math/formulas in single dollar signs (e.g., $E=mc^2$) and display/block equations in double dollar signs (e.g., $$x^2+y^2$$)."
};

export async function getUser(db: D1Database, userId: number): Promise<UserRecord> {
  let user = await db.prepare("SELECT * FROM users WHERE user_id = ?").bind(userId).first<UserRecord>();
  const todayUTC = new Date().toISOString().split('T')[0];

  if (!user) {
    await db.prepare(
      "INSERT INTO users (user_id, language, message_count, last_message_date, current_model) VALUES (?, 'en', 0, ?, 'groq/compound')"
    ).bind(userId, todayUTC).run();
    user = { user_id: userId, language: 'en', message_count: 0, last_message_date: todayUTC, current_model: 'groq/compound' };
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

export async function getThreadHistory(db: D1Database, userId: number, threadId: number): Promise<MessageHistory[]> {
  const thread = await db.prepare("SELECT * FROM threads WHERE user_id = ? AND thread_id = ?").bind(userId, threadId).first<ThreadRecord>();
  if (!thread) {
    return [SYSTEM_PROMPT];
  }
  try {
    const history: MessageHistory[] = JSON.parse(thread.history);
    return [SYSTEM_PROMPT, ...history];
  } catch (e) {
    console.error("Failed to parse history JSON");
    return [SYSTEM_PROMPT];
  }
}

export async function saveThreadHistory(db: D1Database, userId: number, threadId: number, history: MessageHistory[]): Promise<void> {
  const historyLimit = history.filter(h => h.role !== 'system').slice(-5);
  const historyJson = JSON.stringify(historyLimit);
  
  await db.prepare(
    `INSERT INTO threads (thread_id, user_id, history) VALUES (?, ?, ?) ON CONFLICT(thread_id, user_id) DO UPDATE SET history = excluded.history`
  ).bind(threadId, userId, historyJson).run();
}

export async function clearThreadHistory(db: D1Database, userId: number, threadId: number): Promise<void> {
  await db.prepare("DELETE FROM threads WHERE user_id = ? AND thread_id = ?").bind(userId, threadId).run();
}