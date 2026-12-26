import { Global, Injectable, Module } from '@nestjs/common';
import { env } from './env';

/** The only source of "now". Tests replace it to simulate any date. */
@Injectable()
export class Clock {
  now(): Date {
    return new Date();
  }

  /** Calendar date (YYYY-MM-DD) of an instant in the user's time zone. */
  dateOf(instant: Date): string {
    return this.format(instant).slice(0, 10);
  }

  today(): string {
    return this.dateOf(this.now());
  }

  /** Current local time as "YYYY-MM-DD HH:mm". */
  localTime(): string {
    return this.format(this.now());
  }

  private format(instant: Date): string {
    return new Intl.DateTimeFormat('sv-SE', {
      timeZone: env('APP_TIMEZONE'),
      dateStyle: 'short',
      timeStyle: 'short',
    }).format(instant);
  }
}

@Global()
@Module({ providers: [Clock], exports: [Clock] })
export class ClockModule {}
