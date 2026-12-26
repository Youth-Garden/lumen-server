import type { Locale } from '../../../../shared/domain/types/translation.type';

export class UpdateLanguageCommand {
  constructor(
    public readonly userId: string,
    public readonly language: Locale,
  ) {}
}
