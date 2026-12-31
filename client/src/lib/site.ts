export const networkStatsFallback = {
  activeRoutes: 77,
  mappedStops: 616,
  busServices: 8,
  majorHubs: 104
} as const;

const CONTACT_EMAIL = 'transitmanzil@gmail.com';

export function buildGmailComposeUrl(subject: string, body?: string): string {
  const params = new URLSearchParams({
    view: 'cm',
    fs: '1',
    to: CONTACT_EMAIL,
    su: subject
  });
  if (body) params.set('body', body);
  return `https://mail.google.com/mail/?${params.toString()}`;
}

export const siteConfig = {
  name: 'Manzil',
  nameUr: 'Manzil',
  contactEmail: CONTACT_EMAIL,
  contactGmailUrl: buildGmailComposeUrl('Manzil Transit Inquiry'),
  whatsappNumber: '',
  whatsappUrl: '',
  reportIssueUrl: buildGmailComposeUrl(
    'Manzil Route Correction',
    'Route Code / Bus Name:\nStop Name:\nDetails of correction:\n'
  ),
  social: {
    github: '',
    linkedin: 'https://linkedin.com/in/imumairakram',
    x: ''
  }
};
