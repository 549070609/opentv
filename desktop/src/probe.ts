import { Notification } from 'electron';
import { writeFileSync } from 'node:fs';

export function probe(report: string, profileName: string) {
  if (!Notification.isSupported()) return writeFileSync(report, 'unsupported');
  const n = new Notification({ title: 'OpenTV local test', body: profileName, silent: true });
  n.once('show', () => writeFileSync(report, 'shown'));
  n.once('failed', () => writeFileSync(report, 'failed'));
  n.show();
}
