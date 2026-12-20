import { createWaitlistPostHandler } from '@/lib/waitlist/handler';
import { getWaitlistMailer } from '@/lib/waitlist/mailer';
import { getWaitlistStore } from '@/lib/waitlist/store';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

const handlePost = createWaitlistPostHandler({
  getStore: getWaitlistStore,
  getMailer: getWaitlistMailer
});

export async function POST(request: Request): Promise<Response> {
  return handlePost(request);
}
