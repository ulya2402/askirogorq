import { Env, MessageHistory } from './types';
import { getUser, incrementUserMessageCount, updateUserLanguage, getThreadHistory, saveThreadHistory, clearThreadHistory } from './db/index';
import { sendMessage, sendRichMessage, answerCallbackQuery, answerGuestQuery } from './api/telegram';
import { fetchGroq } from './api/groq';
import en from './locales/en.json';
import id from './locales/id.json';

const locales: Record<string, any> = { en, id };

function getText(lang: string, key: string): string {
  return locales[lang]?.[key] || locales['en'][key];
}

function getResetTime(): { hours: number, minutes: number } {
  const now = new Date();
  const tomorrow = new Date(now);
  tomorrow.setUTCHours(24, 0, 0, 0);
  const diffMs = tomorrow.getTime() - now.getTime();
  const hours = Math.floor(diffMs / (1000 * 60 * 60));
  const minutes = Math.floor((diffMs % (1000 * 60 * 60)) / (1000 * 60));
  return { hours, minutes };
}

export async function handleUpdate(env: Env, update: any): Promise<void> {
  try {
    if (update.callback_query) {
      await handleCallbackQuery(env, update.callback_query);
      return;
    }

    if (update.guest_message) {
      await handleGuestMessage(env, update.guest_message, update.guest_message.guest_query_id);
      return;
    }

    if (update.message) {
      await handleMessage(env, update.message);
      return;
    }
  } catch (error: any) {
    console.error(`Update handling failed: ${error.message}`);
  }
}

async function handleCallbackQuery(env: Env, callbackQuery: any): Promise<void> {
  const data = callbackQuery.data;
  const userId = callbackQuery.from.id;
  const chatId = callbackQuery.message?.chat?.id;
  const messageId = callbackQuery.message?.message_id;

  if (data.startsWith('lang_')) {
    const newLang = data.split('_')[1];
    await updateUserLanguage(env.DB, userId, newLang);
    await answerCallbackQuery(env, callbackQuery.id, getText(newLang, 'lang_changed'));
    if (chatId && messageId) {
      await sendMessage(env, chatId, getText(newLang, 'lang_changed'));
    }
    return;
  }

  await answerCallbackQuery(env, callbackQuery.id);
}

async function handleMessage(env: Env, message: any): Promise<void> {
  const chatId = message.chat.id;
  const userId = message.from.id;
  const text = message.text;
  const threadId = message.message_thread_id;

  if (!text) return;

  const user = await getUser(env.DB, userId);

  if (text === '/start') {
    await sendMessage(env, chatId, getText(user.language, 'start'), undefined, threadId);
    return;
  }

  if (text === '/lang') {
    const keyboard = [
      [{ text: "English", callback_data: "lang_en" }, { text: "Bahasa Indonesia", callback_data: "lang_id" }]
    ];
    await sendMessage(env, chatId, getText(user.language, 'lang_menu'), { inline_keyboard: keyboard }, threadId);
    return;
  }

  if (text === '/limit') {
    const { hours, minutes } = getResetTime();
    let limitText = getText(user.language, 'limit_info');
    limitText = limitText.replace('{count}', user.message_count.toString());
    limitText = limitText.replace('{hours}', hours.toString());
    limitText = limitText.replace('{minutes}', minutes.toString());
    
    await sendRichMessage(env, chatId, limitText, threadId);
    return;
  }

  const activeThreadId = threadId || chatId;

  if (text === '/newchat') {
    await clearThreadHistory(env.DB, userId, activeThreadId);
    const replyText = user.language === 'id' ? "Riwayat obrolan untuk topik ini telah dibersihkan. Mari mulai topik baru!" : "Chat history for this topic has been cleared. Let's start a new topic!";
    await sendMessage(env, chatId, replyText, undefined, threadId);
    return;
  }

  if (user.message_count >= 20) {
    await sendMessage(env, chatId, getText(user.language, 'limit_reached'), undefined, threadId);
    return;
  }

  try {
    const history = await getThreadHistory(env.DB, userId, activeThreadId);
    
    history.push({ role: 'user', content: text });
    
    const targetModel = "groq/compound";
    const aiResponse = await fetchGroq(env, targetModel, history);
    
    history.push({ role: 'assistant', content: aiResponse });
    await saveThreadHistory(env.DB, userId, activeThreadId, history);
    await incrementUserMessageCount(env.DB, userId);

    await sendRichMessage(env, chatId, aiResponse, threadId);
  } catch (error: any) {
    console.error(`Message processing failed: ${error.message}`);
    await sendMessage(env, chatId, getText(user.language, 'error'), undefined, threadId);
  }
}

async function handleGuestMessage(env: Env, message: any, guestQueryId: string): Promise<void> {
  const userId = message.from.id;
  const text = message.text;

  if (!text) return;

  const user = await getUser(env.DB, userId);

  if (user.message_count >= 20) {
    await answerGuestQuery(env, guestQueryId, getText(user.language, 'limit_reached'));
    return;
  }

  try {
    const activeThreadId = 0;
    const history = await getThreadHistory(env.DB, userId, activeThreadId);
    
    if (text === '/newchat') {
      await clearThreadHistory(env.DB, userId, activeThreadId);
      const replyText = user.language === 'id' ? "Riwayat obrolan Guest Mode dibersihkan." : "Guest Mode history cleared.";
      await answerGuestQuery(env, guestQueryId, replyText);
      return;
    }

    history.push({ role: 'user', content: text });
    
    const targetModel = "groq/compound";
    const aiResponse = await fetchGroq(env, targetModel, history);
    
    history.push({ role: 'assistant', content: aiResponse });
    await saveThreadHistory(env.DB, userId, activeThreadId, history);
    await incrementUserMessageCount(env.DB, userId);

    await answerGuestQuery(env, guestQueryId, aiResponse);
  } catch (error: any) {
    console.error(`Guest message processing failed: ${error.message}`);
    await answerGuestQuery(env, guestQueryId, getText(user.language, 'error'));
  }
}