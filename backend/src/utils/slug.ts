import { randomUUID } from 'node:crypto';
import slugifyLib from 'slugify';

export function slugify(text: string): string {
  return (
    slugifyLib(text, {
      lower: true,
      strict: true,
      locale: 'zh',
    }).slice(0, 170) +
    '-' +
    randomUUID().slice(0, 12)
  );
}
