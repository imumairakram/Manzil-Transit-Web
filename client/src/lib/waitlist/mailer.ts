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
  const planUrl = locale === 'ur' ? `${siteUrl}/ur/plan` : `${siteUrl}/plan`;
  const routesUrl = locale === 'ur' ? `${siteUrl}/ur/routes` : `${siteUrl}/routes`;
  const privacyUrl = locale === 'ur' ? `${siteUrl}/ur/privacy` : `${siteUrl}/privacy`;
  const year = new Date().getFullYear();

  if (locale === 'ur') {
    const subject = 'آپ منزل اینڈرائیڈ ایپ لانچ فہرست میں شامل ہو گئے ہیں';
    const text = [
      'السلام علیکم،',
      '',
      'منزل اینڈرائیڈ ایپ لانچ الرٹ میں شامل ہونے کا شکریہ۔',
      'آپ کا ای میل محفوظ کر لیا گیا ہے۔ جیسے ہی منزل اینڈرائیڈ ایپ لانچ ہوگی، ہم آپ کو صرف ایک ای میل کے ذریعے مطلع کر دیں گے۔',
      '',
      'اینڈرائیڈ ایپ میں کیا شامل ہوگا:',
      '- آف لائن کراچی بس روٹس (پیپلز بس، ای وی، پنک بس، بی آر ٹی اور کوچز)',
      '- تیز اسٹاپ الرٹس اور اردو و انگریزی میں سفر کی منصوبہ بندی',
      '- صرف لانچ کے دن ایک ای میل — کوئی اسپام نہیں',
      '',
      `ابھی سفر پلان کریں: ${planUrl}`,
      `تمام بس روٹس دیکھیں: ${routesUrl}`,
      `رازداری کی پالیسی: ${privacyUrl}`,
      '',
      `اگر آپ کسی بھی وقت اس فہرست سے اپنا ای میل ہٹوانا چاہیں تو ہمیں ${contactEmail} پر ای میل کریں۔`,
      '',
      '— منزل کراچی ٹرانزٹ'
    ].join('\n');

    const html = `<!doctype html>
<html lang="ur" dir="rtl">
  <head>
    <meta charset="utf-8" />
    <meta name="viewport" content="width=device-width,initial-scale=1" />
    <meta name="color-scheme" content="light" />
    <title>${subject}</title>
  </head>
  <body style="margin:0;padding:0;background-color:#eef2f6;font-family:'Noto Sans Arabic',Tahoma,'Segoe UI',Arial,sans-serif;color:#0f131a;direction:rtl;text-align:right;-webkit-font-smoothing:antialiased;">
    <div style="display:none;max-height:0;overflow:hidden;opacity:0;mso-hide:all;">
      آپ کا ای میل تصدیق ہو گیا ہے۔ منزل اینڈرائیڈ ایپ لانچ ہوتے ہی ہم آپ کو ایک ای میل کے ذریعے مطلع کریں گے۔
    </div>

    <table role="presentation" width="100%" cellspacing="0" cellpadding="0" border="0" style="background-color:#eef2f6;padding:32px 16px;">
      <tr>
        <td align="center">
          <table role="presentation" width="100%" cellspacing="0" cellpadding="0" border="0" style="max-width:600px;background-color:#ffffff;border:1px solid #dbe3ec;border-radius:24px;overflow:hidden;box-shadow:0 16px 40px rgba(10,13,18,0.08);">
            <!-- Dark Atmospheric Hero Header -->
            <tr>
              <td style="background-color:#0a0d12;background-image:radial-gradient(460px 260px at 8% 12%,rgba(4,118,175,0.45),transparent 72%),radial-gradient(320px 220px at 95% 100%,rgba(56,189,248,0.18),transparent 70%);padding:28px 32px 32px 32px;color:#ffffff;">
                <!-- Top Brand & Confirmed Pill Row -->
                <table role="presentation" width="100%" cellspacing="0" cellpadding="0" border="0" style="margin-bottom:24px;">
                  <tr>
                    <td align="right" valign="middle">
                      <a href="${homeUrl}" style="text-decoration:none;color:#ffffff;font-size:17px;font-weight:700;">
                        <span style="display:inline-block;vertical-align:middle;width:30px;height:30px;line-height:30px;text-align:center;border-radius:10px;background-color:#0476af;color:#ffffff;font-size:14px;font-weight:800;margin-left:8px;">م</span>
                        <span style="vertical-align:middle;color:#ffffff;">منزل</span>
                        <span style="vertical-align:middle;color:#7dd3fc;font-weight:600;margin-right:4px;">Manzil</span>
                      </a>
                    </td>
                    <td align="left" valign="middle">
                      <span style="display:inline-block;padding:5px 12px;border-radius:9999px;background-color:rgba(16,185,129,0.18);border:1px solid rgba(52,211,153,0.4);color:#6ee7b7;font-size:12px;font-weight:600;">
                        &#10003; تصدیق شدہ
                      </span>
                    </td>
                  </tr>
                </table>

                <p style="margin:0 0 8px 0;font-size:12px;font-weight:700;color:#38bdf8;">
                  اینڈرائیڈ ایپ &middot; لانچ الرٹ
                </p>
                <h1 style="margin:0 0 10px 0;font-size:26px;line-height:1.4;font-weight:800;color:#ffffff;">
                  آپ <span style="color:#7dd3fc;">منزل اینڈرائیڈ</span> فہرست میں شامل ہو گئے ہیں۔
                </h1>
                <p style="margin:0;font-size:14px;line-height:1.75;color:#cbd5e1;">
                  کراچی کے روزمرہ مسافروں کے لیے آف لائن روٹس اور تیز سفر کی رہنمائی جلد آ رہی ہے۔
                </p>
              </td>
            </tr>

            <!-- Main Body -->
            <tr>
              <td style="padding:32px;color:#0f131a;">
                <p style="margin:0 0 14px 0;font-size:15px;line-height:1.85;color:#1e293b;">
                  السلام علیکم،
                </p>
                <p style="margin:0 0 22px 0;font-size:15px;line-height:1.85;color:#334155;">
                  منزل اینڈرائیڈ ایپ لانچ الرٹ میں شامل ہونے کا شکریہ۔ آپ کا ای میل محفوظ کر لیا گیا ہے — جیسے ہی ایپ لانچ ہوگی، ہم آپ کو صرف ایک ای میل کے ذریعے مطلع کر دیں گے۔
                </p>

                <!-- Highlights Card -->
                <table role="presentation" width="100%" cellspacing="0" cellpadding="0" border="0" style="background-color:#f8fafc;border:1px solid #e2e8f0;border-radius:16px;margin-bottom:26px;">
                  <tr>
                    <td style="padding:20px 22px;">
                      <p style="margin:0 0 14px 0;font-size:12px;font-weight:700;color:#0476af;">
                        اینڈرائیڈ ایپ میں آپ کو کیا ملے گا
                      </p>

                      <table role="presentation" width="100%" cellspacing="0" cellpadding="0" border="0">
                        <tr>
                          <td width="28" valign="top" style="padding:3px 0 12px 10px;">
                            <span style="display:inline-block;width:22px;height:22px;line-height:22px;text-align:center;border-radius:9999px;background-color:#e0f2fe;color:#0476af;font-size:12px;font-weight:700;">1</span>
                          </td>
                          <td valign="top" style="padding-bottom:12px;font-size:14px;line-height:1.75;color:#334155;">
                            <strong style="color:#0f131a;">آف لائن کراچی بس روٹس</strong> — پیپلز بس، ای وی، پنک بس، بی آر ٹی اور کوچز بغیر انٹرنیٹ کے دیکھیں۔
                          </td>
                        </tr>
                        <tr>
                          <td width="28" valign="top" style="padding:3px 0 12px 10px;">
                            <span style="display:inline-block;width:22px;height:22px;line-height:22px;text-align:center;border-radius:9999px;background-color:#e0f2fe;color:#0476af;font-size:12px;font-weight:700;">2</span>
                          </td>
                          <td valign="top" style="padding-bottom:12px;font-size:14px;line-height:1.75;color:#334155;">
                            <strong style="color:#0f131a;">فوری اسٹاپ اور ٹرانسفر رہنمائی</strong> — 600 سے زائد اسٹاپس پر براہِ راست اور ملٹی بس سفر۔
                          </td>
                        </tr>
                        <tr>
                          <td width="28" valign="top" style="padding:3px 0 0 10px;">
                            <span style="display:inline-block;width:22px;height:22px;line-height:22px;text-align:center;border-radius:9999px;background-color:#dcfce7;color:#15803d;font-size:12px;font-weight:700;">&#10003;</span>
                          </td>
                          <td valign="top" style="font-size:14px;line-height:1.75;color:#334155;">
                            <strong style="color:#0f131a;">صرف ایک لانچ ای میل</strong> — کوئی اسپام نہیں، کبھی بھی آپ کا ای میل شیئر نہیں کیا جاتا۔
                          </td>
                        </tr>
                      </table>
                    </td>
                  </tr>
                </table>

                <!-- Primary & Secondary CTA Buttons -->
                <table role="presentation" cellspacing="0" cellpadding="0" border="0" style="margin-bottom:26px;">
                  <tr>
                    <td style="padding-left:10px;padding-bottom:8px;">
                      <a href="${planUrl}" style="display:inline-block;background-color:#0476af;color:#ffffff;text-decoration:none;font-size:14px;font-weight:700;padding:13px 24px;border-radius:9999px;">
                        سفر کی منصوبہ بندی کریں &larr;
                      </a>
                    </td>
                    <td style="padding-bottom:8px;">
                      <a href="${routesUrl}" style="display:inline-block;background-color:#ffffff;color:#0f131a;border:1px solid #cbd5e1;text-decoration:none;font-size:14px;font-weight:600;padding:12px 20px;border-radius:9999px;">
                        تمام بس روٹس دیکھیں
                      </a>
                    </td>
                  </tr>
                </table>

                <!-- Footer -->
                <table role="presentation" width="100%" cellspacing="0" cellpadding="0" border="0" style="border-top:1px solid #e2e8f0;padding-top:20px;">
                  <tr>
                    <td>
                      <p style="margin:0 0 8px 0;font-size:12px;line-height:1.75;color:#64748b;">
                        کسی بھی وقت اس فہرست سے اپنا ای میل ہٹوانے کے لیے
                        <a href="mailto:${contactEmail}" dir="ltr" style="color:#0476af;text-decoration:underline;font-weight:600;">${contactEmail}</a>
                        پر ای میل کریں۔
                        <a href="${privacyUrl}" style="color:#0476af;text-decoration:underline;font-weight:600;">رازداری کی پالیسی</a>
                      </p>
                      <p style="margin:0;font-size:11px;color:#94a3b8;">
                        &copy; ${year} منزل کراچی ٹرانزٹ &middot; صدر &middot; کلفٹن &middot; گلشن &middot; ناظم آباد &middot; کورنگی &middot; ملیر
                      </p>
                    </td>
                  </tr>
                </table>
              </td>
            </tr>
          </table>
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
    'Your email is confirmed — we will email you once when the Android app launches (no spam, ever).',
    '',
    'What to expect in Manzil for Android:',
    '- Offline Karachi bus routes (Peoples Bus, EV, Pink Bus, BRT & local coaches)',
    '- Quick stop & transfer alerts across 600+ mapped Karachi stops',
    '- One launch email only — your email is never sold or shared',
    '',
    `Plan a trip now: ${planUrl}`,
    `Browse all bus routes: ${routesUrl}`,
    `Privacy Policy: ${privacyUrl}`,
    '',
    `Want to be removed at any time? Just email us at ${contactEmail}.`,
    '',
    '— Manzil Karachi Transit'
  ].join('\n');

  const html = `<!doctype html>
<html lang="en" dir="ltr">
  <head>
    <meta charset="utf-8" />
    <meta name="viewport" content="width=device-width,initial-scale=1" />
    <meta name="color-scheme" content="light" />
    <title>${subject}</title>
  </head>
  <body style="margin:0;padding:0;background-color:#eef2f6;font-family:-apple-system,BlinkMacSystemFont,'Segoe UI',Roboto,Helvetica,Arial,sans-serif;color:#0f131a;-webkit-font-smoothing:antialiased;">
    <div style="display:none;max-height:0;overflow:hidden;opacity:0;mso-hide:all;">
      You're confirmed for the Manzil for Android launch alert. We'll email you once on release day.
    </div>

    <table role="presentation" width="100%" cellspacing="0" cellpadding="0" border="0" style="background-color:#eef2f6;padding:32px 16px;">
      <tr>
        <td align="center">
          <table role="presentation" width="100%" cellspacing="0" cellpadding="0" border="0" style="max-width:600px;background-color:#ffffff;border:1px solid #dbe3ec;border-radius:24px;overflow:hidden;box-shadow:0 16px 40px rgba(10,13,18,0.08);">
            <!-- Dark Atmospheric Hero Header -->
            <tr>
              <td style="background-color:#0a0d12;background-image:radial-gradient(460px 260px at 92% 12%,rgba(4,118,175,0.48),transparent 72%),radial-gradient(320px 220px at 8% 100%,rgba(56,189,248,0.18),transparent 70%);padding:28px 32px 32px 32px;color:#ffffff;">
                <!-- Top Brand & Confirmed Pill Row -->
                <table role="presentation" width="100%" cellspacing="0" cellpadding="0" border="0" style="margin-bottom:24px;">
                  <tr>
                    <td align="left" valign="middle">
                      <a href="${homeUrl}" style="text-decoration:none;color:#ffffff;font-size:17px;font-weight:700;letter-spacing:-0.01em;">
                        <span style="display:inline-block;vertical-align:middle;width:30px;height:30px;line-height:30px;text-align:center;border-radius:10px;background-color:#0476af;color:#ffffff;font-size:14px;font-weight:800;margin-right:8px;">M</span>
                        <span style="vertical-align:middle;color:#ffffff;">Manzil</span>
                        <span style="vertical-align:middle;color:#7dd3fc;font-weight:600;margin-left:4px;">&#1605;&#1606;&#1586;&#1604;</span>
                      </a>
                    </td>
                    <td align="right" valign="middle">
                      <span style="display:inline-block;padding:5px 12px;border-radius:9999px;background-color:rgba(16,185,129,0.18);border:1px solid rgba(52,211,153,0.4);color:#6ee7b7;font-size:12px;font-weight:600;">
                        &#10003; Confirmed
                      </span>
                    </td>
                  </tr>
                </table>

                <p style="margin:0 0 8px 0;font-family:'JetBrains Mono',ui-monospace,SFMono-Regular,Menlo,Consolas,monospace;font-size:11px;font-weight:700;letter-spacing:0.14em;text-transform:uppercase;color:#38bdf8;">
                  ANDROID APP &middot; LAUNCH ALERT
                </p>
                <h1 style="margin:0 0 10px 0;font-size:26px;line-height:1.22;font-weight:800;letter-spacing:-0.02em;color:#ffffff;">
                  You're on the <span style="color:#7dd3fc;">Manzil Android</span> list.
                </h1>
                <p style="margin:0;font-size:14px;line-height:1.6;color:#cbd5e1;">
                  Karachi's bilingual public transport guide is coming to your pocket.
                </p>
              </td>
            </tr>

            <!-- Main Body -->
            <tr>
              <td style="padding:32px;color:#0f131a;">
                <p style="margin:0 0 14px 0;font-size:15px;line-height:1.65;color:#1e293b;">
                  Thanks for signing up for the <strong>Manzil for Android</strong> launch alert.
                </p>
                <p style="margin:0 0 22px 0;font-size:15px;line-height:1.65;color:#475569;">
                  Your spot is confirmed. We'll send you <strong>one email</strong> as soon as the Android app goes live &mdash; no newsletters, no spam.
                </p>

                <!-- Highlights Card -->
                <table role="presentation" width="100%" cellspacing="0" cellpadding="0" border="0" style="background-color:#f8fafc;border:1px solid #e2e8f0;border-radius:16px;margin-bottom:26px;">
                  <tr>
                    <td style="padding:20px 22px;">
                      <p style="margin:0 0 14px 0;font-family:'JetBrains Mono',ui-monospace,SFMono-Regular,Menlo,Consolas,monospace;font-size:11px;font-weight:700;letter-spacing:0.12em;text-transform:uppercase;color:#0476af;">
                        WHAT'S COMING ON LAUNCH DAY
                      </p>

                      <table role="presentation" width="100%" cellspacing="0" cellpadding="0" border="0">
                        <tr>
                          <td width="30" valign="top" style="padding:2px 10px 12px 0;">
                            <span style="display:inline-block;width:22px;height:22px;line-height:22px;text-align:center;border-radius:9999px;background-color:#e0f2fe;color:#0476af;font-size:12px;font-weight:700;">1</span>
                          </td>
                          <td valign="top" style="padding-bottom:12px;font-size:14px;line-height:1.55;color:#475569;">
                            <strong style="color:#0f131a;">Offline Karachi bus routes</strong> &mdash; Peoples Bus, EV, Pink Bus, BRT, and local coaches right in your pocket.
                          </td>
                        </tr>
                        <tr>
                          <td width="30" valign="top" style="padding:2px 10px 12px 0;">
                            <span style="display:inline-block;width:22px;height:22px;line-height:22px;text-align:center;border-radius:9999px;background-color:#e0f2fe;color:#0476af;font-size:12px;font-weight:700;">2</span>
                          </td>
                          <td valign="top" style="padding-bottom:12px;font-size:14px;line-height:1.55;color:#475569;">
                            <strong style="color:#0f131a;">Fast stop &amp; transfer planning</strong> &mdash; Bilingual English &amp; Urdu routing across 600+ mapped stops.
                          </td>
                        </tr>
                        <tr>
                          <td width="30" valign="top" style="padding:2px 10px 0 0;">
                            <span style="display:inline-block;width:22px;height:22px;line-height:22px;text-align:center;border-radius:9999px;background-color:#dcfce7;color:#15803d;font-size:12px;font-weight:700;">&#10003;</span>
                          </td>
                          <td valign="top" style="font-size:14px;line-height:1.55;color:#475569;">
                            <strong style="color:#0f131a;">Privacy-first promise</strong> &mdash; One launch notification only; your email is never sold or shared.
                          </td>
                        </tr>
                      </table>
                    </td>
                  </tr>
                </table>

                <!-- Primary & Secondary CTA Buttons -->
                <table role="presentation" cellspacing="0" cellpadding="0" border="0" style="margin-bottom:26px;">
                  <tr>
                    <td style="padding-right:10px;padding-bottom:8px;">
                      <a href="${planUrl}" style="display:inline-block;background-color:#0476af;color:#ffffff;text-decoration:none;font-size:14px;font-weight:700;padding:13px 24px;border-radius:9999px;">
                        Plan a Trip &rarr;
                      </a>
                    </td>
                    <td style="padding-bottom:8px;">
                      <a href="${routesUrl}" style="display:inline-block;background-color:#ffffff;color:#0f131a;border:1px solid #cbd5e1;text-decoration:none;font-size:14px;font-weight:600;padding:12px 20px;border-radius:9999px;">
                        Browse All Routes
                      </a>
                    </td>
                  </tr>
                </table>

                <!-- Footer -->
                <table role="presentation" width="100%" cellspacing="0" cellpadding="0" border="0" style="border-top:1px solid #e2e8f0;padding-top:20px;">
                  <tr>
                    <td>
                      <p style="margin:0 0 8px 0;font-size:12px;line-height:1.65;color:#64748b;">
                        Want to be removed from the launch list at any time? Email
                        <a href="mailto:${contactEmail}" style="color:#0476af;text-decoration:underline;font-weight:600;">${contactEmail}</a>.
                        Read our <a href="${privacyUrl}" style="color:#0476af;text-decoration:underline;font-weight:600;">Privacy page</a>.
                      </p>
                      <p style="margin:0;font-size:11px;letter-spacing:0.06em;text-transform:uppercase;color:#94a3b8;">
                        &copy; ${year} Manzil Karachi Transit &middot; Saddar &middot; Clifton &middot; Gulshan &middot; Nazimabad &middot; Korangi &middot; Malir
                      </p>
                    </td>
                  </tr>
                </table>
              </td>
            </tr>
          </table>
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
