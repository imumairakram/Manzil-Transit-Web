import { createHash } from 'node:crypto';
import nodemailer, { type Transporter } from 'nodemailer';
import { siteConfig } from '@/lib/site';

export type ContactTopic = 'route' | 'fare' | 'feature' | 'general';

export interface ContactSubmission {
  topic: ContactTopic;
  name: string;
  email: string;
  routeRef: string;
  message: string;
  locale: 'en' | 'ur';
}

export interface ContactMailer {
  sendContactEmail(submission: ContactSubmission): Promise<void>;
}

export interface ContactEmailContent {
  subject: string;
  text: string;
  html: string;
}

const TOPIC_LABELS: Record<ContactTopic, string> = {
  route: 'Route / Stop Correction',
  fare: 'Fare Update',
  feature: 'Feature Idea',
  general: 'General / Partnership'
};

interface ContactMailerGlobalState {
  __manzilContactTransporter?: Transporter;
  __manzilContactTransporterSig?: string;
}

const globalForContactMailer = globalThis as typeof globalThis &
  ContactMailerGlobalState;

export function escapeHtml(input: string): string {
  return input
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');
}

function stripHeaderBreaks(input: string): string {
  return input.replace(/[\r\n]+/g, ' ').trim();
}

export function buildContactEmail(
  submission: ContactSubmission
): ContactEmailContent {
  const topicLabel = TOPIC_LABELS[submission.topic];
  const safeRouteRef = stripHeaderBreaks(submission.routeRef);
  const subject = `[Manzil Contact] ${topicLabel}${safeRouteRef ? ` — ${safeRouteRef}` : ''}`;

  const text = [
    `Topic: ${topicLabel}`,
    `Name: ${submission.name}`,
    `Email: ${submission.email}`,
    `Locale: ${submission.locale}`,
    ...(safeRouteRef ? [`Route / Stop: ${safeRouteRef}`] : []),
    '',
    'Message:',
    submission.message
  ].join('\n');

  const escapedName = escapeHtml(submission.name);
  const escapedEmail = escapeHtml(submission.email);
  const escapedRouteRef = safeRouteRef ? escapeHtml(safeRouteRef) : '';
  const escapedMessage = escapeHtml(submission.message).replace(/\n/g, '<br />');

  const html = `<!doctype html>
<html lang="en" dir="ltr">
  <head>
    <meta charset="utf-8" />
    <meta name="viewport" content="width=device-width,initial-scale=1" />
    <title>${escapeHtml(subject)}</title>
  </head>
  <body style="margin:0;padding:24px;background-color:#eef2f6;font-family:-apple-system,BlinkMacSystemFont,'Segoe UI',Roboto,Helvetica,Arial,sans-serif;color:#0f131a;">
    <table role="presentation" width="100%" cellspacing="0" cellpadding="0" border="0" style="max-width:600px;margin:0 auto;background-color:#ffffff;border:1px solid #dbe3ec;border-radius:20px;overflow:hidden;">
      <tr>
        <td style="background-color:#0a0d12;padding:22px 28px;color:#ffffff;">
          <p style="margin:0 0 6px 0;font-size:11px;font-weight:700;letter-spacing:0.12em;text-transform:uppercase;color:#38bdf8;">MANZIL CONTACT SUBMISSION</p>
          <h1 style="margin:0;font-size:20px;line-height:1.3;font-weight:700;color:#ffffff;">${escapeHtml(topicLabel)}</h1>
        </td>
      </tr>
      <tr>
        <td style="padding:24px 28px;">
          <table role="presentation" width="100%" cellspacing="0" cellpadding="0" border="0" style="background-color:#f8fafc;border:1px solid #e2e8f0;border-radius:14px;margin-bottom:20px;">
            <tr>
              <td style="padding:16px 18px;font-size:14px;line-height:1.65;color:#0f131a;">
                <p style="margin:0 0 6px 0;"><strong>From:</strong> ${escapedName}</p>
                <p style="margin:0 0 6px 0;"><strong>Email:</strong> <a href="mailto:${escapedEmail}" style="color:#0476af;text-decoration:underline;">${escapedEmail}</a></p>
                <p style="margin:0${escapedRouteRef ? ' 0 6px 0' : ''};"><strong>Language:</strong> ${submission.locale.toUpperCase()}</p>
                ${escapedRouteRef ? `<p style="margin:0;"><strong>Route / Stop:</strong> ${escapedRouteRef}</p>` : ''}
              </td>
            </tr>
          </table>

          <p style="margin:0 0 8px 0;font-size:12px;font-weight:700;letter-spacing:0.08em;text-transform:uppercase;color:#5a6272;">Message</p>
          <div style="background-color:#ffffff;border:1px solid #e2e8f0;border-radius:14px;padding:16px 18px;font-size:14px;line-height:1.7;color:#1e293b;">
            ${escapedMessage}
          </div>

          <p style="margin:18px 0 0 0;font-size:12px;color:#64748b;">
            Reply directly to this email to respond to ${escapedName}.
          </p>
        </td>
      </tr>
    </table>
  </body>
</html>`;

  return { subject, text, html };
}

function getOrCreateTransporter(config: {
  host: string;
  port: number;
  secure: boolean;
  user: string;
  pass: string;
}): Transporter {
  const signature = createHash('sha256')
    .update(`${config.host}:${config.port}:${config.secure}:${config.user}:${config.pass}`)
    .digest('hex');

  if (
    !globalForContactMailer.__manzilContactTransporter ||
    globalForContactMailer.__manzilContactTransporterSig !== signature
  ) {
    globalForContactMailer.__manzilContactTransporter = nodemailer.createTransport({
      host: config.host,
      port: config.port,
      secure: config.secure,
      auth: {
        user: config.user,
        pass: config.pass
      },
      connectionTimeout: 5000,
      greetingTimeout: 5000,
      socketTimeout: 8000
    });
    globalForContactMailer.__manzilContactTransporterSig = signature;
  }

  return globalForContactMailer.__manzilContactTransporter;
}

export function getContactMailer(
  env: NodeJS.ProcessEnv = process.env
): ContactMailer | null {
  const host = env.SMTP_HOST?.trim();
  const user = env.SMTP_USER?.trim();
  const pass = env.SMTP_PASS?.trim();

  if (!host || !user || !pass) {
    return null;
  }

  const parsedPort = Number(env.SMTP_PORT?.trim() || '587');
  const port = Number.isInteger(parsedPort) && parsedPort > 0 ? parsedPort : 587;
  const secureEnv = env.SMTP_SECURE?.trim().toLowerCase();
  const secure =
    secureEnv === 'true' ? true : secureEnv === 'false' ? false : port === 465;

  const from = env.SMTP_FROM?.trim() || user;
  const to = env.CONTACT_TO_EMAIL?.trim() || siteConfig.contactEmail;
  const transporter = getOrCreateTransporter({ host, port, secure, user, pass });

  return {
    async sendContactEmail(submission: ContactSubmission): Promise<void> {
      const content = buildContactEmail(submission);
      await transporter.sendMail({
        from,
        to,
        replyTo: {
          name: stripHeaderBreaks(submission.name),
          address: submission.email
        },
        subject: content.subject,
        text: content.text,
        html: content.html
      });
    }
  };
}
