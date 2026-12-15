import type { AppEvent, AppEventType } from '../shared/types.ts';

export type EventListener = (event: AppEvent) => void;

export class EventBus {
  private listeners: Set<EventListener> = new Set();

  subscribe(listener: EventListener): () => void {
    this.listeners.add(listener);
    return () => {
      this.listeners.delete(listener);
    };
  }

  emit(
    event: Omit<AppEvent, 'timestamp'> & { timestamp?: string },
  ): AppEvent {
    const fullEvent: AppEvent = {
      ...event,
      timestamp: event.timestamp ?? new Date().toISOString(),
    };
    for (const listener of this.listeners) {
      try {
        listener(fullEvent);
      } catch {
        // Ignore individual subscriber delivery errors so other listeners continue receiving events.
      }
    }
    return fullEvent;
  }

  emitType(
    type: AppEventType,
    fields: Omit<AppEvent, 'type' | 'timestamp'> = {},
  ): AppEvent {
    return this.emit({ type, ...fields });
  }

  get subscriberCount(): number {
    return this.listeners.size;
  }
}

export const eventBus = new EventBus();

export function emitEvent(
  event: Omit<AppEvent, 'timestamp'> & { timestamp?: string },
): AppEvent {
  return eventBus.emit(event);
}
