// Possible duplicates: only one article per practice website per campaign goes to WordPress unless the team confirms
// otherwise, and the dashboard recommends which competing article to move forward with.
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import ts from 'typescript';

const read = (path) => readFileSync(new URL(`../${path}`, import.meta.url), 'utf8');
const workflow = (file) => JSON.parse(read(`n8n/${file}`));
const node = (wf, name) => {
  const found = wf.nodes.find((entry) => entry.name === name);
  assert.ok(found, name);
  return found;
};
const admin = read('worker/admin.ts');
const client = read('src/admin.ts');
const competingRules = [
  /site_active_articles AS/,
  /s\.status NOT IN \('DO_NOT_USE', 'REJECTED'\) AND NOT REGEXP_CONTAINS\(s\.status, r'FAILED'\)/,
  /!= 'work_item\.archived'/,
  /COALESCE\(h\.event_type, ''\) != 'work_item\.held'/,
  /r\.campaign_id = x\.campaign_id AND r\.site_key = x\.site_key AND r\.article_id != x\.article_id/,
  /a\.practice_id != 'practice_test_001'/,
  /event_type = 'article\.duplicate_cleared'/,
];

test('the WordPress sender refuses a possible duplicate unless the team cleared it', () => {
  const wf = workflow('15-publish-approved-article-to-wordpress.json');
  const sql = node(wf, 'Load Approved WordPress Article').parameters.sqlQuery;
  for (const rule of competingRules) assert.match(sql, rule);
  assert.match(sql, /\(NOT COALESCE\(SAFE_CAST\(@allow_republish AS BOOL\), FALSE\) AND COALESCE\(rv\.rival_count, 0\) > 0 AND dc\.article_id IS NULL\) AS duplicate_blocked/);
  const code = node(wf, 'Prepare WordPress Publication').parameters.jsCode;
  assert.match(code, /if \(String\(row\.duplicate_blocked\) === 'true'\) \{\n  throw new Error\('Possible duplicate/);
  assert.ok(code.indexOf('duplicate_blocked') < code.indexOf('No approved article'), 'checked before anything else');
});

test('possible duplicates are not auto-approved or retried after 24 hours', () => {
  const sql = node(workflow('21-auto-approve-expired-marketing-reviews.json'), 'Auto-Approve Expired Marketing Reviews').parameters.sqlQuery;
  for (const rule of competingRules) assert.match(sql, rule);
  assert.match(sql, /CREATE TEMP TABLE possible_duplicates AS/);
  assert.equal(sql.match(/NOT IN \(SELECT article_id FROM possible_duplicates\)/g).length, 2);
});

test('approving in the dashboard needs a "not a duplicate" confirmation when another article competes, and can resend an approved article', () => {
  const router = workflow('24-admin-command-router.json');
  const validate = node(router, 'Validate and Normalize Command').parameters.jsCode;
  assert.match(validate, /'DOCTOR_APPROVED', 'DOCTOR_AUTO_APPROVED', 'MARKETING_REVIEW', 'MARKETING_APPROVED'\]\.includes\(expectedStatus\)/);
  assert.match(validate, /const allowDuplicate = body\.allow_duplicate === true \? 'true' : 'false';/);
  const step = node(router, 'Record Audited Marketing Approval');
  const sql = step.parameters.sqlQuery;
  for (const rule of competingRules) assert.match(sql, rule);
  assert.match(sql, /ASSERT @allow_duplicate = 'true' OR NOT EXISTS \(/);
  assert.match(sql, /OR \(a\.status = 'MARKETING_APPROVED' AND a\.published_at IS NULL\)\)/);
  assert.match(sql, /'article\.duplicate_cleared'[\s\S]*WHERE @allow_duplicate = 'true';/);
  assert.ok(sql.indexOf('ASSERT @allow_duplicate') < sql.indexOf('BEGIN TRANSACTION'));
  assert.ok(step.parameters.options.queryParameters.namedParameters.some((param) => param.name === 'allow_duplicate'));
  // No message in BigQuery SQL may contain an unescaped apostrophe inside its quotes.
  assert.doesNotMatch(sql, /AS 'Possible duplicate[^']*'s /);
});

test('the dashboard flags possible duplicates, recommends one, and offers a filter', () => {
  assert.match(admin, /function siteRivalsSql/);
  for (const rule of competingRules) assert.match(admin, rule);
  assert.match(admin, /COALESCE\(sr\.rival_count, 0\) AS site_rival_count/);
  assert.match(admin, /COALESCE\(sh\.article_count, 0\) AS doctor_site_articles/);
  assert.match(admin, /JOIN site_article_rows h ON h\.campaign_id != c\.campaign_id AND h\.status = 'PUBLISHED'/);
  assert.match(client, /\['duplicates', 'Possible duplicates'/);
  assert.match(client, /function duplicateRecommendation/);
  assert.match(client, /has not had an article on this website yet/);
  assert.match(client, /words\(longer\) >= Math\.max\(1, words\(shorter\)\) \* 1\.25/);
  assert.match(client, /completed the interview first/);
  assert.match(client, /name="allow_duplicate" type="checkbox" required/);
  assert.match(client, /allow_duplicate: true/);
});

// The recommendation logic, run on sample work items (the function is copied out of the dashboard source).
test('the recommendation prefers a doctor new to the website, then a fuller interview, then the first to finish', () => {
  const start = client.indexOf('function siteKey(item: WorkItem)');
  const end = client.indexOf('// The article view\'s explanation of a possible duplicate');
  const source = ts.transpileModule(`type WorkItem = any;\n${client.slice(start, end)}`, { compilerOptions: { target: ts.ScriptTarget.ES2022 } }).outputText;
  const make = new Function('adminData', 'isHeld', `${source}; return { duplicateRecommendation, isPossibleDuplicate };`);
  const base = { campaign_id: 'c1', site_key: 'example-dental.com', status: 'MARKETING_REVIEW', article_id: 'a', archived: false };
  const run = (items) => make({ overview: { work_queue: items } }, (item) => Boolean(item.held) && !item.archived);
  const items = [
    { ...base, work_item_id: '1', article_id: 'a1', doctor_name: 'Dr. One', doctor_site_articles: 2, transcript_words: 1800, interview_completed_at: '2026-12-01T10:00:00Z' },
    { ...base, work_item_id: '2', article_id: 'a2', doctor_name: 'Dr. Two', doctor_site_articles: 0, transcript_words: 900, interview_completed_at: '2026-12-03T10:00:00Z' },
  ];
  let api = run(items);
  assert.equal(api.duplicateRecommendation(items[0]).item.doctor_name, 'Dr. Two');
  assert.match(api.duplicateRecommendation(items[0]).reason, /not had an article on this website/);
  assert.equal(api.isPossibleDuplicate(items[0]), true);

  const fresh = items.map((item) => ({ ...item, doctor_site_articles: 0 }));
  api = run(fresh);
  assert.equal(api.duplicateRecommendation(fresh[1]).item.doctor_name, 'Dr. One', 'clearly fuller interview');

  const similar = fresh.map((item) => ({ ...item, transcript_words: 1000 }));
  similar[1].interview_completed_at = '2026-11-30T10:00:00Z';
  api = run(similar);
  assert.equal(api.duplicateRecommendation(similar[0]).item.doctor_name, 'Dr. Two', 'first to finish');

  // An archived or held competitor no longer counts, and an article already on WordPress is the one to keep.
  api = run([similar[0], { ...similar[1], archived: true }]);
  assert.equal(api.duplicateRecommendation(similar[0]), null);
  assert.equal(api.isPossibleDuplicate(similar[0]), false);
  api = run([similar[0], { ...similar[1], held: true }]);
  assert.equal(api.isPossibleDuplicate(similar[0]), false);
  const published = { ...similar[0], status: 'PUBLISHED', work_item_id: '3', article_id: 'a3', doctor_name: 'Dr. Three' };
  api = run([...similar, published]);
  assert.equal(api.duplicateRecommendation(similar[0]).item.doctor_name, 'Dr. Three');
  assert.equal(api.isPossibleDuplicate(published), false);
  // Cleared by an administrator: no longer flagged.
  api = run([{ ...similar[0], duplicate_cleared: true }, similar[1]]);
  assert.equal(api.isPossibleDuplicate({ ...similar[0], duplicate_cleared: true }), false);
});
