import { Pipe, PipeTransform } from '@angular/core';

@Pipe({
  name: 'safeDate',
  standalone: true,
})
export class SafeDatePipe implements PipeTransform {
  transform(
    value: string | number | Date | null | undefined,
    format: 'full' | 'long' | 'medium' | 'short' | undefined = 'medium',
    fallback = 'Unknown',
  ): string {
    if (!value || isNaN(Date.parse(String(value)))) {
      return fallback;
    }
    const date = new Date(value);
    // Calendar dates parse as UTC midnight, so format them in UTC to keep the same day
    const timeZone = /^\d{4}-\d{2}-\d{2}(T00:00:00(\.000)?Z)?$/.test(String(value)) ? 'UTC' : undefined;
    return Intl.DateTimeFormat('en-US', { dateStyle: format, timeZone }).format(date);
  }
}
