// hooks/realtime/useOrderSSE.ts
//
// Subscribes to a Server-Sent Events (SSE) stream from the backend for real-time
// order notifications.  The hook handles:
//   • Authentication (cookies forwarded automatically via withCredentials=true equivalent)
//   • Auto-reconnect with exponential back-off (max 30 s)
//   • Deduplication of incoming order events by order ID
//   • Clean teardown on component unmount
//
// Backend SSE endpoint: GET /api/orders/events
// Expected event format (JSON payload):
//   { type: 'new_order' | 'order_updated' | 'connected', order?: OrderEvent }
//
// If the backend does not yet support SSE, the hook simply retries in the
// background and no errors are surfaced to the UI.

import { useEffect, useRef, useCallback, useState } from 'react';

export interface OrderEvent {
  id: string;
  status: string;
  type?: string;
  totalAmount?: number | string;
  createdAt?: string;
  customerName?: string;
  itemCount?: number;
}

interface UseOrderSSEOptions {
  /** Callback fired when a new order arrives or an order is updated. */
  onOrderEvent?: (event: OrderEvent, eventType: 'new_order' | 'order_updated') => void;
  /** Whether to subscribe (default: true) */
  enabled?: boolean;
  /** Backend base URL — defaults to NEXT_PUBLIC_BACKEND_URL */
  baseUrl?: string;
}

interface UseOrderSSEResult {
  isConnected: boolean;
  connectionError: string | null;
  lastEventAt: Date | null;
}

const BASE_URL = process.env.NEXT_PUBLIC_BACKEND_URL || 'http://localhost:4000';
// Use the local Next.js proxy route (/api/orders/events) so the connection is
// same-origin and cookies are forwarded automatically without CORS issues.
// Falls back to direct backend URL if running outside Next.js (e.g., Storybook).
const SSE_ENDPOINT = typeof window !== 'undefined'
  ? '/api/orders/events'
  : `${BASE_URL}/api/orders/events`;

// Max reconnect delay in ms
const MAX_RECONNECT_DELAY = 30_000;
const INITIAL_RECONNECT_DELAY = 2_000;

export function useOrderSSE({
  onOrderEvent,
  enabled = true,
  baseUrl,
}: UseOrderSSEOptions = {}): UseOrderSSEResult {
  const [isConnected, setIsConnected]           = useState(false);
  const [connectionError, setConnectionError]   = useState<string | null>(null);
  const [lastEventAt, setLastEventAt]           = useState<Date | null>(null);

  const eventSourceRef   = useRef<EventSource | null>(null);
  const reconnectTimer   = useRef<ReturnType<typeof setTimeout> | null>(null);
  const reconnectDelay   = useRef(INITIAL_RECONNECT_DELAY);
  const seenOrderIds     = useRef<Set<string>>(new Set());
  const isMountedRef     = useRef(true);
  const onOrderEventRef  = useRef(onOrderEvent);
  onOrderEventRef.current = onOrderEvent;

  const endpoint =
    typeof window !== 'undefined'
      ? '/api/orders/events'
      : `${baseUrl ?? BASE_URL}/api/orders/events`;

  const clearReconnect = useCallback(() => {
    if (reconnectTimer.current) {
      clearTimeout(reconnectTimer.current);
      reconnectTimer.current = null;
    }
  }, []);

  const connect = useCallback(() => {
    if (!isMountedRef.current || !enabled) return;

    // Close any existing connection first
    if (eventSourceRef.current) {
      eventSourceRef.current.close();
      eventSourceRef.current = null;
    }

    try {
      // EventSource automatically sends cookies (same-origin / with credentials when server allows)
      const es = new EventSource(endpoint, { withCredentials: true });
      eventSourceRef.current = es;

      es.onopen = () => {
        if (!isMountedRef.current) return;
        setIsConnected(true);
        setConnectionError(null);
        // Reset backoff on successful connection
        reconnectDelay.current = INITIAL_RECONNECT_DELAY;
      };

      // Handle typed events from the server
      const handleOrderPayload = (data: string, eventType: 'new_order' | 'order_updated') => {
        if (!isMountedRef.current) return;
        try {
          const payload = JSON.parse(data) as { order?: OrderEvent };
          const order = payload.order;
          if (!order?.id) return;

          // Deduplication — same order ID arriving twice within this session is ignored
          const dedupKey = `${eventType}:${order.id}`;
          if (seenOrderIds.current.has(dedupKey)) return;
          seenOrderIds.current.add(dedupKey);

          setLastEventAt(new Date());
          onOrderEventRef.current?.(order, eventType);
        } catch {
          // Malformed JSON — silently ignore
        }
      };

      es.addEventListener('new_order', (e: MessageEvent) => {
        handleOrderPayload(e.data, 'new_order');
      });

      es.addEventListener('order_updated', (e: MessageEvent) => {
        handleOrderPayload(e.data, 'order_updated');
      });

      es.addEventListener('connected', () => {
        if (!isMountedRef.current) return;
        setIsConnected(true);
      });

      es.onerror = (_e) => {
        if (!isMountedRef.current) return;
        setIsConnected(false);
        es.close();
        eventSourceRef.current = null;

        // Schedule reconnect with exponential back-off
        clearReconnect();
        reconnectTimer.current = setTimeout(() => {
          if (isMountedRef.current) {
            reconnectDelay.current = Math.min(reconnectDelay.current * 2, MAX_RECONNECT_DELAY);
            connect();
          }
        }, reconnectDelay.current);
      };
    } catch (err: any) {
      // EventSource constructor can throw if URL is malformed
      setConnectionError(err?.message ?? 'SSE connection failed');
      setIsConnected(false);
    }
  }, [endpoint, enabled, clearReconnect]);

  useEffect(() => {
    isMountedRef.current = true;
    if (enabled) {
      connect();
    }
    return () => {
      isMountedRef.current = false;
      clearReconnect();
      eventSourceRef.current?.close();
      eventSourceRef.current = null;
      setIsConnected(false);
    };
  }, [connect, enabled, clearReconnect]);

  return { isConnected, connectionError, lastEventAt };
}
