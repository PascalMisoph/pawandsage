import test from 'node:test';
import { validateLocalRedirects } from '../scripts/verify-redirects.mjs';

test('approved permanent redirects have unique sources, no chains and built targets and anchors', (t) => {
  const redirects = validateLocalRedirects();
  t.diagnostic(`${redirects.length} redirects (25 Sprint 1, 1 legacy, 45 Wave 2, 29 Wave 3)`);
});
