import Logger from './logger';

const log = new Logger('wxpusher');

// The job's title and body can contain domain names, DNS records and WHOIS data.
function summary(event?: string): string {
  if (event === 'expiry_domain') return 'Domain Locker: domain expiry reminder.';
  if (event === 'expiry_ssl') return 'Domain Locker: certificate expiry reminder.';
  if (event?.startsWith('dns_')) return 'Domain Locker: DNS records changed.';
  if (event?.startsWith('ssl_')) return 'Domain Locker: certificate changed.';
  if (event?.startsWith('whois_')) return 'Domain Locker: WHOIS information changed.';
  if (event?.startsWith('ip_')) return 'Domain Locker: IP address changed.';
  if (event === 'registrar') return 'Domain Locker: registrar changed.';
  return 'Domain Locker: check your notifications for a domain update.';
}

function accepted(result: unknown): boolean {
  return (
    typeof result === 'object' &&
    result !== null &&
    'code' in result &&
    result.code === 1000 &&
    (!('success' in result) || result.success === true)
  );
}

/** Send a category-only alert to one personal WxPusher recipient. */
export async function sendWxPusherNotification(event?: string): Promise<boolean> {
  const spt = process.env['WXPUSHER_SPT']?.trim();
  if (!spt) return false;
  if (!/^SPT_[A-Za-z0-9_-]+$/.test(spt)) {
    log.error('Invalid WXPUSHER_SPT format');
    return false;
  }

  try {
    const response = await fetch(
      'https://wxpusher.zjiecode.com/api/send/message/simple-push',
      {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ spt, contentType: 1, content: summary(event) }),
        redirect: 'error',
        signal: AbortSignal.timeout(10_000),
      },
    );
    if (response.status !== 200) {
      log.error(`WxPusher returned HTTP ${response.status}`);
      return false;
    }

    // Simple Push can accept the request while rejecting its only recipient.
    const result = await response.json();
    const recipients = result?.data;
    if (
      !accepted(result) ||
      !Array.isArray(recipients) ||
      recipients.length !== 1 ||
      !accepted(recipients[0])
    ) {
      log.error('WxPusher did not confirm acceptance for the recipient');
      return false;
    }
    log.info('WxPusher accepted the notification');
    return true;
  } catch {
    log.error('WxPusher request failed or returned an invalid response');
    return false;
  }
}
