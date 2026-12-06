import Logger, { errorMessage } from './logger';

const log = new Logger('discord');

const TIMEOUT_MS = 30_000;

/** Send a message to the configured Discord webhook */
export async function sendDiscordNotification(
  message: string,
  title = 'Domain Locker',
): Promise<boolean> {
  const url = process.env['DISCORD_WEBHOOK_URL']?.trim();
  if (!url) {
    log.info('Discord notification skipped (missing config)');
    return false;
  }

  try {
    const res = await fetch(url, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ content: `**${title}**\n${message}` }),
      signal: AbortSignal.timeout(TIMEOUT_MS),
    });
    if (!res.ok) {
      throw new Error(`Failed with status ${res.status}`);
    }
    log.info(`Discord sent: ${title} - ${message}`);
    return true;
  } catch (err) {
    log.error(`Discord failed: ${errorMessage(err)}`);
    return false;
  }
}
