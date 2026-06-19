import { Env, MessageHistory } from './types';
import { getUser, incrementUserMessageCount, updateUserLanguage, getThreadHistory, saveThreadHistory, clearThreadHistory, getGroupHistory, saveGroupHistory, clearGroupHistory, SYSTEM_PROMPT_STR } from './db/index';
import { sendMessage, sendRichMessage, editRichMessage, answerCallbackQuery, answerGuestQuery } from './api/telegram';
import { fetchGemini } from './api/gemini';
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

function getMainKeyboard(lang: string): any {
  return {
    inline_keyboard: [
      [{ text: getText(lang, 'btn_limit'), callback_data: 'nav_limit' }],
      [{ text: getText(lang, 'btn_tutorial'), callback_data: 'nav_tutorial' }],
      [{ text: getText(lang, 'btn_lang'), callback_data: 'nav_lang' }],
      [{ text: getText(lang, 'btn_channel'), url: 'https://t.me/botaralabs' }]
    ]
  };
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
  const threadId = callbackQuery.message?.message_thread_id;

  if (!chatId || !messageId) {
    await answerCallbackQuery(env, callbackQuery.id);
    return;
  }

  const user = await getUser(env.DB, userId);

  if (data === 'nav_main') {
    await answerCallbackQuery(env, callbackQuery.id);
    await editRichMessage(env, chatId, messageId, getText(user.language, 'start'), getMainKeyboard(user.language), threadId);
    return;
  }

  if (data === 'nav_limit') {
    await answerCallbackQuery(env, callbackQuery.id);
    const { hours, minutes } = getResetTime();
    const remaining = Math.max(0, 20 - user.message_count);

    let limitText = getText(user.language, 'limit_info');
    limitText = limitText.replace('{count}', user.message_count.toString());
    limitText = limitText.replace('{remaining}', remaining.toString());
    limitText = limitText.replace('{hours}', hours.toString());
    limitText = limitText.replace('{minutes}', minutes.toString());

    const backKeyboard = {
      inline_keyboard: [[{ text: getText(user.language, 'btn_back'), callback_data: 'nav_main' }]]
    };
    await editRichMessage(env, chatId, messageId, limitText, backKeyboard, threadId);
    return;
  }

  if (data === 'nav_tutorial') {
    await answerCallbackQuery(env, callbackQuery.id);
    const backKeyboard = {
      inline_keyboard: [[{ text: getText(user.language, 'btn_back'), callback_data: 'nav_main' }]]
    };
    await editRichMessage(env, chatId, messageId, getText(user.language, 'tutorial_text'), backKeyboard, threadId);
    return;
  }

  if (data === 'nav_lang') {
    await answerCallbackQuery(env, callbackQuery.id);
    const langKeyboard = {
      inline_keyboard: [
        [{ text: "🇬🇧 English", callback_data: "set_lang_en" }, { text: "🇮🇩 Bahasa Indonesia", callback_data: "set_lang_id" }],
        [{ text: getText(user.language, 'btn_back'), callback_data: 'nav_main' }]
      ]
    };
    await editRichMessage(env, chatId, messageId, getText(user.language, 'lang_menu'), langKeyboard, threadId);
    return;
  }

  if (data.startsWith('set_lang_')) {
    const newLang = data.split('_')[2];
    await updateUserLanguage(env.DB, userId, newLang);
    await answerCallbackQuery(env, callbackQuery.id, getText(newLang, 'lang_changed'));
    await editRichMessage(env, chatId, messageId, getText(newLang, 'start'), getMainKeyboard(newLang), threadId);
    return;
  }

  await answerCallbackQuery(env, callbackQuery.id);
}

async function handleMessage(env: Env, message: any): Promise<void> {
  const chatId = message.chat.id;
  const userId = message.from.id;
  const rawText = message.text;
  const threadId = message.message_thread_id;

  if (!rawText) return;

  const user = await getUser(env.DB, userId);

  // PENDETEKSI PERINTAH TAHAN BANTING
  // Memisahkan kata pertama, huruf kecil semua, dan membuang @username (contoh: "/limit@bot" jadi "/limit")
  const command = rawText.trim().split(/\s+/)[0].split('@')[0].toLowerCase();

  if (command === '/start') {
    await sendMessage(env, chatId, getText(user.language, 'start'), getMainKeyboard(user.language), threadId);
    return;
  }

  if (command === '/lang') {
    const keyboard = {
      inline_keyboard: [
        [{ text: "🇬🇧 English", callback_data: "set_lang_en" }, { text: "🇮🇩 Bahasa Indonesia", callback_data: "set_lang_id" }]
      ]
    };
    await sendMessage(env, chatId, getText(user.language, 'lang_menu'), keyboard, threadId);
    return;
  }

  if (command === '/limit') {
    const { hours, minutes } = getResetTime();
    const remaining = Math.max(0, 20 - user.message_count);

    let limitText = getText(user.language, 'limit_info');
    limitText = limitText.replace('{count}', user.message_count.toString());
    limitText = limitText.replace('{remaining}', remaining.toString());
    limitText = limitText.replace('{hours}', hours.toString());
    limitText = limitText.replace('{minutes}', minutes.toString());
    
    await sendRichMessage(env, chatId, limitText, threadId);
    return;
  }

  const activeThreadId = threadId || chatId;

  if (command === '/newchat') {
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
    
    let finalUserText = rawText;
    if (message.reply_to_message && message.reply_to_message.text) {
      const repliedText = message.reply_to_message.text;
      finalUserText = `[Konteks dari pesan sebelumnya: "${repliedText}"]\n\nRespon saya: ${rawText}`;
    }

    history.push({ role: 'user', parts: [{ text: finalUserText }] });
    
    const targetModel = "gemini-3.1-flash-lite";
    const aiResponse = await fetchGemini(env, targetModel, history, SYSTEM_PROMPT_STR);
    
    history.push({ role: 'model', parts: [{ text: aiResponse }] });
    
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
  const rawText = message.text;

  if (!rawText) return;

  const user = await getUser(env.DB, userId);

  // Hapus tag bot untuk mengekstrak pesan aslinya
  const cleanText = rawText.replace(/@\w+\s*/g, '').trim();
  const command = cleanText.split(/\s+/)[0].split('@')[0].toLowerCase();

  // Handle Command di dalam Guest Mode
  if (command === '/newchat') {
    const activeThreadId = message.chat?.id || message.message_thread_id || 0;
    await clearGroupHistory(env.DB, activeThreadId);
    const replyText = user.language === 'id' ? "Riwayat obrolan Guest Mode (Grup) telah dibersihkan." : "Guest Mode (Group) history has been cleared.";
    await answerGuestQuery(env, guestQueryId, replyText);
    return;
  }

  if (command === '/limit') {
    const { hours, minutes } = getResetTime();
    const remaining = Math.max(0, 20 - user.message_count);

    let limitText = getText(user.language, 'limit_info');
    limitText = limitText.replace('{count}', user.message_count.toString());
    limitText = limitText.replace('{remaining}', remaining.toString());
    limitText = limitText.replace('{hours}', hours.toString());
    limitText = limitText.replace('{minutes}', minutes.toString());
    
    await answerGuestQuery(env, guestQueryId, limitText);
    return;
  }

  if (command === '/start' || command === '/lang') {
    const replyText = user.language === 'id' ? "Silakan ketik perintah ini di Private Chat (pesan langsung) dengan bot untuk memunculkan tombol menu." : "Please use this command in a Private Chat with the bot to access the interactive menu.";
    await answerGuestQuery(env, guestQueryId, replyText);
    return;
  }

  if (!cleanText) {
    await answerGuestQuery(env, guestQueryId, "Silakan masukkan pertanyaan setelah tag bot.");
    return;
  }

  if (user.message_count >= 20) {
    await answerGuestQuery(env, guestQueryId, getText(user.language, 'limit_reached'));
    return;
  }

  try {
    const activeThreadId = message.chat?.id || message.message_thread_id || 0;
    const history = await getGroupHistory(env.DB, activeThreadId);

    let finalUserText = cleanText;
    if (message.reply_to_message && message.reply_to_message.text) {
      const repliedText = message.reply_to_message.text;
      finalUserText = `[Konteks dari obrolan sebelumnya: "${repliedText}"]\n\nPertanyaan/Respon lanjutan: ${cleanText}`;
    }

    history.push({ role: 'user', parts: [{ text: finalUserText }] });
    
    const targetModel = "gemini-3.1-flash-lite";
    const aiResponse = await fetchGemini(env, targetModel, history, SYSTEM_PROMPT_STR);
    
    history.push({ role: 'model', parts: [{ text: aiResponse }] });
    
    await saveGroupHistory(env.DB, activeThreadId, history);
    await incrementUserMessageCount(env.DB, userId);

    await answerGuestQuery(env, guestQueryId, aiResponse);
  } catch (error: any) {
    console.error(`Guest message processing failed: ${error.message}`);
    await answerGuestQuery(env, guestQueryId, getText(user.language, 'error'));
  }
}