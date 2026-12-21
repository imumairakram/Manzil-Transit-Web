import { createContactPostHandler } from '@/lib/contact/handler';
import { getContactMailer } from '@/lib/contact/mailer';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

const handlePost = createContactPostHandler({
  getMailer: getContactMailer
});

export async function POST(request: Request): Promise<Response> {
  return handlePost(request);
}
