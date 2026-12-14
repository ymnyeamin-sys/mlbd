import { resolve } from '../../../lib/scrape';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

async function handle(query) {
  if (typeof query !== 'string' || !query.trim()) {
    return Response.json({ error: 'মুভির নাম, URL অথবা Movie ID লিখুন।' }, { status: 400 });
  }
  try {
    const result = await resolve(query.trim());
    return Response.json(result, {
      headers: { 'cache-control': 'no-store' },
    });
  } catch (error) {
    return Response.json(
      { error: error?.message || 'তথ্য সংগ্রহ করা যায়নি। পরে আবার চেষ্টা করুন।' },
      { status: 502 }
    );
  }
}

export async function POST(request) {
  try {
    const body = await request.json();
    return handle(body?.query);
  } catch {
    return Response.json({ error: 'Invalid JSON request.' }, { status: 400 });
  }
}

export async function GET(request) {
  const query = new URL(request.url).searchParams.get('q') || '';
  return handle(query);
}
