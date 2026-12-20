// app/api/orders/events/route.ts
//
// Next.js App Router API route that proxies the backend SSE stream to the client.
// This allows the frontend to connect to /api/orders/events on the same origin,
// and the backend session cookie is forwarded automatically (same-site).
//
// If the backend does not have an SSE endpoint yet, this route can also be
// extended to serve events from an in-memory pub/sub (e.g. for development).

import { NextRequest } from 'next/server';

const BACKEND_URL = process.env.NEXT_PUBLIC_BACKEND_URL || 'http://localhost:4000';
const SSE_UPSTREAM = `${BACKEND_URL}/api/orders/events`;

export const dynamic = 'force-dynamic';
export const runtime = 'nodejs';

export async function GET(req: NextRequest) {
  // Forward the cookie header so the backend can authenticate the SSE connection
  const cookieHeader = req.headers.get('cookie') ?? '';

  let upstreamResponse: Response;
  try {
    upstreamResponse = await fetch(SSE_UPSTREAM, {
      headers: {
        Accept: 'text/event-stream',
        Cookie: cookieHeader,
        // Tell the upstream we're a proxy
        'X-Forwarded-For': req.headers.get('x-forwarded-for') ?? '127.0.0.1',
      },
      // Don't cache the upstream response
      cache: 'no-store',
    });
  } catch {
    // Backend is unreachable — return a minimal SSE stream that sends a 'disconnected' event
    // so the client knows to retry later instead of getting a network error.
    const keepAlive = new ReadableStream({
      start(controller) {
        const enc = new TextEncoder();
        // Send one comment to establish the stream, then close
        controller.enqueue(enc.encode(': backend unreachable\n\n'));
        controller.close();
      },
    });
    return new Response(keepAlive, {
      headers: {
        'Content-Type': 'text/event-stream',
        'Cache-Control': 'no-cache',
        Connection: 'keep-alive',
      },
    });
  }

  if (!upstreamResponse.ok || !upstreamResponse.body) {
    return new Response(': upstream error\n\n', {
      headers: {
        'Content-Type': 'text/event-stream',
        'Cache-Control': 'no-cache',
        Connection: 'keep-alive',
      },
    });
  }

  // Pipe the upstream response body directly to the client
  return new Response(upstreamResponse.body, {
    headers: {
      'Content-Type': 'text/event-stream',
      'Cache-Control': 'no-cache',
      Connection: 'keep-alive',
      // Allow the response to stay open
      'X-Accel-Buffering': 'no',
    },
  });
}
