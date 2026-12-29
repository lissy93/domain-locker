import { sendAppriseNotification } from './apprise';
import { sendDiscordNotification } from './discord';
import { sendWebhookNotification } from './webhook';
import { sendWxPusherNotification } from './wxpusher';

/** Send to every configured channel, true when at least one accepted the message */
export async function sendNotification(
  message: string,
  title = 'Domain Locker',
  tags?: string[],
): Promise<boolean> {
  const sent = await Promise.all([
    sendWebhookNotification(message, title, tags),
    sendDiscordNotification(message, title),
    sendAppriseNotification(message, title),
    sendWxPusherNotification(tags?.[0]),
  ]);
  return sent.some(Boolean);
}
