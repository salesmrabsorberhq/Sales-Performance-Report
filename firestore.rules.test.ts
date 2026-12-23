import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';

const blueprint = JSON.parse(fs.readFileSync(path.resolve('firebase-blueprint.json'), 'utf8'));
const rulesText = fs.readFileSync(path.resolve('DRAFT_firestore.rules'), 'utf8');

test('firestore rules include mandatory Eight Pillars guards and blueprint entity sync', () => {
  assert.match(rulesText, /rules_version\s*=\s*'2'/);
  assert.match(rulesText, /match \/\{document=\*\*\}\s*\{\s*allow read, write: if false;\s*\}/);
  assert.match(rulesText, /request\.auth\.token\.email_verified\s*==\s*true/);
  assert.match(rulesText, /function isValidId\(id\)/);
  assert.match(rulesText, /function isValidStaffDirectory\(data\)/);
  assert.match(rulesText, /function isValidStaffDashboardConfig\(data\)/);
  assert.match(rulesText, /function isValidAdminEntry\(data\)/);

  // Verify every blueprint entity required key set appears verbatim in rules
  const staffKeys = blueprint.entities.StaffDirectoryEntry.required;
  for (const k of staffKeys) {
    assert.ok(rulesText.includes(`'${k}'`), `StaffDirectoryEntry key '${k}' missing in rules`);
  }
  const configKeys = blueprint.entities.StaffDashboardConfig.required;
  for (const k of configKeys) {
    assert.ok(rulesText.includes(`'${k}'`), `StaffDashboardConfig key '${k}' missing in rules`);
  }

  // Dirty Dozen logic assertions (structural verification against rules clauses)
  assert.match(rulesText, /incoming\(\)\.role == 'staff'/, 'Prevents self-promotion to head_of_sales');
  assert.match(rulesText, /!\('allowedTabs' in incoming\(\)\)/, 'Prevents staff from setting allowedTabs on create');
  assert.match(rulesText, /existing\(\)\.email == authEmailLower\(\)/, 'Enforces PII isolation on read/list');
  assert.match(rulesText, /incoming\(\)\.createdAt == existing\(\)\.createdAt/, 'Locks createdAt immutability');
  assert.match(rulesText, /incoming\(\)\.updatedAt == request\.time/, 'Enforces server timestamp on update');
  assert.match(rulesText, /affectedKeys\(\)\.hasOnly\(/, 'Enforces action-based field allowlists');
  assert.ok(rulesText.includes("'allowedStaffTabs'"), 'Supports Owner configurable tab visibility');
  assert.ok(rulesText.includes("'lockSalesTargetToLoggedInStaff'"), 'Supports locking Sales Target personal view');
});
