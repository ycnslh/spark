export const DAY_NAMES = ['Dim.', 'Lun.', 'Mar.', 'Mer.', 'Jeu.', 'Ven.', 'Sam.'];
export const DAY_FULL_NAMES = [
  'Dimanche',
  'Lundi',
  'Mardi',
  'Mercredi',
  'Jeudi',
  'Vendredi',
  'Samedi',
];

export function formatMac(mac: string): string {
  return mac.replace(/[:-]/g, '').match(/.{2}/g)?.join(':') ?? mac;
}

export function formatDate(isoString: string | null): string {
  if (!isoString) return 'Jamais';
  try {
    const normalized = isoString.includes('T') ? isoString : `${isoString.replace(' ', 'T')}Z`;
    return new Date(normalized).toLocaleString('fr-FR');
  } catch {
    return isoString;
  }
}

export function daysLabel(days: number[]): string {
  return days
    .slice()
    .sort((a, b) => a - b)
    .map((day) => DAY_NAMES[day])
    .join(', ');
}

export function deviceHost(device: {
  ip?: string | null;
  host?: string | null;
  description?: string | null;
}): string | null {
  if (device.ip) return device.ip;
  if (device.host) return device.host;
  return device.description?.match(/\b(?:\d{1,3}\.){3}\d{1,3}\b/)?.[0] ?? null;
}
