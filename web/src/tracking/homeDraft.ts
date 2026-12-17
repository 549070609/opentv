import { createTrackingEntryId } from './tracert';

// Match the composer’s in-memory account/workspace slots. Never emit the scope or text.
export function createHomeDraftTracking() {
  const drafts = new Map<string, string>();
  return {
    edit(scope: string, value: string) {
      if (!value.trim()) {
        drafts.delete(scope);
        return;
      }
      if (drafts.has(scope)) return;
      const id = createTrackingEntryId();
      drafts.set(scope, id);
      return id;
    },
    id: (scope: string) => drafts.get(scope) ?? createTrackingEntryId(),
    reset: (scope: string) => drafts.delete(scope),
  };
}
