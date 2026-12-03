import assert from 'node:assert/strict';
import { activeTab, canonicalRoute, navItems, productAliases, titles } from '../routes.ts';

const tabs = navItems.map(([id]) => id);
assert.deepEqual(tabs, ['closet','home','wear']);
const standalone = ['design-studio','home-interactions','menu-study'];
const reviewed = new Set([...Object.keys(titles), ...Object.keys(productAliases), ...standalone, 'calendar','analytics','space']);
for (const id of reviewed) {
  const target = canonicalRoute(id);
  assert.equal(canonicalRoute(target), target);
  if (!standalone.includes(target)) assert.ok([...tabs,'account'].includes(activeTab(target)), id + ' has no parent tab');
}
for (const [id, target] of Object.entries(productAliases)) {
  assert.equal(canonicalRoute(id), target);
  assert.equal(canonicalRoute(id, true), id);
}
for (const [old, target] of [['tools','home'], ['colors','palette'], ['recognition','register'], ['connections','privacy'], ['calendar','wear'], ['space','closet']]) {
  assert.equal(canonicalRoute(old), target);
}
assert.equal(activeTab('color-analysis'), 'closet');
assert.equal(activeTab('model'), 'account');
assert.equal(activeTab('saved'), 'wear');
assert.equal(activeTab('fitting'), 'home');
assert.equal(canonicalRoute('constructor'), 'constructor');
console.log('PASS', reviewed.size, 'route identifiers,', productAliases && Object.keys(productAliases).length, 'product aliases, three tabs and profile.');
