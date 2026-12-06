import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { sendDiscordNotification } from '~/server/utils/discord';
import { sendWebhookNotification } from '~/server/utils/webhook';
import { notify } from '~/server/jobs/notify';

vi.mock('~/server/db/repos', () => ({
  repos: () => ({
    notifications: {
      preferencesFor: async () => [{ is_enabled: true, notification_type: 'expiry' }],
      add: async () => undefined,
      channels: async () => ({ email: { enabled: true, address: 'owner@example.com' } }),
    },
  }),
}));

/**
 * A channel that accepts the connection and never answers would otherwise hold
 * the job open forever, and `Promise.all` in the sender holds every other channel with it.
 */
describe('outgoing notifications give up on a silent endpoint', () => {
  const originalEnv = { ...process.env };
  const fetchMock = vi.fn();

  beforeEach(() => {
    fetchMock.mockReset();
    fetchMock.mockResolvedValue(new Response('ok', { status: 200 }));
    vi.stubGlobal('fetch', fetchMock);
  });

  afterEach(() => {
    process.env = { ...originalEnv };
    vi.unstubAllGlobals();
  });

  function signalOfOnlyCall(): AbortSignal | undefined {
    expect(fetchMock).toHaveBeenCalledTimes(1);
    return fetchMock.mock.calls[0][1]?.signal;
  }

  it('times out the Discord webhook request', async () => {
    process.env['DISCORD_WEBHOOK_URL'] = 'https://discord.example/api/webhooks/1/token';
    await sendDiscordNotification('hello');
    const signal = signalOfOnlyCall();
    expect(signal).toBeInstanceOf(AbortSignal);
    expect(signal?.aborted).toBe(false);
  });

  it('times out the ntfy-style webhook request', async () => {
    process.env['NOTIFY_WEBHOOK_BASE'] = 'https://ntfy.example';
    process.env['NOTIFY_WEBHOOK_TOPIC'] = 'domains';
    await sendWebhookNotification('hello', 'title');
    const signal = signalOfOnlyCall();
    expect(signal).toBeInstanceOf(AbortSignal);
    expect(signal?.aborted).toBe(false);
  });

  it('times out the email provider request', async () => {
    process.env['RESEND_KEY'] = 're_test';
    process.env['NOTIFY_EMAIL_SENDER'] = 'locker@example.com';
    await notify({
      domainId: '1',
      domainName: 'example.com',
      changeType: 'expiry_domain',
      message: 'expires soon',
    });
    const signal = signalOfOnlyCall();
    expect(signal).toBeInstanceOf(AbortSignal);
    expect(signal?.aborted).toBe(false);
  });
});
