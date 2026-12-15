// Builds n8n/28-publish-practice-article-to-wordpress.json from the doctor-article publisher (workflow 15), and adds the
// `send_practice_article` and `mark_practice_article_live` commands to the admin router (24).
// Run again after changing workflow 15, so practice articles keep the same layout, featured image and Yoast handling:
//   node scripts/build-practice-wordpress.mjs
// A practice article (no byline or doctor bio, written by workflow 27) is approved in the dashboard's Practice articles
// panel and sent once to each website assigned that topic. Locations that share a website (and so a blog page) get it
// once. Like doctor articles, the post waits on WordPress until the team pushes it live through Headless Hostman and marks
// it published in the panel.
import { readFileSync, writeFileSync } from 'node:fs';

const dataset = 'apex-marketing-n8n.automated_article_creation';
const t = (name) => `\`${dataset}.${name}\``;
const projectId = { __rl: true, value: 'apex-marketing-n8n', mode: 'id' };
const retry = { retryOnFail: true, maxTries: 3, waitBetweenTries: 3000 };
// Locations that share a website count as one practice: their website domain without the scheme, "www." or path.
export const siteKey = (alias) => `COALESCE(NULLIF(REGEXP_EXTRACT(LOWER(TRIM(${alias}.website_domain)), r'^(?:https?://)?(?:www\\.)?([^/?#:]+)'), ''), ${alias}.practice_id)`;
const wordpressReady = (alias) => `${alias}.active = TRUE
  AND UPPER(COALESCE(${alias}.publisher_type, '')) = 'WORDPRESS'
  AND NULLIF(TRIM(${alias}.website_domain), '') IS NOT NULL
  AND NULLIF(TRIM(JSON_VALUE(SAFE.PARSE_JSON(${alias}.publisher_config_reference), '$.wordpress_base_url')), '') IS NOT NULL
  AND NULLIF(TRIM(JSON_VALUE(SAFE.PARSE_JSON(${alias}.publisher_config_reference), '$.credential_name')), '') IS NOT NULL
  AND UPPER(COALESCE(JSON_VALUE(SAFE.PARSE_JSON(${alias}.publisher_config_reference), '$.mapping_status'), '')) = 'VERIFIED'`;

// ---------------------------------------------------------------------------------------------------------------
// Workflow 28, derived from workflow 15
// ---------------------------------------------------------------------------------------------------------------

const source = JSON.parse(readFileSync('n8n/15-publish-approved-article-to-wordpress.json', 'utf8'));
const workflow = JSON.parse(JSON.stringify(source));
workflow.name = 'AAC - 28 - Publish Practice Article to WordPress';
const node = (name) => {
  const found = workflow.nodes.find((entry) => entry.name === name);
  if (!found) throw new Error(`Workflow 15 has no step named "${name}".`);
  return found;
};
const replaceOnce = (text, from, to, label) => {
  if (text.split(from).length !== 2) throw new Error(`Workflow 15 changed: could not find the ${label} to adapt.`);
  return text.replace(from, to);
};

// Fresh step IDs so the two workflows never share them.
for (const entry of workflow.nodes) entry.id = `aac-28-${entry.name.toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '')}`;

node('When Executed by Another Workflow').parameters = {
  workflowInputs: { values: [{ name: 'campaign_id' }, { name: 'topic_id' }, { name: 'practice_id' }] },
};

const articleId = "CONCAT('practice:', @campaign_id, ':', @topic_id, ':', @practice_id)";
const loadSql = `-- One approved practice article (workflow 27's latest version of the topic) for one practice's website.
-- The practice must have a verified WordPress mapping. The test practice never receives practice articles.
CREATE TABLE IF NOT EXISTS ${t('publication_records')} (
  publication_id STRING NOT NULL, article_id STRING NOT NULL, version_number INT64 NOT NULL,
  publisher_type STRING NOT NULL, publisher_config_reference STRING, external_post_id STRING,
  status STRING NOT NULL, requested_at TIMESTAMP NOT NULL, published_at TIMESTAMP,
  published_url STRING, last_error STRING
);
WITH generated AS (
  SELECT event_timestamp, payload FROM ${t('workflow_events')}
  WHERE entity_type = 'campaign_topic' AND entity_id = CONCAT(@campaign_id, ':', @topic_id) AND event_type = 'practice_article.generated'
  QUALIFY ROW_NUMBER() OVER (ORDER BY event_timestamp DESC) = 1
), approved AS (
  SELECT MAX(event_timestamp) AS approved_at FROM ${t('workflow_events')}
  WHERE entity_type = 'campaign_topic' AND entity_id = CONCAT(@campaign_id, ':', @topic_id) AND event_type = 'practice_article.approved'
), prior_publication AS (
  SELECT external_post_id, published_url FROM ${t('publication_records')}
  WHERE article_id = ${articleId} AND publisher_type = 'WORDPRESS' AND status = 'PUBLISHED'
    AND NULLIF(TRIM(external_post_id), '') IS NOT NULL
  QUALIFY ROW_NUMBER() OVER (ORDER BY version_number DESC, published_at DESC, requested_at DESC) = 1
)
SELECT ${articleId} AS article_id, '' AS interview_id, '' AS doctor_id, p.practice_id, @campaign_id AS campaign_id,
  @topic_id AS topic_id, 'PRACTICE_ARTICLE' AS article_status, 1 AS current_version,
  '' AS doctor_name, '' AS credentials, '' AS doctor_email, 'true' AS practice_article,
  prior_publication.external_post_id AS prior_wordpress_post_id, prior_publication.published_url AS prior_wordpress_url,
  '' AS photo_source_url, t.featured_image_source_url, t.featured_image_alt_text,
  JSON_VALUE(TO_JSON_STRING(t), '$.wordpress_publish_date') AS wordpress_publish_date,
  JSON_VALUE(TO_JSON_STRING(t), '$.wordpress_slug') AS topic_wordpress_slug,
  p.practice_name, p.website_domain, p.publisher_type, p.publisher_config_reference,
  TO_JSON_STRING(generated.payload) AS publication_package_json
FROM ${t('practices')} p
JOIN ${t('campaign_topics')} t ON t.topic_id = @topic_id AND t.campaign_id = @campaign_id
JOIN generated ON TRUE
JOIN approved ON approved.approved_at >= generated.event_timestamp
LEFT JOIN prior_publication ON TRUE
WHERE p.practice_id = @practice_id AND p.practice_id != 'practice_test_001'
  AND ${wordpressReady('p')}
LIMIT 1;`;
const load = node('Load Approved WordPress Article');
load.name = 'Load Approved Practice Article';
load.parameters.sqlQuery = loadSql;
load.parameters.options.queryParameters = { namedParameters: ['campaign_id', 'topic_id', 'practice_id'].map((name) => ({ name, value: `={{ $json.${name} }}` })) };

const prepare = node('Prepare WordPress Publication');
let prepareCode = prepare.parameters.jsCode;
prepareCode = replaceOnce(prepareCode, "throw new Error('No approved article has a complete WordPress practice configuration.');",
  "throw new Error('No approved practice article was found for this practice, or the practice has no verified WordPress setup.');", 'missing-article message');
// Practice articles have no byline or doctor bio: drop the bio card instead of adding one.
prepareCode = replaceOnce(prepareCode,
  "if (authorBioPattern.test(html)) html = html.replace(authorBioPattern, authorSection);\nelse html = html.trim() + '\\n\\n' + authorSection;",
  "// Practice article (workflow 28): no byline or doctor bio, so the bio card is removed rather than added.\nif (String(row.practice_article) === 'true') html = html.replace(authorBioPattern, '').replace(/<section\\b(?=[^>]*class=[\"'][^\"']*\\baac-author-bio\\b)[^>]*>[\\s\\S]*?<\\/section>/gi, '');\nelse if (authorBioPattern.test(html)) html = html.replace(authorBioPattern, authorSection);\nelse html = html.trim() + '\\n\\n' + authorSection;",
  'author bio step');
prepare.parameters.jsCode = prepareCode;

const validate = node('Validate WordPress Publication');
validate.parameters.jsCode = replaceOnce(validate.parameters.jsCode, '  campaign_id: context.campaign_id,\n',
  '  campaign_id: context.campaign_id,\n  topic_id: context.topic_id,\n  practice_id: context.practice_id,\n', 'publication result');

const recordSql = `-- Practice article on WordPress: record the post, then the dashboard shows it as waiting to be pushed live.
MERGE ${t('publication_records')} T
USING (
  SELECT GENERATE_UUID() AS publication_id, @article_id AS article_id, 1 AS version_number, 'WORDPRESS' AS publisher_type,
    @publisher_config_reference AS publisher_config_reference, @external_post_id AS external_post_id, 'PUBLISHED' AS status,
    CURRENT_TIMESTAMP() AS requested_at, CURRENT_TIMESTAMP() AS published_at, @published_url AS published_url
) S
ON T.article_id = S.article_id AND T.version_number = S.version_number AND T.publisher_type = S.publisher_type
WHEN MATCHED THEN UPDATE SET
  publisher_config_reference = S.publisher_config_reference, external_post_id = S.external_post_id,
  status = S.status, published_at = S.published_at, published_url = S.published_url, last_error = NULL
WHEN NOT MATCHED THEN INSERT
  (publication_id, article_id, version_number, publisher_type, publisher_config_reference,
   external_post_id, status, requested_at, published_at, published_url, last_error)
VALUES
  (S.publication_id, S.article_id, S.version_number, S.publisher_type, S.publisher_config_reference,
   S.external_post_id, S.status, S.requested_at, S.published_at, S.published_url, NULL);
INSERT INTO ${t('workflow_events')}
(event_id, entity_type, entity_id, event_type, event_timestamp, source_system, workflow_execution_id, payload)
VALUES (GENERATE_UUID(), 'practice_article', @article_id, 'practice_article.published', CURRENT_TIMESTAMP(), 'n8n:wordpress-publisher', NULL,
  TO_JSON(STRUCT(@campaign_id AS campaign_id, @topic_id AS topic_id, @practice_id AS practice_id,
    @external_post_id AS external_post_id, @published_url AS published_url, @yoast_saved AS yoast_saved, @blog_category AS blog_category)));
SELECT @article_id AS article_id, 'PUBLISHED' AS status, @external_post_id AS external_post_id, @published_url AS published_url;`;
const record = node('Record Successful Publication');
record.name = 'Record Practice Article Publication';
record.parameters.sqlQuery = recordSql;
record.parameters.options.queryParameters = {
  namedParameters: ['article_id', 'campaign_id', 'topic_id', 'practice_id', 'publisher_config_reference', 'external_post_id', 'published_url', 'yoast_saved', 'blog_category']
    .map((name) => ({ name, value: `={{ $json.${name} }}` })),
};

const notes = workflow.nodes.find((entry) => entry.type === 'n8n-nodes-base.stickyNote');
notes.name = 'Practice Article Publishing Notes';
notes.parameters.content = `## AAC 28 - Publish Practice Article to WordPress

Started by workflow 24 (\`send_practice_article\`) once for each website assigned a topic's practice article, after the article is approved in the dashboard's **Practice articles** panel. It uses the same steps as workflow 15 (featured image, layout, FAQ sidebar, Yoast fields, blog category, scheduling pop-up), but the article has **no byline or doctor bio**. Sending again updates the same WordPress post. The result is recorded as \`practice_article.published\`; the team then pushes it live through Headless Hostman and clicks **Mark published** in the panel.

Built from workflow 15 by \`scripts/build-practice-wordpress.mjs\`: rerun it after changing workflow 15.

Before running:
1. Connect **Google BigQuery account** on **Load Approved Practice Article** and **Record Practice Article Publication**.
2. Select the same WordPress API credential as workflow 15 on the WordPress steps (post lookup, scheduling pop-up, blog category, media upload, post publish).
3. In workflow 24, choose this workflow in **Start Practice Article Publishing**.`;

// Rename references to the two renamed steps.
const renames = { 'Load Approved WordPress Article': 'Load Approved Practice Article', 'Record Successful Publication': 'Record Practice Article Publication' };
const connections = {};
for (const [from, value] of Object.entries(workflow.connections)) {
  const outputs = value.main.map((targets) => targets.map((target) => ({ ...target, node: renames[target.node] ?? target.node })));
  connections[renames[from] ?? from] = { main: outputs };
}
workflow.connections = connections;
for (const entry of workflow.nodes) {
  delete entry.credentials;
  for (const [from, to] of Object.entries(renames)) {
    const text = JSON.stringify(entry.parameters);
    if (text.includes(`$('${from}')`)) entry.parameters = JSON.parse(text.split(`$('${from}')`).join(`$('${to}')`));
  }
}
writeFileSync('n8n/28-publish-practice-article-to-wordpress.json', `${JSON.stringify(workflow, null, 2)}\n`);

// ---------------------------------------------------------------------------------------------------------------
// Workflow 24: send_practice_article and mark_practice_article_live
// ---------------------------------------------------------------------------------------------------------------

const routerFile = 'n8n/24-admin-command-router.json';
const router = JSON.parse(readFileSync(routerFile, 'utf8'));
const routerNode = (name) => router.nodes.find((entry) => entry.name === name);

const validateCommand = routerNode('Validate and Normalize Command');
const anchor = "if (action === 'export_interview_links') {";
if (!validateCommand.parameters.jsCode.includes("action === 'send_practice_article'")) {
  validateCommand.parameters.jsCode = replaceOnce(validateCommand.parameters.jsCode, anchor, `if (action === 'send_practice_article') {
  // Approves a topic's practice article and sends it to WordPress for the given practices (one per website), through
  // workflow 28. Sending again to a practice updates the same WordPress post.
  const topicId = required('topic_id');
  if (!/^[A-Za-z0-9_.:-]{1,200}$/.test(topicId)) throw new Error('Invalid topic identifier.');
  const practiceIds = Array.isArray(body.practice_ids) ? [...new Set(body.practice_ids.map((id) => String(id).trim()).filter(Boolean))] : [];
  if (!practiceIds.length || practiceIds.length > 100) throw new Error('Choose 1 to 100 practices to send the article to.');
  if (practiceIds.some((id) => !/^[A-Za-z0-9_.:-]{1,200}$/.test(id))) throw new Error('Invalid practice identifier.');
  const reason = String(body.reason ?? '').trim();
  if (reason.length > 2000) throw new Error('The note must be 2000 characters or fewer.');
  return [{ json: { action, actor_email: actorEmail, idempotency_key: idempotencyKey, campaign_id: required('campaign_id'), topic_id: topicId, practice_ids_json: JSON.stringify(practiceIds), reason } }];
}

if (action === 'mark_practice_article_live') {
  // Records that the team pushed a practice article live through Headless Hostman for one practice's website.
  const topicId = required('topic_id');
  const practiceId = required('practice_id');
  if (!/^[A-Za-z0-9_.:-]{1,200}$/.test(topicId) || !/^[A-Za-z0-9_.:-]{1,200}$/.test(practiceId)) throw new Error('Invalid topic or practice identifier.');
  const campaignId = required('campaign_id');
  const reason = String(body.reason ?? '').trim();
  if (reason.length > 2000) throw new Error('The note must be 2000 characters or fewer.');
  return [{ json: { action, actor_email: actorEmail, idempotency_key: idempotencyKey, campaign_id: campaignId, topic_id: topicId, practice_id: practiceId, practice_article_id: 'practice:' + campaignId + ':' + topicId + ':' + practiceId, reason } }];
}

${anchor}`, 'export branch');
}

const switchNode = routerNode('Route Narrow Command');
const rules = switchNode.parameters.rules.values;
const outputs = router.connections['Route Narrow Command'].main;
const route = (key, target) => {
  let index = rules.findIndex((rule) => rule.outputKey === key);
  if (index < 0) {
    rules.push({
      conditions: {
        options: { caseSensitive: true, leftValue: '', typeValidation: 'strict', version: 2 },
        conditions: [{ id: `aac-24-route-${key.replace(/_/g, '-')}`, leftValue: '={{ $json.action }}', rightValue: key, operator: { type: 'string', operation: 'equals', name: 'filter.operator.equals' } }],
        combinator: 'and',
      },
      renameOutput: true,
      outputKey: key,
    });
    index = rules.length - 1;
  }
  while (outputs.length <= index) outputs.push([]);
  outputs[index] = [{ node: target, type: 'main', index: 0 }];
};
route('send_practice_article', 'Record Practice Article Send');
route('mark_practice_article_live', 'Record Practice Article Live');

const commandsTable = `CREATE TABLE IF NOT EXISTS ${t('admin_commands')} (
  idempotency_key STRING NOT NULL, action STRING NOT NULL, actor_email STRING NOT NULL,
  entity_id STRING NOT NULL, requested_at TIMESTAMP NOT NULL, completed_at TIMESTAMP, payload JSON
);
ASSERT NOT EXISTS (SELECT 1 FROM ${t('admin_commands')} WHERE idempotency_key = @idempotency_key) AS 'This command was already processed.';`;

const sendSql = `${commandsTable}
ASSERT (SELECT COUNT(*) FROM ${t('campaigns')} c WHERE c.campaign_id = @campaign_id AND NOT COALESCE(c.preview_only, FALSE)) = 1
  AS 'This campaign was not found, or it is a preview-only campaign.';
ASSERT EXISTS (SELECT 1 FROM ${t('workflow_events')} WHERE entity_type = 'campaign_topic' AND entity_id = CONCAT(@campaign_id, ':', @topic_id)
  AND event_type = 'practice_article.generated') AS 'This topic has no written practice article yet.';
CREATE TEMP TABLE targets AS
SELECT p.practice_id, p.practice_name, ${siteKey('p')} AS site_key
FROM ${t('practices')} p
WHERE p.practice_id IN UNNEST(JSON_VALUE_ARRAY(@practice_ids_json)) AND p.practice_id != 'practice_test_001'
  AND ${wordpressReady('p')};
ASSERT (SELECT COUNT(*) FROM targets) = ARRAY_LENGTH(JSON_VALUE_ARRAY(@practice_ids_json))
  AS 'One or more of these practices is inactive, is the test practice, or has no verified WordPress setup.';
ASSERT (SELECT COUNT(DISTINCT site_key) FROM targets) = (SELECT COUNT(*) FROM targets)
  AS 'Two of these practices share a website. Send the article to only one of them.';
-- Every target website belongs to a practice in this campaign, and none of its locations has a doctor's interview
-- (300+ words) in this campaign: those practices get their doctor's article instead.
ASSERT NOT EXISTS (
  SELECT 1 FROM targets tg WHERE tg.site_key NOT IN (
    SELECT ${siteKey('cp')} FROM ${t('campaign_doctors')} cd
    JOIN ${t('doctors')} cdd ON cdd.doctor_id = cd.doctor_id
    JOIN ${t('practices')} cp ON cp.practice_id = cdd.practice_id
    WHERE cd.campaign_id = @campaign_id))
  AS 'One or more of these practices is not part of this campaign.';
ASSERT NOT EXISTS (
  SELECT 1 FROM targets tg WHERE tg.site_key IN (
    SELECT ${siteKey('ip')} FROM ${t('interviews')} i
    JOIN ${t('doctors')} idd ON idd.doctor_id = i.doctor_id
    JOIN ${t('practices')} ip ON ip.practice_id = idd.practice_id
    LEFT JOIN ${t('articles')} ia ON ia.interview_id = i.interview_id
    WHERE i.campaign_id = @campaign_id AND i.completed_at IS NOT NULL
      AND ARRAY_LENGTH(REGEXP_EXTRACT_ALL(TRIM(COALESCE(i.transcript, '')), r'\\S+')) >= 300
      AND COALESCE(ia.status, '') != 'DO_NOT_USE'))
  AS 'A doctor at one of these practices (or at a location sharing its website) recorded an interview, so that website gets the doctor article instead.';
-- A website gets one practice article per campaign: a different topic already sent there is not replaced.
ASSERT NOT EXISTS (
  SELECT 1 FROM ${t('workflow_events')} e JOIN targets tg ON JSON_VALUE(e.payload, '$.site_key') = tg.site_key
  WHERE e.entity_type = 'practice_article' AND e.event_type = 'practice_article.send_requested'
    AND JSON_VALUE(e.payload, '$.campaign_id') = @campaign_id AND JSON_VALUE(e.payload, '$.topic_id') != @topic_id)
  AS 'One of these websites was already sent a different topic for this campaign.';
BEGIN TRANSACTION;
INSERT INTO ${t('workflow_events')}
(event_id, entity_type, entity_id, event_type, event_timestamp, source_system, workflow_execution_id, payload)
VALUES (GENERATE_UUID(), 'campaign_topic', CONCAT(@campaign_id, ':', @topic_id), 'practice_article.approved', CURRENT_TIMESTAMP(), 'admin_dashboard', NULL,
  TO_JSON(STRUCT(@actor_email AS actor_email, @reason AS reason, JSON_VALUE_ARRAY(@practice_ids_json) AS practice_ids, @idempotency_key AS idempotency_key)));
INSERT INTO ${t('workflow_events')}
(event_id, entity_type, entity_id, event_type, event_timestamp, source_system, workflow_execution_id, payload)
SELECT GENERATE_UUID(), 'practice_article', CONCAT('practice:', @campaign_id, ':', @topic_id, ':', tg.practice_id), 'practice_article.send_requested',
  CURRENT_TIMESTAMP(), 'admin_dashboard', NULL,
  TO_JSON(STRUCT(@campaign_id AS campaign_id, @topic_id AS topic_id, tg.practice_id AS practice_id, tg.site_key AS site_key, @actor_email AS actor_email))
FROM targets tg;
INSERT INTO ${t('admin_commands')}
(idempotency_key, action, actor_email, entity_id, requested_at, completed_at, payload)
VALUES (@idempotency_key, 'send_practice_article', @actor_email, CONCAT(@campaign_id, ':', @topic_id), CURRENT_TIMESTAMP(), CURRENT_TIMESTAMP(),
  TO_JSON(STRUCT(@campaign_id AS campaign_id, @topic_id AS topic_id, JSON_VALUE_ARRAY(@practice_ids_json) AS practice_ids, @reason AS reason)));
COMMIT TRANSACTION;
SELECT @campaign_id AS campaign_id, @topic_id AS topic_id, tg.practice_id FROM targets tg ORDER BY tg.practice_id;`;

const liveSql = `${commandsTable}
ASSERT EXISTS (SELECT 1 FROM ${t('workflow_events')} WHERE entity_type = 'practice_article' AND entity_id = @practice_article_id
  AND event_type = 'practice_article.published') AS 'This practice article is not on WordPress yet.';
BEGIN TRANSACTION;
INSERT INTO ${t('workflow_events')}
(event_id, entity_type, entity_id, event_type, event_timestamp, source_system, workflow_execution_id, payload)
VALUES (GENERATE_UUID(), 'practice_article', @practice_article_id, 'practice_article.marked_live', CURRENT_TIMESTAMP(), 'admin_dashboard', NULL,
  TO_JSON(STRUCT(@campaign_id AS campaign_id, @topic_id AS topic_id, @practice_id AS practice_id, @actor_email AS actor_email, @reason AS note)));
INSERT INTO ${t('admin_commands')}
(idempotency_key, action, actor_email, entity_id, requested_at, completed_at, payload)
VALUES (@idempotency_key, 'mark_practice_article_live', @actor_email, @practice_article_id, CURRENT_TIMESTAMP(), CURRENT_TIMESTAMP(),
  TO_JSON(STRUCT(@campaign_id AS campaign_id, @topic_id AS topic_id, @practice_id AS practice_id, @reason AS reason)));
COMMIT TRANSACTION;
SELECT TRUE AS ok, 'LIVE' AS status, @practice_article_id AS practice_article_id;`;

const params = (names) => ({ location: 'US', queryParameters: { namedParameters: names.map((name) => ({ name, value: `={{ $json.${name} }}` })) } });
const upsertNode = (definition) => {
  const index = router.nodes.findIndex((entry) => entry.name === definition.name);
  if (index < 0) router.nodes.push(definition);
  else {
    // Keep a workflow choice made in n8n for the sub-workflow step.
    if (definition.type.endsWith('executeWorkflow') && router.nodes[index].parameters?.workflowId?.value) {
      definition.parameters.workflowId = router.nodes[index].parameters.workflowId;
    }
    router.nodes[index] = definition;
  }
};
upsertNode({
  parameters: { projectId, sqlQuery: sendSql, options: params(['idempotency_key', 'campaign_id', 'topic_id', 'practice_ids_json', 'reason', 'actor_email']) },
  id: 'aac-24-practice-article-send', name: 'Record Practice Article Send', type: 'n8n-nodes-base.googleBigQuery', typeVersion: 2.1, position: [240, 3164], ...retry,
});
upsertNode({
  parameters: {
    respondWith: 'json',
    responseBody: "={{ { ok: true, action: 'send_practice_article', status: 'SENDING', campaign_id: $json.campaign_id, topic_id: $json.topic_id, practice_count: $input.all().length } }}",
    options: {},
  },
  id: 'aac-24-practice-article-send-return', name: 'Return Practice Article Send', type: 'n8n-nodes-base.respondToWebhook', typeVersion: 1.4, position: [464, 3164],
});
upsertNode({
  parameters: { jsCode: "// One item per practice website, each started as its own WordPress publication (workflow 28).\nreturn $('Record Practice Article Send').all().map((item) => ({ json: { campaign_id: item.json.campaign_id, topic_id: item.json.topic_id, practice_id: item.json.practice_id } }));" },
  id: 'aac-24-practice-article-send-list', name: 'List Practice Websites to Send', type: 'n8n-nodes-base.code', typeVersion: 2, position: [688, 3164],
});
upsertNode({
  parameters: {
    mode: 'each',
    workflowId: { __rl: true, value: '', mode: 'list', cachedResultName: 'AAC - 28 - Publish Practice Article to WordPress' },
    workflowInputs: {
      mappingMode: 'defineBelow',
      value: { campaign_id: '={{ $json.campaign_id }}', topic_id: '={{ $json.topic_id }}', practice_id: '={{ $json.practice_id }}' },
      matchingColumns: [],
      schema: ['campaign_id', 'topic_id', 'practice_id'].map((id) => ({ id, displayName: id, type: 'string' })),
      attemptToConvertTypes: false,
      convertFieldsToString: true,
    },
    options: { waitForSubWorkflow: false },
  },
  id: 'aac-24-practice-article-send-start', name: 'Start Practice Article Publishing', type: 'n8n-nodes-base.executeWorkflow', typeVersion: 1.2, position: [912, 3164],
});
upsertNode({
  parameters: { projectId, sqlQuery: liveSql, options: params(['idempotency_key', 'campaign_id', 'topic_id', 'practice_id', 'practice_article_id', 'reason', 'actor_email']) },
  id: 'aac-24-practice-article-live', name: 'Record Practice Article Live', type: 'n8n-nodes-base.googleBigQuery', typeVersion: 2.1, position: [240, 3364], ...retry,
});
upsertNode({
  parameters: {
    respondWith: 'json',
    responseBody: "={{ { ok: true, action: 'mark_practice_article_live', status: $json.status, practice_article_id: $json.practice_article_id } }}",
    options: {},
  },
  id: 'aac-24-practice-article-live-return', name: 'Return Practice Article Live', type: 'n8n-nodes-base.respondToWebhook', typeVersion: 1.4, position: [464, 3364],
});
router.connections['Record Practice Article Send'] = { main: [[{ node: 'Return Practice Article Send', type: 'main', index: 0 }]] };
// Answer the dashboard first; each website's publication runs on its own.
router.connections['Return Practice Article Send'] = { main: [[{ node: 'List Practice Websites to Send', type: 'main', index: 0 }]] };
router.connections['List Practice Websites to Send'] = { main: [[{ node: 'Start Practice Article Publishing', type: 'main', index: 0 }]] };
delete router.connections['Start Practice Article Publishing'];
router.connections['Record Practice Article Live'] = { main: [[{ node: 'Return Practice Article Live', type: 'main', index: 0 }]] };

writeFileSync(routerFile, `${JSON.stringify(router, null, 2)}\n`);
console.log('Wrote n8n/28-publish-practice-article-to-wordpress.json and updated n8n/24-admin-command-router.json');
