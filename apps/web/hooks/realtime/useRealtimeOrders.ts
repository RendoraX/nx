// hooks/realtime/useRealtimeOrders.ts
//
// Combines React Query polling (for initial data + fallback) with SSE real-time updates.
// When an SSE event arrives, it merges the new/updated order into the cached order list
// and invalidates the query so the next background refetch stays consistent.

import { useCallback } from 'react';
import { useQueryClient } from '@tanstack/react-query';
import { useOrderSSE, OrderEvent } from './useOrderSSE';

interface UseRealtimeOrdersOptions {
  /** Whether the user is an admin/delivery agent (subscribes to all orders)
   *  vs a regular customer (only their own orders via the same SSE connection). */
  enabled?: boolean;
  /** Called when a new order arrives — useful for showing a toast/notification */
  onNewOrder?: (order: OrderEvent) => void;
  /** Called when an order is updated */
  onOrderUpdated?: (order: OrderEvent) => void;
}

export function useRealtimeOrders({
  enabled = true,
  onNewOrder,
  onOrderUpdated,
}: UseRealtimeOrdersOptions = {}) {
  const queryClient = useQueryClient();

  const handleOrderEvent = useCallback(
    (order: OrderEvent, eventType: 'new_order' | 'order_updated') => {
      // Merge the incoming order event into the cached orders list
      queryClient.setQueryData<any[]>(
        ['orders'],
        (prev) => {
          const list = Array.isArray(prev) ? prev : [];
          const idx = list.findIndex((o) => o.id === order.id);

          if (eventType === 'new_order') {
            if (idx >= 0) return list; // already present — no-op
            // Prepend the new order so it appears at the top
            return [order, ...list];
          }

          if (eventType === 'order_updated') {
            if (idx < 0) return list; // not in list — no-op
            // Replace with updated data, preserving any fields not in the SSE payload
            const updated = [...list];
            updated[idx] = { ...list[idx], ...order };
            return updated;
          }

          return list;
        }
      );

      // Also invalidate so a background refetch picks up canonical server data
      queryClient.invalidateQueries({ queryKey: ['orders'] });

      // Notify consumers
      if (eventType === 'new_order') {
        onNewOrder?.(order);
      } else {
        onOrderUpdated?.(order);
      }
    },
    [queryClient, onNewOrder, onOrderUpdated]
  );

  const sseState = useOrderSSE({
    onOrderEvent: handleOrderEvent,
    enabled,
  });

  return sseState;
}
