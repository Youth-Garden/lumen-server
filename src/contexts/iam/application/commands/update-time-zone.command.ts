import { TimeZoneMode } from '../../domain/enums/time-zone-mode.enum';

export class UpdateTimeZoneCommand {
  constructor(
    public readonly userId: string,
    public readonly timeZone: string,
    public readonly mode: TimeZoneMode,
  ) {}
}
