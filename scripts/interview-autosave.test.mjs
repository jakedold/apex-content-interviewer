// Interviews are saved as the doctor goes (every 15 seconds and when the page closes), so closing the page without
// clicking End Interview does not lose them; End Interview still submits. The dashboard shows saved but unsubmitted
// interviews, and the History tab shows when interview links were opened and interviews started.
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';

const read = (path) => readFileSync(new URL(`../${path}`, import.meta.url), 'utf8');
const page = read('src/main.ts');
const worker = read('worker/index.ts');
const admin = read('worker/admin.ts');
const client = read('src/admin.ts');
const progress = JSON.parse(read('n8n/29-save-interview-progress.json'));
const starter = JSON.parse(read('n8n/04-start-voice-interview.json'));
const node = (wf, name) => {
  const found = wf.nodes.find((entry) => entry.name === name);
  assert.ok(found, name);
  return found;
};

test('the interview page saves every 15 seconds and when the page closes, and End Interview still submits', () => {
  assert.match(page, /const AUTOSAVE_INTERVAL_MS = 15_000;/);
  assert.match(page, /postJson\('\/api\/progress', \{ token: autosaveToken, transcript: text, started_at: interviewStartedAt \}\)/);
  assert.match(page, /text === lastSavedTranscript\) return false;/, 'only saves when the transcript changed');
  assert.match(page, /window\.addEventListener\('pagehide', saveProgressOnLeave\);/);
  assert.match(page, /document\.visibilityState === 'hidden'\) saveProgressOnLeave\(\)/);
  assert.match(page, /navigator\.sendBeacon\('\/api\/progress'/);
  assert.match(page, /keepalive: true/);
  assert.match(page, /if \(connected \|\| pendingCompletion\) \{\n    event\.preventDefault\(\);/, 'asks before leaving an unsubmitted interview');
  assert.match(page, /button\.textContent = 'End Interview';\n      startAutosave\(token, autosaveNote\);/);
  assert.match(page, /click End Interview to submit/);
  // End Interview submits through workflow 05, and "Try Saving Again" retries the same finished interview.
  assert.match(page, /if \(\(connected && liveSession\) \|\| pendingCompletion\) \{/);
  assert.match(page, /postJson<CompletionResponse>\('\/api\/complete', \{ \.\.\.pendingCompletion \}\)/);
  assert.match(page, /pendingCompletion = null;\n        autosaveToken = '';/);
  // It never ends the interview on its own.
  assert.doesNotMatch(page.slice(page.indexOf('function startAutosave'), page.indexOf('function stopAutosave')), /close\(\)|renderComplete|\/api\/complete/);
  assert.match(worker, /'\/api\/progress': '\/webhook\/aac\/interview\/progress'/);
});

// Runs the page's save logic with a fake browser: saves on the timer only when the transcript changed, and once on leaving.
test('saving skips unchanged transcripts and sends one last copy when the page is hidden', async () => {
  const start = page.indexOf('const AUTOSAVE_INTERVAL_MS');
  const end = page.indexOf("window.addEventListener('pagehide'");
  const ts = (await import('typescript')).default;
  const code = ts.transpileModule(page.slice(start, end), { compilerOptions: { target: ts.ScriptTarget.ES2022 } }).outputText;
  const posts = [];
  const beacons = [];
  let intervalFn = null;
  const env = {
    window: { setInterval: (fn) => { intervalFn = fn; return 1; }, clearInterval: () => undefined },
    navigator: { sendBeacon: (url, blob) => { beacons.push(url); return true; } },
    Blob: class { constructor(parts) { this.text = parts.join(''); } },
    fetch: async () => undefined,
    console,
  };
  const state = { transcript: '' };
  const make = new Function(...Object.keys(env), 'postJson', 'historyToTranscript', 'state',
    `let liveSession = { history: [] }; let interviewStartedAt = '2026-12-17T10:00:00Z';
     ${code}
     return { startAutosave, saveProgress, saveProgressOnLeave, stopAutosave };`);
  const api = make(...Object.values(env), async (url, body) => { posts.push(body.transcript); return { saved: true }; }, () => state.transcript, state);
  const note = { hidden: true, textContent: '' };
  api.startAutosave('token-1', note);
  assert.equal(note.hidden, false);
  assert.match(note.textContent, /saved automatically/);
  await api.saveProgress();
  assert.equal(posts.length, 0, 'nothing to save yet');
  state.transcript = 'Interviewer: Hello\n\nDoctor: Hi';
  await api.saveProgress();
  await api.saveProgress();
  assert.deepEqual(posts, ['Interviewer: Hello\n\nDoctor: Hi'], 'saved once, not again while unchanged');
  state.transcript += ' there, thanks for having me.';
  api.saveProgressOnLeave();
  api.saveProgressOnLeave();
  assert.equal(beacons.length, 1, 'one last copy when the page is hidden');
  assert.equal(typeof intervalFn, 'function');
});

test('workflow 29 records progress for a valid, unused link only, and never completes the interview', () => {
  assert.equal(progress.name, 'AAC - 29 - Save Interview Progress');
  assert.equal(node(progress, 'Receive Interview Progress').parameters.path, 'aac/interview/progress');
  const save = node(progress, 'Save Interview Progress');
  const sql = save.parameters.sqlQuery;
  assert.match(sql, /il\.used_at IS NULL/);
  assert.match(sql, /il\.expires_at > CURRENT_TIMESTAMP\(\)/);
  assert.match(sql, /CONCAT\('interview_', REPLACE\(il\.link_id, '-', ''\)\) AS interview_id/, 'same ID workflow 05 saves the finished interview under');
  assert.match(sql, /'interview\.progress_saved'/);
  assert.doesNotMatch(sql, /INTERVIEW_COMPLETED|UPDATE|MERGE/);
  assert.deepEqual(save.parameters.options.queryParameters.namedParameters.map((param) => param.name), ['token', 'transcript', 'started_at']);
  assert.equal(progress.settings.saveDataSuccessExecution, 'none', 'frequent saves do not crowd the execution list');
  assert.doesNotMatch(JSON.stringify(progress), /"credentials"/);
  assert.match(node(starter, 'Validate Interview Token').parameters.sqlQuery, /'interview\.started'/);
});

test('the dashboard shows unsubmitted interviews, offers to add them, and lists link opens and starts in History', () => {
  assert.match(admin, /unsubmitted_interviews AS \(/);
  assert.match(admin, /IF\(i\.interview_id IS NULL, ui\.words, NULL\) AS unsubmitted_words/);
  assert.match(admin, /AND event_type != 'interview\.progress_saved'/);
  assert.match(admin, /event_type IN \('interview\.link_validated', 'interview\.started'\)\n\s+AND JSON_VALUE\(payload, '\$\.campaign_id'\) = @campaign_id AND JSON_VALUE\(payload, '\$\.doctor_id'\) = @doctor_id/);
  assert.match(admin, /AS saved_progress/);
  assert.match(client, /Interview not submitted: /);
  assert.match(client, /\|\| Boolean\(item\.unsubmitted_words\)\)\]/);
  assert.match(client, /'interview\.link_validated': 'Interview link opened', 'interview\.started': 'Interview started'/);
  assert.match(client, /function savedProgressPanel/);
  assert.match(client, /id="admin-use-saved-interview"/);
  assert.match(client, /detail\.events\.map\(\(event\) => detailEventRow\(event, detail\.topics\)\)/);
});

test('event rows written with QUALIFY type the empty execution ID as text (BigQuery rejects an untyped NULL there)', async () => {
  const { readdirSync } = await import('node:fs');
  for (const file of readdirSync(new URL('../n8n/', import.meta.url)).filter((name) => name.endsWith('.json'))) {
    const wf = JSON.parse(read(`n8n/${file}`));
    for (const step of wf.nodes) {
      const sql = String(step.parameters?.sqlQuery ?? '');
      for (const match of sql.matchAll(/INSERT INTO `[^`]*workflow_events`\s*\([^)]*\)\s*SELECT([\s\S]*?)(?:;|$)/g)) {
        if (/QUALIFY/.test(match[1])) assert.doesNotMatch(match[1], /,\s*NULL\s*,/, `${file}: ${step.name}`);
      }
    }
  }
  assert.match(page, /Something went wrong on our end/);
});
