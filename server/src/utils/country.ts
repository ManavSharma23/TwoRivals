import { PlayerCountry } from '@tworivals/shared';

export const BOT_COUNTRY: PlayerCountry = {
  countryCode: 'AI',
  countryName: 'Atlas AI',
  countryFlag: '🤖',
};

const GLOBAL_COUNTRY: PlayerCountry = {
  countryCode: 'GL',
  countryName: 'Global',
  countryFlag: '🌍',
};

const MAX_CACHE_ENTRIES = 2000;
const ipCountryCache = new Map<string, PlayerCountry>();

const regionNames =
  typeof Intl !== 'undefined' && typeof Intl.DisplayNames === 'function'
    ? new Intl.DisplayNames(['en'], { type: 'region' })
    : null;

const TIMEZONE_TO_ISO: Record<string, string> = {
  'Asia/Kolkata': 'IN',
  'Asia/Calcutta': 'IN',
  'America/New_York': 'US',
  'America/Detroit': 'US',
  'America/Chicago': 'US',
  'America/Denver': 'US',
  'America/Phoenix': 'US',
  'America/Los_Angeles': 'US',
  'America/Anchorage': 'US',
  'Pacific/Honolulu': 'US',
  'America/Toronto': 'CA',
  'America/Vancouver': 'CA',
  'America/Montreal': 'CA',
  'America/Edmonton': 'CA',
  'America/Mexico_City': 'MX',
  'America/Sao_Paulo': 'BR',
  'America/Buenos_Aires': 'AR',
  'America/Argentina/Buenos_Aires': 'AR',
  'America/Bogota': 'CO',
  'America/Lima': 'PE',
  'America/Santiago': 'CL',
  'Europe/London': 'GB',
  'Europe/Dublin': 'IE',
  'Europe/Paris': 'FR',
  'Europe/Berlin': 'DE',
  'Europe/Madrid': 'ES',
  'Europe/Rome': 'IT',
  'Europe/Amsterdam': 'NL',
  'Europe/Brussels': 'BE',
  'Europe/Zurich': 'CH',
  'Europe/Vienna': 'AT',
  'Europe/Stockholm': 'SE',
  'Europe/Oslo': 'NO',
  'Europe/Copenhagen': 'DK',
  'Europe/Helsinki': 'FI',
  'Europe/Warsaw': 'PL',
  'Europe/Prague': 'CZ',
  'Europe/Lisbon': 'PT',
  'Europe/Athens': 'GR',
  'Europe/Bucharest': 'RO',
  'Europe/Kyiv': 'UA',
  'Europe/Kiev': 'UA',
  'Europe/Istanbul': 'TR',
  'Europe/Moscow': 'RU',
  'Asia/Dubai': 'AE',
  'Asia/Riyadh': 'SA',
  'Asia/Doha': 'QA',
  'Asia/Tel_Aviv': 'IL',
  'Asia/Jerusalem': 'IL',
  'Asia/Karachi': 'PK',
  'Asia/Dhaka': 'BD',
  'Asia/Colombo': 'LK',
  'Asia/Kathmandu': 'NP',
  'Asia/Bangkok': 'TH',
  'Asia/Jakarta': 'ID',
  'Asia/Kuala_Lumpur': 'MY',
  'Asia/Singapore': 'SG',
  'Asia/Manila': 'PH',
  'Asia/Ho_Chi_Minh': 'VN',
  'Asia/Seoul': 'KR',
  'Asia/Tokyo': 'JP',
  'Asia/Shanghai': 'CN',
  'Asia/Hong_Kong': 'HK',
  'Asia/Taipei': 'TW',
  'Australia/Sydney': 'AU',
  'Australia/Melbourne': 'AU',
  'Australia/Brisbane': 'AU',
  'Australia/Perth': 'AU',
  'Pacific/Auckland': 'NZ',
  'Africa/Johannesburg': 'ZA',
  'Africa/Cairo': 'EG',
  'Africa/Lagos': 'NG',
  'Africa/Nairobi': 'KE',
};

export function isoToFlag(iso2: string): string {
  const code = iso2.trim().toUpperCase();
  if (!/^[A-Z]{2}$/.test(code)) return '🌍';
  const cp1 = 0x1f1e6 + (code.charCodeAt(0) - 65);
  const cp2 = 0x1f1e6 + (code.charCodeAt(1) - 65);
  return String.fromCodePoint(cp1, cp2);
}

export function isoToCountryInfo(iso2: string): PlayerCountry {
  const code = iso2.trim().toUpperCase();
  if (!/^[A-Z]{2}$/.test(code) || code === 'XX' || code === 'T1') {
    return GLOBAL_COUNTRY;
  }
  let countryName = code;
  try {
    countryName = regionNames?.of(code) ?? code;
  } catch {
    countryName = code;
  }
  return {
    countryCode: code,
    countryName,
    countryFlag: isoToFlag(code),
  };
}

function isPrivateOrLocalIp(ip: string): boolean {
  const clean = ip.trim().toLowerCase();
  if (!clean || clean === 'unknown' || clean === '::1' || clean === '::ffff:127.0.0.1') {
    return true;
  }
  const v4 = clean.startsWith('::ffff:') ? clean.slice(7) : clean;
  if (
    v4.startsWith('127.') ||
    v4.startsWith('10.') ||
    v4.startsWith('192.168.') ||
    v4.startsWith('169.254.') ||
    v4 === '0.0.0.0'
  ) {
    return true;
  }
  if (v4.startsWith('172.')) {
    const second = Number(v4.split('.')[1]);
    if (second >= 16 && second <= 31) return true;
  }
  if (clean.startsWith('fc') || clean.startsWith('fd') || clean.startsWith('fe80')) {
    return true;
  }
  return false;
}

function isoFromTimeZone(timeZone?: string): string | null {
  if (!timeZone || typeof timeZone !== 'string') return null;
  const tz = timeZone.trim();
  if (TIMEZONE_TO_ISO[tz]) return TIMEZONE_TO_ISO[tz];
  if (tz.startsWith('Australia/')) return 'AU';
  if (tz.startsWith('America/Argentina/')) return 'AR';
  return null;
}

export function resolveInitialCountry(options: {
  cfCountryHeader?: string | string[];
  timeZone?: string;
}): PlayerCountry {
  const cfRaw = Array.isArray(options.cfCountryHeader)
    ? options.cfCountryHeader[0]
    : options.cfCountryHeader;
  if (typeof cfRaw === 'string' && /^[A-Za-z]{2}$/.test(cfRaw.trim())) {
    const info = isoToCountryInfo(cfRaw);
    if (info.countryCode !== 'GL') return info;
  }

  const tzIso = isoFromTimeZone(options.timeZone);
  if (tzIso) return isoToCountryInfo(tzIso);

  return GLOBAL_COUNTRY;
}

function setBoundedCache(ip: string, info: PlayerCountry): void {
  if (ipCountryCache.size >= MAX_CACHE_ENTRIES) {
    const oldestKey = ipCountryCache.keys().next().value;
    if (oldestKey !== undefined) {
      ipCountryCache.delete(oldestKey);
    }
  }
  ipCountryCache.set(ip, info);
}

/**
 * Privacy-safe public IP -> country code lookup (never returns raw IP or city).
 * Falls back cleanly to cf-ipcountry, IANA timezone hint, or Global.
 */
export async function resolvePlayerCountry(options: {
  ip?: string;
  cfCountryHeader?: string | string[];
  timeZone?: string;
}): Promise<PlayerCountry> {
  const cfRaw = Array.isArray(options.cfCountryHeader)
    ? options.cfCountryHeader[0]
    : options.cfCountryHeader;
  if (typeof cfRaw === 'string' && /^[A-Za-z]{2}$/.test(cfRaw.trim())) {
    const info = isoToCountryInfo(cfRaw);
    if (info.countryCode !== 'GL') return info;
  }

  const ip = (options.ip ?? '').trim();
  if (ip && !isPrivateOrLocalIp(ip)) {
    const cached = ipCountryCache.get(ip);
    if (cached) return cached;

    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), 2000);
    try {
      const res = await fetch(`https://api.country.is/${encodeURIComponent(ip)}`, {
        signal: controller.signal,
      });
      if (res.ok) {
        const data = (await res.json()) as { country?: unknown };
        if (typeof data?.country === 'string' && /^[A-Za-z]{2}$/.test(data.country)) {
          const info = isoToCountryInfo(data.country);
          if (info.countryCode !== 'GL') {
            setBoundedCache(ip, info);
            return info;
          }
        }
      }
    } catch {
      // Fall back quietly to timezone / global on timeout or offline error
    } finally {
      clearTimeout(timer);
    }
  }

  const tzIso = isoFromTimeZone(options.timeZone);
  if (tzIso) return isoToCountryInfo(tzIso);

  return GLOBAL_COUNTRY;
}
