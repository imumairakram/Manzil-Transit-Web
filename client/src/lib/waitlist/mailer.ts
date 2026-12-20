import { createHash } from 'node:crypto';
import nodemailer, { type Transporter } from 'nodemailer';
import { siteConfig } from '@/lib/site';

export interface WaitlistConfirmationInput {
  to: string;
  locale: 'en' | 'ur';
}

export interface WaitlistMailer {
  sendConfirmation(input: WaitlistConfirmationInput): Promise<void>;
}

export interface ConfirmationEmailContent {
  subject: string;
  text: string;
  html: string;
}

interface MailerGlobalState {
  __manzilWaitlistTransporter?: Transporter;
  __manzilWaitlistTransporterSig?: string;
}

const globalForMailer = globalThis as typeof globalThis & MailerGlobalState;

function getSafeSiteUrl(rawUrl?: string): string {
  const candidate = rawUrl?.trim();
  if (!candidate) return 'https://manzil-transit-web.vercel.app';
  try {
    const parsed = new URL(candidate);
    if (parsed.protocol === 'http:' || parsed.protocol === 'https:') {
      return parsed.origin;
    }
  } catch {
    // Fall back to canonical site URL if env value is invalid.
  }
  return 'https://manzil-transit-web.vercel.app';
}

export function buildConfirmationEmail(
  locale: 'en' | 'ur',
  rawSiteUrl = process.env.NEXT_PUBLIC_SITE_URL
): ConfirmationEmailContent {
  const siteUrl = getSafeSiteUrl(rawSiteUrl);
  const contactEmail = siteConfig.contactEmail;
  const homeUrl = locale === 'ur' ? `${siteUrl}/ur` : siteUrl;
  const privacyUrl = locale === 'ur' ? `${siteUrl}/ur/privacy` : `${siteUrl}/privacy`;

  if (locale === 'ur') {
    const subject = 'آپ منزل اینڈرائیڈ ایپ لانچ فہرست میں شامل ہو گئے ہیں';
    const text = [
      'السلام علیکم،',
      '',
      'منزل اینڈرائیڈ ایپ لانچ الرٹ میں شامل ہونے کا شکریہ۔',
      'آپ کا ای میل محفوظ کر لیا گیا ہے۔ جیسے ہی منزل اینڈرائیڈ ایپ لانچ ہوگی، ہم آپ کو ایک ای میل کے ذریعے مطلع کر دیں گے۔',
      '',
      `کراچی کے بس روٹس ابھی دیکھیں: ${homeUrl}`,
      `رازداری کی پالیسی: ${privacyUrl}`,
      '',
      `اگر آپ کسی بھی وقت اس فہرست سے اپنا ای میل ہٹوانا چاہیں تو ہمیں ${contactEmail} پر ای میل کریں۔`,
      '',
      '— منزل کراچی ٹرانزٹ'
    ].join('\n');

    const html = `<!doctype html>
<html lang="ur" dir="rtl">
  <body style="margin:0;padding:24px;background-color:#f8fafc;font-family:'Noto Sans Arabic',Tahoma,Arial,sans-serif;color:#0f131a;direction:rtl;text-align:right;">
    <table role="presentation" width="100%" cellspacing="0" cellpadding="0" style="max-width:560px;margin:0 auto;background-color:#ffffff;border:1px solid #e0e5eb;border-radius:16px;overflow:hidden;">
      <tr>
        <td style="background-color:#0a0d12;padding:24px 28px;color:#ffffff;">
          <p style="margin:0 0 6px 0;font-size:12px;font-weight:600;color:#38bdf8;">اینڈرائیڈ ایپ · لانچ الرٹ</p>
          <h1 style="margin:0;font-size:22px;line-height:1.4;font-weight:700;color:#ffffff;">آپ منزل کی لانچ فہرست میں شامل ہو گئے ہیں۔</h1>
        </td>
      </tr>
      <tr>
        <td style="padding:28px;font-size:15px;line-height:1.8;color:#0f131a;">
          <p style="margin:0 0 14px 0;">السلام علیکم،</p>
          <p style="margin:0 0 14px 0;">منزل اینڈرائیڈ ایپ لانچ الرٹ میں شامل ہونے کا شکریہ۔ جیسے ہی اینڈرائیڈ ایپ لانچ ہوگی، ہم آپ کو ایک ای میل کے ذریعے مطلع کر دیں گے۔</p>
          <p style="margin:0 0 22px 0;">تب تک آپ ویب سائٹ پر کراچی کے تمام بس روٹس، اسٹاپس اور متوقع کرائے دیکھ سکتے ہیں:</p>
          <p style="margin:0 0 24px 0;">
            <a href="${homeUrl}" style="display:inline-block;background-color:#0476af;color:#ffffff;text-decoration:none;font-weight:600;padding:12px 22px;border-radius:9999px;">منزل ویب سائٹ کھولیں</a>
          </p>
          <hr style="border:none;border-top:1px solid #e0e5eb;margin:20px 0;" />
          <p style="margin:0;font-size:12px;line-height:1.7;color:#5a6272;">
            اپنا ای میل کسی بھی وقت ہٹوانے کے لیے <a href="mailto:${contactEmail}" dir="ltr" style="color:#0476af;text-decoration:underline;">${contactEmail}</a> پر رابطہ کریں۔
            <a href="${privacyUrl}" style="color:#0476af;text-decoration:underline;">رازداری کی پالیسی</a>
          </p>
        </td>
      </tr>
    </table>
  </body>
</html>`;

    return { subject, text, html };
  }

  const subject = "You're on the Manzil Android launch list";
  const text = [
    'Hi there,',
    '',
    'Thanks for joining the Manzil for Android launch alert.',
    'You are on the list — we will email you once when the Android app launches.',
    '',
    `Explore Karachi bus routes now: ${homeUrl}`,
    `Privacy Policy: ${privacyUrl}`,
    '',
    `Want to be removed at any time? Just email us at ${contactEmail}.`,
    '',
    '— Manzil Karachi Transit'
  ].join('\n');

  const html = `<!doctype html>
<html lang="en" dir="ltr">
  <body style="margin:0;padding:24px;background-color:#f8fafc;font-family:-apple-system,BlinkMacSystemFont,'Segoe UI',Roboto,Helvetica,Arial,sans-serif;color:#0f131a;">
    <table role="presentation" width="100%" cellspacing="0" cellpadding="0" style="max-width:560px;margin:0 auto;background-color:#ffffff;border:1px solid #e0e5eb;border-radius:16px;overflow:hidden;">
      <tr>
        <td style="background-color:#0a0d12;padding:24px 28px;color:#ffffff;">
          <p style="margin:0 0 6px 0;font-size:11px;font-weight:700;letter-spacing:0.12em;text-transform:uppercase;color:#38bdf8;">ANDROID APP · LAUNCH ALERT</p>
          <h1 style="margin:0;font-size:22px;line-height:1.25;font-weight:700;color:#ffffff;">You're on the Manzil Android list.</h1>
        </td>
      </tr>
      <tr>
        <td style="padding:28px;font-size:15px;line-height:1.65;color:#0f131a;">
          <p style="margin:0 0 14px 0;">Thanks for signing up for the <strong>Manzil for Android</strong> launch alert.</p>
          <p style="margin:0 0 14px 0;">Your email is confirmed. We will send you one email when the Android app launches — no spam, ever.</p>
          <p style="margin:0 0 22px 0;">In the meantime, you can plan trips and explore Karachi bus routes right in your browser:</p>
          <p style="margin:0 0 24px 0;">
            <a href="${homeUrl}" style="display:inline-block;background-color:#0476af;color:#ffffff;text-decoration:none;font-weight:600;padding:12px 22px;border-radius:9999px;">Open Manzil Transit</a>
          </p>
          <hr style="border:none;border-top:1px solid #e0e5eb;margin:20px 0;" />
          <p style="margin:0;font-size:12px;line-height:1.6;color:#5a6272;">
            To remove your email from the launch list at any time, email
            <a href="mailto:${contactEmail}" style="color:#0476af;text-decoration:underline;">${contactEmail}</a>.
            View our <a href="${privacyUrl}" style="color:#0476af;text-decoration:underline;">Privacy page</a>.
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
    !globalForMailer.__manzilWaitlistTransporter ||
    globalForMailer.__manzilWaitlistTransporterSig !== signature
  ) {
    globalForMailer.__manzilWaitlistTransporter = nodemailer.createTransport({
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
    globalForMailer.__manzilWaitlistTransporterSig = signature;
  }

  return globalForMailer.__manzilWaitlistTransporter;
}

export function getWaitlistMailer(
  env: NodeJS.ProcessEnv = process.env
): WaitlistMailer | null {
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
  const replyTo = env.SMTP_REPLY_TO?.trim() || siteConfig.contactEmail;
  const siteUrl = env.NEXT_PUBLIC_SITE_URL;

  const transporter = getOrCreateTransporter({ host, port, secure, user, pass });

  return {
    async sendConfirmation({ to, locale }: WaitlistConfirmationInput): Promise<void> {
      const content = buildConfirmationEmail(locale, siteUrl);
      await transporter.sendMail({
        from,
        to,
        replyTo,
        subject: content.subject,
        text: content.text,
        html: content.html,
        headers: {
          'List-Unsubscribe': `<mailto:${siteConfig.contactEmail}?subject=Remove%20from%20Manzil%20Android%20waitlist>`
        }
      });
    }
  };
}
