import { Injectable, Logger, OnModuleInit } from '@nestjs/common';
import { readFileSync } from 'fs';
import * as Handlebars from 'handlebars';
import { join } from 'path';
import { Resend } from 'resend';
import { AppException, CommonEx } from '../../domain/exceptions';
import { TypedConfigService } from '../config';
import { hideEmailAddresses } from '../logging/describe-error';
import { EmailPayload, EmailTemplateName } from './email.types';

const TEMPLATE_NAMES: EmailTemplateName[] = ['verify-email', 'reminder'];
const SEND_TIMEOUT_MS = 10_000;

interface CompiledTemplate {
  html: HandlebarsTemplateDelegate;
  text: HandlebarsTemplateDelegate;
}

@Injectable()
export class EmailService implements OnModuleInit {
  private readonly logger = new Logger(EmailService.name);
  private resend?: Resend;
  private compiledTemplates = new Map<EmailTemplateName, CompiledTemplate>();
  private globalCss: string = '';

  constructor(private readonly configService: TypedConfigService) {}

  onModuleInit(): void {
    this.logger.debug('Precompiling Handlebars email templates...');
    this.precompileAllTemplates();
    this.logger.debug('✓ Email templates ready');
  }

  private precompileAllTemplates(): void {
    const templatesPath = join(__dirname, 'templates');
    this.globalCss = readFileSync(join(templatesPath, 'styles.css'), 'utf-8');

    for (const name of TEMPLATE_NAMES) {
      const read = (extension: string) =>
        readFileSync(join(templatesPath, `${name}.${extension}`), 'utf-8');
      this.compiledTemplates.set(name, {
        html: Handlebars.compile(read('html')),
        text: Handlebars.compile(read('txt'), { noEscape: true }),
      });
    }
  }

  private renderTemplate(
    templateName: EmailTemplateName,
    data: Record<string, unknown>,
  ): { html: string; text: string } {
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
      css: this.globalCss,
      ...data,
    };

    return { html: compiled.html(globalData), text: compiled.text(globalData) };
  }

  async send<T extends Record<string, unknown>>(
    payload: EmailPayload<T>,
  ): Promise<{ success: boolean }> {
    const { to, templateName, subject, data, cc, bcc, headers } = payload;

    try {
      const { apiKey, from } = this.configService.infrastructure.resend;
      if (!from) throw new Error('EMAIL_FROM is not set');
      this.resend ??= new Resend(apiKey);
      const result = await withTimeout(
        this.resend.emails.send({
          from,
          to,
          cc,
          bcc,
          subject,
          headers,
          ...this.renderTemplate(templateName, data),
        }),
        SEND_TIMEOUT_MS,
      );
      if (result.error) throw new Error(result.error.message);

      this.logger.log(`Email sent (template: ${templateName})`);
      return { success: true };
    } catch (error) {
      const message = error instanceof Error ? error.message : String(error);
      this.logger.error(
        `Email failed (template: ${templateName}): ${hideEmailAddresses(message)}`,
      );
      return { success: false };
    }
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
