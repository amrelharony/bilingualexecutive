// Exit 0 means "ignore" on Vercel. Compare the last successful deployment,
// not just the last commit. Missing history and manual redeploys must build.
import {execFileSync} from 'node:child_process';
const base = process.env.VERCEL_GIT_PREVIOUS_SHA;
process.exitCode = 1;
if (/^[a-f0-9]{40}$/i.test(base || '')) {
  try {
    const files = execFileSync('git', [
      'diff', '--name-only', '--no-renames', '-z', base, 'HEAD', '--'
    ], {encoding: 'utf8', stdio: ['ignore','pipe','ignore']}).split('\0').filter(Boolean);
    const tooling = /^(?:\.github\/|\.claude\/|\.cursor\/|docs\/|design-system\/|README\.md$|scripts\/test-[^/]+\.(?:mjs|cjs|sql)$)/;
    if (files.length && files.every(file => file !== 'docs/amr-scenes.html' && tooling.test(file))) {
      console.log('Only development files changed.');
      process.exitCode = 0;
    }
  } catch { console.log('No reliable comparison, proceeding with build.'); }
}
