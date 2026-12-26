import { createRouteReportsPostHandler } from '@/lib/routeReports/handler';
import { getRouteReportsStore } from '@/lib/routeReports/store';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

const handlePost = createRouteReportsPostHandler({
  getStore: getRouteReportsStore
});

export async function POST(request: Request): Promise<Response> {
  return handlePost(request);
}
