import { Env } from '../types';

export async function callTelegram(env: Env, method: string, payload: any): Promise<any> {
  const url = `https://api.telegram.org/bot${env.TELEGRAM_BOT_TOKEN}/${method}`;
  const response = await fetch(url, {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
    },
    body: JSON.stringify(payload)
  });

  const data = await response.json() as any;
  if (!data.ok) {
    console.error(`Telegram API Error (${method}): ${data.description}`);
  }
  return data;
}

export async function sendRichMessage(env: Env, chatId: number | string, markdown: string, threadId?: number): Promise<any> {
  const payload: any = {
    chat_id: chatId,
    rich_message: {
      markdown: markdown
    }
  };
  
  if (threadId) {
    payload.message_thread_id = threadId;
  }
  
  return callTelegram(env, 'sendRichMessage', payload);
}

// TRIK CERDAS: Delete & Replace (Mencegah pesan menumpuk & menghindari error 404)
export async function editRichMessage(env: Env, chatId: number | string, messageId: number, markdown: string, replyMarkup?: any, threadId?: number): Promise<any> {
  // 1. Hapus pesan yang sedang diklik (pesan lama)
  await callTelegram(env, 'deleteMessage', { chat_id: chatId, message_id: messageId });
  
  // 2. Kirim pesan Rich Text baru di tempat yang sama
  const payload: any = {
    chat_id: chatId,
    rich_message: { markdown: markdown }
  };
  
  if (replyMarkup) {
    payload.reply_markup = replyMarkup;
  }
  if (threadId) {
    payload.message_thread_id = threadId;
  }
  
  return callTelegram(env, 'sendRichMessage', payload);
}

export async function sendMessage(env: Env, chatId: number | string, text: string, replyMarkup?: any, threadId?: number): Promise<any> {
  const payload: any = {
    chat_id: chatId,
    text: text,
    parse_mode: 'HTML'
  };
  
  if (replyMarkup) {
    payload.reply_markup = replyMarkup;
  }
  if (threadId) {
    payload.message_thread_id = threadId;
  }
  
  return callTelegram(env, 'sendMessage', payload);
}

export async function answerGuestQuery(env: Env, guestQueryId: string, markdown: string): Promise<any> {
  const payload: any = {
    guest_query_id: guestQueryId,
    result: {
      type: 'article',
      id: 'guest_response_1',
      title: 'AskiRobot Response',
      input_message_content: {
        rich_message: {
          markdown: markdown
        }
      }
    }
  };
  
  return callTelegram(env, 'answerGuestQuery', payload);
}

export async function answerCallbackQuery(env: Env, callbackQueryId: string, text?: string): Promise<any> {
  const payload: any = {
    callback_query_id: callbackQueryId
  };
  
  if (text) {
    payload.text = text;
  }
  
  return callTelegram(env, 'answerCallbackQuery', payload);
}