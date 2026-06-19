import { Env } from './types';
import { handleUpdate } from './handlers';

export default {
  async fetch(request: Request, env: Env, ctx: ExecutionContext): Promise<Response> {
    const url = new URL(request.url);

    if (request.method === 'POST' && url.pathname === '/webhook') {
      try {
        const update = await request.json();
        ctx.waitUntil(handleUpdate(env, update));
        return new Response('OK', { status: 200 });
      } catch (error: any) {
        console.error(`Webhook payload parsing failed: ${error.message}`);
        return new Response('Bad Request', { status: 400 });
      }
    }

    if (request.method === 'GET' && url.pathname === '/setup') {
      const webhookUrl = `${url.origin}/webhook`;
      const tgUrl = `https://api.telegram.org/bot${env.TELEGRAM_BOT_TOKEN}/setWebhook?url=${webhookUrl}&allowed_updates=["message","callback_query","guest_message","inline_query"]`;
      
      try {
        const response = await fetch(tgUrl);
        const result = await response.json();
        return new Response(JSON.stringify(result), {
          headers: { 'Content-Type': 'application/json' },
          status: 200
        });
      } catch (error: any) {
        console.error(`Webhook setup failed: ${error.message}`);
        return new Response('Setup failed', { status: 500 });
      }
    }

    return new Response('AskiRobot Worker is running.', { status: 200 });
  }
};