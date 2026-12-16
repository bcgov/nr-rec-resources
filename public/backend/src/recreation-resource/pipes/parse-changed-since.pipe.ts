import { BadRequestException, Injectable, PipeTransform } from '@nestjs/common';
import { isISO8601 } from '@nestjs/class-validator';

@Injectable()
export class ParseChangedSincePipe
  implements PipeTransform<unknown, Date | undefined>
{
  transform(value: unknown): Date | undefined {
    if (value === undefined) return undefined;

    if (
      typeof value !== 'string' ||
      !isISO8601(value, { strict: true, strictSeparator: true })
    ) {
      throw new BadRequestException(
        'changedSince must be a valid ISO 8601 date or timestamp',
      );
    }

    // Interpret timezone-free date-times as UTC, independently of server timezone.
    const normalized =
      value.includes('T') && !/(?:Z|[+-]\d{2}(?::?\d{2})?)$/i.test(value)
        ? `${value}Z`
        : value;
    const date = new Date(normalized);
    if (Number.isNaN(date.getTime())) {
      throw new BadRequestException(
        'changedSince must be a valid ISO 8601 date or timestamp',
      );
    }
    return date;
  }
}
