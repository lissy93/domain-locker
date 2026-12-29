import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { sendNotification } from '~/server/utils/notifications';
import { sendWxPusherNotification } from '~/server/utils/wxpusher';

const fetchMock = vi.fn<typeof fetch>();
const ok = { code: 1000, success: true };
const accepted = { ...ok, data: [ok] };

describe('WxPusher notifications', () => {
  beforeEach(() => {
    vi.stubGlobal('fetch', fetchMock);
    vi.stubEnv('WXPUSHER_SPT', ' SPT_example ');
    vi.stubEnv('NOTIFY_WEBHOOK_BASE', '');
    vi.stubEnv('DISCORD_WEBHOOK_URL', '');
    vi.stubEnv('APPRISE_API_URL', '');
  });

  afterEach(() => {
    fetchMock.mockReset();
    vi.unstubAllGlobals();
    vi.unstubAllEnvs();
    vi.restoreAllMocks();
  });

  it.each([undefined, '  ', 'wrong-token', 'SPT_', 'SPT_one,SPT_two'])(
    'skips missing or invalid settings (%s)',
    async (value) => {
      vi.stubEnv('WXPUSHER_SPT', value);
      expect(await sendWxPusherNotification()).toBe(false);
      expect(fetchMock).not.toHaveBeenCalled();
    },
  );

  it.each([
    ['expiry_domain', 'domain expiry reminder.'],
    ['expiry_ssl', 'certificate expiry reminder.'],
    ['dns_txt_added', 'DNS records changed.'],
    ['ssl_issuer', 'certificate changed.'],
    ['whois_name', 'WHOIS information changed.'],
    ['ip_ipv4', 'IP address changed.'],
    ['registrar', 'registrar changed.'],
    ['private.example', 'check your notifications for a domain update.'],
  ])(
    'sends a fixed summary for %s without the domain or values',
    async (event, summary) => {
      fetchMock.mockResolvedValueOnce(Response.json(accepted));
      const sent = await sendNotification('private records', 'private.example', [event]);
      expect(sent).toBe(true);
      expect(fetchMock).toHaveBeenCalledTimes(1);
      const [endpoint, init] = fetchMock.mock.calls[0];
      expect(endpoint).toBe('https://wxpusher.zjiecode.com/api/send/message/simple-push');
      expect(init).toMatchObject({
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        redirect: 'error',
        signal: expect.any(AbortSignal),
      });
      expect(JSON.parse(String(init?.body))).toEqual({
        spt: 'SPT_example',
        contentType: 1,
        content: `Domain Locker: ${summary}`,
      });
    },
  );

  it('accepts successful status codes without optional flags', async () => {
    fetchMock.mockResolvedValueOnce(
      Response.json({ code: 1000, data: [{ code: 1000 }] }),
    );
    expect(await sendWxPusherNotification()).toBe(true);
  });

  it.each([
    { code: 1001, data: [ok] },
    { ...accepted, success: false },
    { ...ok, data: [{ code: 1002 }] },
    { ...ok, data: [{ ...ok, success: false }] },
    { ...ok, data: [null] },
    { ...ok, data: [] },
    { ...ok, data: [ok, ok] },
    { ...ok, data: ok },
    { code: 1000 },
    null,
  ])('rejects unconfirmed acceptance (%j)', async (body) => {
    fetchMock.mockResolvedValueOnce(Response.json(body));
    expect(await sendWxPusherNotification()).toBe(false);
    expect(fetchMock).toHaveBeenCalledTimes(1);
  });

  it('handles transport and parsing failures without logging sensitive details', async () => {
    const log = vi.spyOn(console, 'error').mockImplementation(() => {});
    fetchMock
      .mockResolvedValueOnce(new Response('private', { status: 503 }))
      .mockResolvedValueOnce(new Response('private'))
      .mockRejectedValueOnce(new Error('private SPT_example'));
    for (let i = 0; i < 3; i++) expect(await sendWxPusherNotification()).toBe(false);
    expect(fetchMock).toHaveBeenCalledTimes(3);
    expect(JSON.stringify(log.mock.calls)).not.toMatch(/private|SPT_example/);
  });

  it('keeps the existing channel and payload when WxPusher is disabled', async () => {
    vi.stubEnv('WXPUSHER_SPT', undefined);
    vi.stubEnv('DISCORD_WEBHOOK_URL', 'https://discord.example/hook');
    fetchMock.mockResolvedValueOnce(new Response(null, { status: 204 }));

    expect(await sendNotification('details', 'alert')).toBe(true);
    expect(fetchMock).toHaveBeenCalledTimes(1);
    const [url, init] = fetchMock.mock.calls[0];
    expect(url).toBe('https://discord.example/hook');
    expect(JSON.parse(String(init?.body))).toEqual({ content: '**alert**\ndetails' });
  });

  it('still reports success when only Discord succeeds', async () => {
    vi.stubEnv('DISCORD_WEBHOOK_URL', 'https://discord.example/hook');
    fetchMock.mockImplementation(async (url) =>
      url === 'https://discord.example/hook'
        ? new Response(null, { status: 204 })
        : Response.json({ code: 1001 }),
    );
    expect(await sendNotification('dummy')).toBe(true);
    expect(fetchMock).toHaveBeenCalledTimes(2);
  });
});
