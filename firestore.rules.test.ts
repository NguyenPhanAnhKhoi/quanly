import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';

const rulesPath = fs.existsSync(path.resolve('firestore.rules'))
  ? path.resolve('firestore.rules')
  : path.resolve('DRAFT_firestore.rules');

const rulesContent = fs.readFileSync(rulesPath, 'utf-8');
const blueprint = JSON.parse(fs.readFileSync(path.resolve('firebase-blueprint.json'), 'utf-8'));

test('Firestore rules enforce rules_version 2 and global default-deny', () => {
  assert.match(rulesContent, /rules_version\s*=\s*'2'/);
  assert.match(rulesContent, /match \/\{document=\*\*\}\s*\{\s*allow read, write: if false;/);
});

test('Every collection in firebase-blueprint.json has an explicit match block', () => {
  const expectedCollections = [
    'users/{userId}',
    'projects/{projectId}',
    'milestones/{milestoneId}',
    'tasks/{taskId}',
    'smartNotes/{noteId}',
    'noteAnalyses/{analysisId}',
    'documents/{docId}',
    'versions/{versionId}',
    'reports/{reportId}',
    'activities/{activityId}',
    'notifications/{notifId}',
    'aiConversations/{convId}',
  ];
  for (const col of expectedCollections) {
    assert.ok(
      rulesContent.includes(`match /${col}`),
      `Missing match block for /${col}`,
    );
  }
  assert.ok(Object.keys(blueprint.firestore).length >= 12);
});

test('Dirty Dozen security invariants are enforced in rules', () => {
  // 1 & 2: Verified email required for writes
  assert.match(rulesContent, /request\.auth\.token\.email_verified == true/);
  // 3: PII isolation on /users/{userId}
  assert.match(rulesContent, /match \/users\/\{userId\}[\s\S]*?allow list:\s*if false;/);
  assert.match(rulesContent, /match \/users\/\{userId\}[\s\S]*?request\.auth\.uid == userId/);
  // 4 & 5: Validation helpers wrap create and update & enforce hasOnly
  assert.ok(rulesContent.includes('data.keys().hasAll('));
  assert.ok(rulesContent.includes('data.keys().hasOnly('));
  assert.ok(rulesContent.includes('affectedKeys().hasOnly('));
  // 6: Path ID poisoning guard
  assert.match(rulesContent, /function isValidId\(id\)/);
  assert.match(rulesContent, /id\.matches\('\^\[a-zA-Z0-9_\\\\-\]\+\$'\)/);
  // 7 & 8: Master Gate & role check for project children
  assert.ok(rulesContent.includes('canWriteProject('));
  assert.ok(rulesContent.includes('isProjectAdminByData('));
  // 9 & 10: Immutability & server timestamp request.time
  assert.ok(rulesContent.includes('incoming().ownerId == existing().ownerId'));
  assert.ok(rulesContent.includes('incoming().createdAt == request.time'));
  assert.ok(rulesContent.includes('incoming().updatedAt == request.time'));
  // 11: Array & string size bounds
  assert.ok(rulesContent.includes('isBoundedStringList('));
  assert.ok(rulesContent.includes('rawContent.size() <= 50000'));
  // 12: Private document isolation
  assert.ok(rulesContent.includes("existing().accessLevel != 'private'"));
});
