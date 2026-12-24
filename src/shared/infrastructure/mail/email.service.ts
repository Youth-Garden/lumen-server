import { Injectable, Logger, OnModuleInit } from '@nestjs/common';
import { readFileSync } from 'fs';
import * as Handlebars from 'handlebars';
import { join } from 'path';
import { Resend } from 'resend';
import { AppException, CommonEx } from '../../domain/exceptions';
import { TypedConfigService } from '../config';
import { EmailPayload, EmailTemplateName } from './email.types';
import { registerHandlebarsHelpers } from './handlebars.helper';

const SEND_TIMEOUT_MS = 10_000;
const EMAIL_ADDRESS = /[^\s@<>()]+@[^\s@<>()]+/g;

@Injectable()
export class EmailService implements OnModuleInit {
  private readonly logger = new Logger(EmailService.name);
  private resend?: Resend;
  private compiledTemplates = new Map<
    EmailTemplateName,
    HandlebarsTemplateDelegate
  >();
  private globalCss: string = '';

  private readonly TEMPLATE_CONFIG: Record<
    EmailTemplateName,
    { from: string }
  > = {
    'verify-email': { from: 'noreply@lumen.app' },
  };

  constructor(private readonly configService: TypedConfigService) {}

  onModuleInit(): void {
    this.logger.debug('Precompiling Handlebars email templates...');
    registerHandlebarsHelpers();
    this.precompileAllTemplates();
    this.logger.debug('✓ Email templates ready');
  }

  private precompileAllTemplates(): void {
    const templateNames = Object.keys(
      this.TEMPLATE_CONFIG,
    ) as EmailTemplateName[];

    const templatesPath = join(__dirname, 'templates');
    this.globalCss = readFileSync(join(templatesPath, 'styles.css'), 'utf-8');

    for (const name of templateNames) {
      const source = readFileSync(join(templatesPath, `${name}.html`), 'utf-8');
      this.compiledTemplates.set(name, Handlebars.compile(source));
    }
  }

  private renderTemplate(
    templateName: EmailTemplateName,
    data: Record<string, unknown>,
  ): string {
    const compiled = this.compiledTemplates.get(templateName);

    if (!compiled) {
      throw new AppException({
        ...CommonEx.InternalError,
        message: `Template not found: ${templateName}. Available templates: ${Array.from(this.compiledTemplates.keys()).join(', ')}`,
      });
    }

    const globalData = {
      currentYear: new Date().getFullYear(),
      appName: 'Lumen',
      supportEmail: 'support@lumen.app',
      css: this.globalCss,
      ...data,
    };

    return compiled(globalData);
  }

  async send<T extends Record<string, unknown>>(
    payload: EmailPayload<T>,
  ): Promise<{ success: boolean }> {
    const { to, templateName, subject, data, cc, bcc } = payload;

    try {
      const result = await withTimeout(
        this.getClient().emails.send({
          from: this.TEMPLATE_CONFIG[templateName].from, // TODO: Replace with verified domain when going to production
          to,
          cc,
          bcc,
          subject,
          html: this.renderTemplate(templateName, data),
        }),
        SEND_TIMEOUT_MS,
      );
      if (result.error) throw new Error(result.error.message);

      this.logger.log(`Email sent (template: ${templateName})`);
      return { success: true };
    } catch (error) {
      const message = error instanceof Error ? error.message : String(error);
      this.logger.error(
        `Email failed (template: ${templateName}): ${message.replace(EMAIL_ADDRESS, '[email]')}`,
      );
      return { success: false };
    }
  }

  private getClient(): Resend {
    this.resend ??= new Resend(this.configService.infrastructure.resend.apiKey);
    return this.resend;
  }
}

async function withTimeout<T>(task: Promise<T>, ms: number): Promise<T> {
  let timer: NodeJS.Timeout | undefined;
  const timeout = new Promise<never>((_resolve, reject) => {
    timer = setTimeout(() => reject(new Error(`No reply in ${ms} ms`)), ms);
  });
  try {
    return await Promise.race([task, timeout]);
  } finally {
    clearTimeout(timer);
  }
}
