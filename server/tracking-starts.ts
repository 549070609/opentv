// Bound bursts without sampling the pre-existing terminal cost and outcome events.
// Keep counters per tracker and event, never per user, project or execution ID.
export function createStartSampler() {
  let resetAt = 0;
  let attempts = 0;
  let sent = 0;
  return (now: number) => {
    if (now >= resetAt) {
      resetAt = now + 60_000;
      attempts = 0;
      sent = 0;
    }
    if (sent >= 120) return false;
    attempts++;
    if (attempts > 60 && attempts % 10 !== 0) return false;
    sent++;
    return true;
  };
}
