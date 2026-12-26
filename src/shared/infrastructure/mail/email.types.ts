export type EmailTemplateName = 'verify-email' | 'reminder';

export interface EmailPayload<T = Record<string, unknown>> {
  to: string;
  templateName: EmailTemplateName;
  subject: string;
  data: T;
  cc?: string[];
  bcc?: string[];
  headers?: Record<string, string>;
}
