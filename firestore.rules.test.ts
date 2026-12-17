import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';

const rulesPath = path.resolve(process.cwd(), 'firestore.rules');
const draftPath = path.resolve(process.cwd(), 'DRAFT_firestore.rules');
const activeRulesPath = fs.existsSync(rulesPath) ? rulesPath : draftPath;
const rulesText = fs.readFileSync(activeRulesPath, 'utf8');
const blueprint = JSON.parse(fs.readFileSync(path.resolve(process.cwd(), 'firebase-blueprint.json'), 'utf8'));

test('rules declare rules_version 2 and global default-deny catch-all first', () => {
  assert.match(rulesText, /rules_version\s*=\s*'2';/);
  const catchAllIdx = rulesText.indexOf('match /{document=**}');
  const usersIdx = rulesText.indexOf('match /users/{userId}');
  assert.ok(catchAllIdx !== -1 && usersIdx !== -1 && catchAllIdx < usersIdx);
});

test('every collection in firebase-blueprint.json has an explicit match block', () => {
  const paths = Object.keys(blueprint.firestore);
  assert.ok(paths.length >= 6);
  for (const colPath of paths) {
    const segment = colPath.split('/').slice(-2).join('/');
    assert.ok(rulesText.includes(segment), `Missing match block for ${colPath}`);
  }
});

test('no blanket allow list or unverified writes exist', () => {
  assert.equal(/allow\s+list\s*:\s*if\s*isSignedIn\(\)\s*;/.test(rulesText), false);
  assert.equal(/allow\s+read\s*:\s*if\s*true/.test(rulesText), false);
  assert.equal(/allow\s+write\s*:\s*if\s*true/.test(rulesText), false);
  assert.ok(rulesText.includes('email_verified == true'));
});

test('terminal checkpoint state ARCHIVED is locked from updates', () => {
  assert.ok(rulesText.includes("existing().status != 'ARCHIVED'"));
});
