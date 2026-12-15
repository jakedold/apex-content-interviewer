import assert from 'node:assert/strict';
import fs from 'node:fs';
import test from 'node:test';

const read = (path) => fs.readFileSync(path, 'utf8');
const admin = read('worker/admin.ts');
const worker = read('worker/index.ts');
const client = read('src/admin.ts');
const router = JSON.parse(read('n8n/24-admin-command-router.json'));
const publisher = JSON.parse(read('n8n/15-publish-approved-article-to-wordpress.json'));
const practicePublisher = JSON.parse(read('n8n/28-publish-practice-article-to-wordpress.json'));
const sql = (workflow, name) => {
  const node = workflow.nodes.find((entry) => entry.name === name);
  assert.ok(node, name);
  return node.parameters.sqlQuery ?? node.parameters.jsCode;
};
const siteKeyPattern = /COALESCE\(NULLIF\(REGEXP_EXTRACT\(LOWER\(TRIM\((\w+)\.website_domain\)\), r'\^\(\?:https\?:\/\/\)\?\(\?:www\\\.\)\?\(\[\^\/\?#:\]\+\)'\), ''\), \1\.practice_id\)/;

test('locations that share a website count as one practice wherever one article per practice applies', () => {
  // The same pattern, read as a JavaScript regular expression, groups the domains the way BigQuery will.
  const key = (domain) => (/^(?:https?:\/\/)?(?:www\.)?([^/?#:]+)/.exec(domain.trim().toLowerCase()) || [])[1];
  assert.equal(key('https://www.hillwooddental.com/'), 'hillwooddental.com');
  assert.equal(key('hillwooddental.com/magnolia'), 'hillwooddental.com');
  assert.equal(key('HTTP://HillwoodDental.com'), 'hillwooddental.com');
  assert.notEqual(key('https://alpinedental.com'), key('https://hillwooddental.com'));

  const checks = [
    [JSON.parse(read('n8n/06-generate-article.json')), 'Load Next Completed Interview'],
    [JSON.parse(read('n8n/06-generate-article.json')), 'Find Colleagues to Notify'],
    [JSON.parse(read('n8n/03-validate-interview-link.json')), 'Validate Token and Load Interview Context'],
    [JSON.parse(read('n8n/02-dispatch-campaign-invitations.json')), 'Create three topic links'],
    [JSON.parse(read('n8n/26-interview-reminders.json')), 'Prepare Interview Reminders'],
    [router, 'Create Links for Export'],
  ];
  for (const [workflow, name] of checks) assert.match(sql(workflow, name), siteKeyPattern, name);
  assert.match(sql(JSON.parse(read('n8n/06-generate-article.json')), 'Find Colleagues to Notify'), /p0\.practice_id = @practice_id/);
  assert.match(admin, /function siteKeySql/);
  assert.match(admin, /site_key NOT IN \(SELECT site_key FROM participating\)/);
  assert.match(client, /entry\.site_key \|\| entry\.practice_name/);
});

test('workflow 28 publishes a practice article with workflow 15\'s steps, without a doctor bio, and records it', () => {
  assert.equal(practicePublisher.name, 'AAC - 28 - Publish Practice Article to WordPress');
  const names = practicePublisher.nodes.map((node) => node.name);
  for (const shared of ['Download Featured Image', 'Upload Featured Image to WordPress', 'Set Featured Image and Prepare Post', 'Find Existing WordPress Post', 'Publish WordPress Post', 'Find Blog Category', 'Find Scheduling Popup']) {
    assert.ok(names.includes(shared), shared);
    assert.deepEqual(practicePublisher.nodes.find((node) => node.name === shared).parameters, publisher.nodes.find((node) => node.name === shared).parameters, `${shared} matches workflow 15`);
  }
  for (const node of practicePublisher.nodes) assert.equal(node.credentials, undefined, `${node.name} has no credential binding`);
  const ids = new Set(publisher.nodes.map((node) => node.id));
  for (const node of practicePublisher.nodes) assert.ok(!ids.has(node.id), `${node.name} has its own id`);

  const load = sql(practicePublisher, 'Load Approved Practice Article');
  assert.match(load, /'practice_article\.generated'/);
  assert.match(load, /JOIN approved ON approved\.approved_at >= generated\.event_timestamp/, 'only an approved version is sent');
  assert.match(load, /p\.practice_id != 'practice_test_001'/);
  assert.match(load, /'VERIFIED'/);
  assert.match(load, /'true' AS practice_article/);

  // The prepare step drops the bio card for a practice article and keeps it for doctor articles.
  const prepare = sql(practicePublisher, 'Prepare WordPress Publication');
  const pkg = { article_html: '<!-- SEO -->\n<h1>Title</h1><p>Body</p><!-- AAC_AUTHOR_BIO_START --><section class="aac-author-bio">x</section><!-- AAC_AUTHOR_BIO_END -->', metadata: { h1: 'Title', slug: 'title', meta_description: 'Description' } };
  const row = { article_id: 'practice:c1:t1:p1', practice_id: 'p1', campaign_id: 'c1', topic_id: 't1', publisher_type: 'WORDPRESS',
    publisher_config_reference: JSON.stringify({ credential_name: 'wp', wordpress_base_url: 'https://apexparent.hostmanpowered.com/dfw-09', mapping_status: 'VERIFIED' }),
    website_domain: 'https://www.example-dental.org', publication_package_json: JSON.stringify(pkg),
    featured_image_source_url: 'https://apexparent.hostmanpowered.com/wp-content/uploads/2026/12/a.jpg', featured_image_alt_text: 'A smiling patient', practice_article: 'true' };
  const practiceOut = new Function('$json', prepare)(row)[0].json;
  assert.doesNotMatch(practiceOut.content, /aac-author-bio|About the author/);
  assert.match(practiceOut.content, /<p>Body<\/p>/);
  assert.equal(practiceOut.wordpress_api_url, 'https://apexparent.hostmanpowered.com/dfw-09/wp-json/wp/v2');
  const doctorOut = new Function('$json', prepare)({ ...row, practice_article: undefined, doctor_name: 'Jane Doe' })[0].json;
  assert.match(doctorOut.content, /aac-author-bio/);

  const record = sql(practicePublisher, 'Record Practice Article Publication');
  assert.match(record, /'practice_article\.published'/);
  assert.doesNotMatch(record, /UPDATE `[^`]+\.articles`/, 'no doctor article is changed');
  const params = practicePublisher.nodes.find((node) => node.name === 'Record Practice Article Publication').parameters.options.queryParameters.namedParameters.map((entry) => entry.name);
  for (const name of new Set(record.match(/@[a-z_]+/g).map((value) => value.slice(1)))) assert.ok(params.includes(name), name);
  assert.match(sql(practicePublisher, 'Validate WordPress Publication'), /topic_id: context\.topic_id,\n  practice_id: context\.practice_id,/);
  const connections = JSON.stringify(practicePublisher.connections);
  assert.ok(!connections.includes('Load Approved WordPress Article') && !connections.includes('Record Successful Publication'));
  assert.equal(practicePublisher.connections['When Executed by Another Workflow'].main[0][0].node, 'Load Approved Practice Article');
});

test('the router approves and sends a practice article to each website, and records it as published', () => {
  const source = router.nodes.find((node) => node.name === 'Validate and Normalize Command').parameters.jsCode;
  const run = (body) => new Function('$json', source)({ body: { actor_email: 'admin@apexdp.com', idempotency_key: 'abcdefghijklmnop1234', campaign_id: 'c1', ...body } });
  const send = run({ action: 'send_practice_article', topic_id: 't1', practice_ids: ['p1', 'p2', 'p1'] })[0].json;
  assert.deepEqual(JSON.parse(send.practice_ids_json), ['p1', 'p2']);
  assert.throws(() => run({ action: 'send_practice_article', topic_id: 't1', practice_ids: [] }), /Choose 1 to 100/);
  assert.throws(() => run({ action: 'send_practice_article', topic_id: 't1', practice_ids: ['bad id!'] }), /Invalid practice/);
  assert.equal(run({ action: 'mark_practice_article_live', topic_id: 't1', practice_id: 'p1' })[0].json.practice_article_id, 'practice:c1:t1:p1');

  const rules = router.nodes.find((node) => node.name === 'Route Narrow Command').parameters.rules.values;
  const target = (key) => router.connections['Route Narrow Command'].main[rules.findIndex((rule) => rule.outputKey === key)][0].node;
  assert.equal(target('send_practice_article'), 'Record Practice Article Send');
  assert.equal(target('mark_practice_article_live'), 'Record Practice Article Live');
  assert.equal(target('create_practice_articles'), 'Record Practice Article Request');

  const sendSql = sql(router, 'Record Practice Article Send');
  assert.match(sendSql, /This command was already processed/);
  assert.match(sendSql, /Two of these practices share a website/);
  assert.match(sendSql, /gets the doctor article instead/);
  assert.match(sendSql, /already sent a different topic/);
  assert.match(sendSql, /'practice_article\.approved'/);
  assert.match(sendSql, /'practice_article\.send_requested'/);
  assert.match(sendSql, siteKeyPattern);
  // The dashboard is answered first; then each website's publication starts on its own.
  assert.equal(router.connections['Record Practice Article Send'].main[0][0].node, 'Return Practice Article Send');
  assert.equal(router.connections['Return Practice Article Send'].main[0][0].node, 'List Practice Websites to Send');
  assert.equal(router.connections['List Practice Websites to Send'].main[0][0].node, 'Start Practice Article Publishing');
  const start = router.nodes.find((node) => node.name === 'Start Practice Article Publishing');
  assert.equal(start.parameters.mode, 'each');
  assert.equal(start.parameters.options.waitForSubWorkflow, false);
  assert.equal(start.parameters.workflowId.cachedResultName, 'AAC - 28 - Publish Practice Article to WordPress');

  const liveSql = sql(router, 'Record Practice Article Live');
  assert.match(liveSql, /This practice article is not on WordPress yet/);
  assert.match(liveSql, /'practice_article\.marked_live'/);
  for (const name of ['Record Practice Article Send', 'Record Practice Article Live']) {
    const node = router.nodes.find((entry) => entry.name === name);
    assert.equal(node.credentials, undefined);
    const params = node.parameters.options.queryParameters.namedParameters.map((entry) => entry.name);
    for (const param of new Set(node.parameters.sqlQuery.match(/@[a-z_]+/g).map((value) => value.slice(1)))) assert.ok(params.includes(param), `${name}: ${param}`);
  }
  for (const action of ['send_practice_article', 'mark_practice_article_live']) assert.match(admin, new RegExp("ADMIN_ACTIONS = \\[[^\\]]*'" + action + "'"));
  assert.match(client, /action: 'send_practice_article'/);
  assert.match(client, /action: 'mark_practice_article_live'/);
  assert.match(client, /data-practice-live=/);
});

test('each campaign has a final CSV: one row per practice with the article published for its website', () => {
  assert.match(worker, /campaignFinalMatch[\s\S]*?if \(request\.method !== 'GET'\)/);
  assert.match(worker, /handleAdminCampaignFinalCsv\(request, env, decodeURIComponent/);
  const query = admin.match(/function campaignFinalQuery[\s\S]*?\n}\n/)[0];
  assert.doesNotMatch(query, /\bAS\s+rows\b|\browsAS\b|FROM rows\b/i, 'ROWS is reserved in BigQuery');
  assert.match(query, /PARTITION BY site_key ORDER BY stage_rank, created_at, article_id/, 'one chosen article per website');
  assert.match(query, /WHERE NOT archived AND NOT held/);
  assert.match(query, /practice_sends/);
  assert.match(query, /'No author \(practice article\)'/);
  for (const column of ['Practice', 'Website', 'Shares Website With', 'Doctor', 'Final Status', 'Next Step', 'WordPress Link', 'Live Website Link', 'Marked Published On', 'Other Articles for This Website']) {
    assert.ok(admin.includes(`['${column}', `), column);
  }
  assert.match(client, /data-export-kind="final"/);
  assert.match(client, /Download final CSV/);
});
