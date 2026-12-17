import { execFileSync } from 'node:child_process';
import { join } from 'node:path';

export function buildWindowsTools(directory) {
  execFileSync('gcc', ['-m64', '-O2', '-s', '-shared', '-static-libgcc', '-Werror=implicit-function-declaration',
    join(import.meta.dirname, '../native/windows-tools.c'), '-ladvapi32',
    '-o', join(directory, 'desktop-tools.dll')], { windowsHide: true });
}
