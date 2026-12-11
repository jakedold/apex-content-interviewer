import assert from 'node:assert/strict';
import fs from 'node:fs';
import test from 'node:test';

const read = (file) => fs.readFileSync(new URL(`../${file}`, import.meta.url), 'utf8');
const workflow = JSON.parse(read('n8n/27-create-practice-articles.json'));
const router = JSON.parse(read('n8n/24-admin-command-router.json'));
const admin = read('worker/admin.ts');
const worker = read('worker/index.ts');
const client = read('src/admin.ts');
const node = (flow, name) => flow.nodes.find((entry) => entry.name === name);
const masterPrompt = read('prompts/article-generation-master-prompt.md');
const practicePrompt = read('prompts/practice-article-prompt.md');

const runPrepare = (rows) => {
  const $ = () => ({ first: () => ({ json: { campaign_id: 'c1', actor_email: 'admin@apexdp.com' } }) });
  const $input = { all: () => rows.map((json) => ({ json })) };
  return new Function('$', '$input', node(workflow, 'Prepare Practice Article Requests').parameters.jsCode)($, $input).map((item) => item.json);
};
const sourceArticle = '<!-- SEO_TITLE: x -->\n<h1>Why brush</h1>\n<!-- AAC_AUTHOR_BYLINE_START -->\n<p><strong>By Paul Shadid Jr, DDS</strong></p>\n<!-- AAC_AUTHOR_BYLINE_END -->\n<p>Dr. Shadid sees &amp; treats.</p>\n<!-- AAC_AUTHOR_BIO_START --><h2>About Dr. Paul Shadid Jr</h2><p>Bio text.</p><!-- AAC_AUTHOR_BIO_END -->';
const rows = [
  { topic_id: 't1', topic_title: 'Brushing', campaign_id: 'c1', campaign_name: 'January', campaign_month: '2027-01-01',
    sources_json: JSON.stringify([{ article_id: 'a1', status: 'DOCTOR_APPROVED', doctor_name: 'Paul Shadid Jr', article_html: sourceArticle }]) },
  { topic_id: 't2', topic_title: 'Flossing', campaign_id: 'c1', campaign_name: 'January', campaign_month: '2027-01-01', sources_json: '[]' },
];
const goodArticle = '<!-- SEO_TITLE: Why brush twice -->\n<h1>Why Does Brushing After Breakfast Matter?</h1>\n<p>At [hh_short name="practice_name"] in [hh_short name="practice_city_and_state"], we help.</p>\n<section class="aac-article-faq">\n<h3>Q1</h3><p>a</p><h3>Q2</h3><p>b</p><h3>Q3</h3><p>c</p><h3>Q4</h3><p>Call [hh_short name="practice_phone_number"].</p>\n</section>';
const openAiResponse = (html) => ({ id: 'resp_1', status: 'completed', output: [{ type: 'message', content: [{ type: 'output_text', text: JSON.stringify({
  article_html: html, review_document_markdown: 'Review notes. '.repeat(40),
  metadata: { h1: 'Why Does Brushing After Breakfast Matter?', seo_title: 'Why brush twice', slug: 'brushing', meta_description: 'd', primary_search_intent: 'e', focus_keyphrase: 'f', word_count: 900 },
}) }] }] });
const runCheck = (response, context) => new Function('$json', '$', node(workflow, 'Check Practice Article').parameters.jsCode)(response, () => ({ item: { json: context } })).json;

test('workflow 27 uses the article master prompt plus the practice article instructions, kept in sync with prompts/', () => {
  const [first] = runPrepare(rows);
  assert.equal(first.openai_body.instructions, `${masterPrompt}\n\n${practicePrompt}`);
  assert.equal(first.openai_body.model, node(JSON.parse(read('n8n/06-generate-article.json')), 'Prepare Article Generation Request').parameters.jsCode.match(/model: '([^']+)'/)[1], 'same model as first drafts');
  assert.deepEqual(first.openai_body.text.format.schema.required, ['article_html', 'review_document_markdown', 'metadata'], 'no author bio is requested');
  assert.match(practicePrompt, /Never write as one doctor/);
  assert.match(practicePrompt, /Do not write a byline/);
  assert.match(practicePrompt, /Write every sentence in your own words/);
  assert.match(practicePrompt, /Make no claim that could be false for some practices/);
});

test('source articles reach the writer without bylines, bios, or doctor names; a topic with none is still written', () => {
  const [first, second] = runPrepare(rows);
  assert.equal(first.source_count, 1);
  assert.match(first.openai_body.input, /--- Source article 1 ---/);
  assert.doesNotMatch(first.openai_body.input, /Shadid|Bio text|AAC_AUTHOR/);
  assert.match(first.openai_body.input, /the dentist sees & treats/);
  assert.deepEqual(first.blocked_names, ['Paul Shadid', 'Dr. Shadid', 'Dr Shadid']);
  assert.equal(second.source_count, 0);
  assert.match(second.openai_body.input, /No source articles/);
});

test('a finished article is checked before it is saved; problems are saved as a failed attempt with the reason', () => {
  const [context] = runPrepare(rows);
  const ok = runCheck(openAiResponse(goodArticle), context);
  assert.equal(ok.ok, 'true');
  const saved = JSON.parse(ok.payload_json);
  assert.equal(saved.article_html, goodArticle);
  assert.equal(saved.source_count, 1);
  const bad = goodArticle
    .replace('we help', 'Dr. Shadid helps. <p><strong>By Someone</strong></p> [sc name="doctor_01"][/sc]')
    .replace('<h3>Q4</h3>', '')
    .replace('<h1>Why', '<h1>[hh_short name="practice_name"] Why');
  const failed = runCheck(openAiResponse(bad), context);
  assert.equal(failed.ok, 'false');
  const reason = JSON.parse(failed.payload_json).error;
  for (const expected of [/byline or a doctor bio/, /exactly 4 questions/, /not allowed/, /names a source doctor/, /website field is in the H1/]) assert.match(reason, expected);
  assert.match(JSON.parse(runCheck({ error: { message: 'rate limit' } }, context).payload_json).error, /could not finish: rate limit/);
  assert.equal(node(workflow, 'Write Practice Article').onError, 'continueRegularOutput', 'one failed topic does not stop the others');
});

test('workflow 27 reads only this campaign, skips test-practice and stopped drafts, and saves results as workflow events', () => {
  const load = node(workflow, 'Load Topics and Source Articles').parameters.sqlQuery;
  assert.match(load, /WHERE t\.campaign_id = @campaign_id AND t\.active = TRUE/);
  assert.match(load, /COALESCE\(d\.practice_id, ''\) != 'practice_test_001'/);
  assert.match(load, /NOT IN \('DO_NOT_USE', 'GENERATION_FAILED', 'ARTICLE_GENERATION_FAILED', 'REJECTED'\)/);
  assert.match(load, /JSON_VALUE\(v\.content, '\$\.article_html'\)/);
  const save = node(workflow, 'Save Practice Article').parameters.sqlQuery;
  assert.match(save, /IF\(@ok = 'true', 'practice_article\.generated', 'practice_article\.failed'\)/);
  assert.match(save, /CONCAT\(@campaign_id, ':', @topic_id\)/);
  assert.doesNotMatch(JSON.stringify(workflow), /wp\/v2|wordpress_base_url|send-doctor-message/i, 'nothing is published or emailed');
  for (const entry of workflow.nodes) assert.equal(entry.credentials, undefined, `${entry.name} has no credential binding`);
});

test('the router records the request, answers the dashboard, then starts workflow 27 in the background', () => {
  const normalizer = node(router, 'Validate and Normalize Command').parameters.jsCode;
  const command = new Function('$json', normalizer)({ body: { action: 'create_practice_articles', actor_email: 'admin@apexdp.com', idempotency_key: 'test_idempotency_key_0008', campaign_id: 'c1' } })[0].json;
  assert.equal(command.campaign_id, 'c1');
  const rules = node(router, 'Route Narrow Command').parameters.rules.values;
  const index = rules.findIndex((rule) => rule.outputKey === 'create_practice_articles');
  assert.equal(router.connections['Route Narrow Command'].main[index][0].node, 'Record Practice Article Request');
  assert.deepEqual(router.connections['Record Practice Article Request'].main[0].map((c) => c.node), ['Return Practice Article Request']);
  assert.deepEqual(router.connections['Return Practice Article Request'].main[0].map((c) => c.node), ['Start Practice Articles']);
  assert.equal(router.connections['Start Practice Articles'], undefined);
  const start = node(router, 'Start Practice Articles');
  assert.equal(start.parameters.options.waitForSubWorkflow, false);
  assert.equal(start.parameters.workflowId.cachedResultName, 'AAC - 27 - Create Practice Articles');
  const sql = node(router, 'Record Practice Article Request').parameters.sqlQuery;
  assert.match(sql, /'practice_articles\.requested'/);
  assert.match(sql, /INTERVAL 20 MINUTE/, 'a second click while writing is refused');
  assert.match(sql, /preview-only campaign/);
  assert.equal(node(router, 'Record Practice Article Request').retryOnFail, true);
});

test('the dashboard lists practice articles, assigns practices to topics in turn, and offers downloads', () => {
  assert.match(admin, /'create_practice_articles'/);
  assert.match(worker, /\/practice-articles\$/);
  assert.match(worker, /request\.method !== 'GET'/);
  assert.match(admin, /practice_id != 'practice_test_001'/);
  assert.match(admin, /AS participating|participating AS/);
  assert.match(admin, /r'\\\\S\+'\)\) >= 300/, 'a practice takes part with a 300+ word interview');
  assert.match(admin, /topics\[index % topics\.length\]\.topic_id/, 'practices are assigned to topics in turn');
  assert.match(client, /data-practice-articles=/);
  assert.match(client, /action: 'create_practice_articles'/);
  assert.match(client, /Download practice list \(CSV\)/);
  assert.match(client, /HTML to paste into WordPress/);
  assert.match(client, /Nothing is published or emailed from here/);
});
