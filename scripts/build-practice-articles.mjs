// Builds n8n/27-create-practice-articles.json and adds the `create_practice_articles` command to the admin router (24).
// Run again after editing prompts/article-generation-master-prompt.md or prompts/practice-article-prompt.md:
//   node scripts/build-practice-articles.mjs
// Practice articles are one practice-voice article per campaign topic (no byline or doctor bio), written from the
// doctors' own articles on that topic, for practices whose doctors did not record an interview. The marketing team
// downloads them from the dashboard and posts them; nothing here publishes to WordPress.
import { readFileSync, writeFileSync } from 'node:fs';

const dataset = 'apex-marketing-n8n.automated_article_creation';
const t = (name) => `\`${dataset}.${name}\``;
const projectId = { __rl: true, value: 'apex-marketing-n8n', mode: 'id' };
const retry = { retryOnFail: true, maxTries: 3, waitBetweenTries: 3000 };

const masterPrompt = readFileSync('prompts/article-generation-master-prompt.md', 'utf8');
const practicePrompt = readFileSync('prompts/practice-article-prompt.md', 'utf8');

// ---------------------------------------------------------------------------------------------------------------
// Workflow 27
// ---------------------------------------------------------------------------------------------------------------

const loadSql = `-- One row per active campaign topic, with this campaign's doctor articles on that topic (latest version of each).
-- Test-practice articles and stopped or failed drafts are left out.
WITH topic_rows AS (
  SELECT t.topic_id, t.topic_title, t.topic_sort_order,
    JSON_VALUE(TO_JSON_STRING(t), '$.topic_description') AS topic_description,
    JSON_VALUE(TO_JSON_STRING(t), '$.interview_guidance') AS interview_guidance,
    c.campaign_id, c.campaign_name, CAST(c.campaign_month AS STRING) AS campaign_month
  FROM ${t('campaign_topics')} t
  JOIN ${t('campaigns')} c ON c.campaign_id = t.campaign_id
  WHERE t.campaign_id = @campaign_id AND t.active = TRUE
), sources AS (
  SELECT i.topic_id, a.article_id, a.status, d.doctor_name,
    COALESCE(JSON_VALUE(v.content, '$.article_html'), '') AS article_html
  FROM ${t('articles')} a
  JOIN ${t('interviews')} i ON i.interview_id = a.interview_id
  JOIN ${t('doctors')} d ON d.doctor_id = a.doctor_id
  JOIN ${t('article_versions')} v ON v.article_id = a.article_id AND v.version_number = a.current_version
  WHERE a.campaign_id = @campaign_id
    AND COALESCE(d.practice_id, '') != 'practice_test_001'
    AND COALESCE(a.status, '') NOT IN ('DO_NOT_USE', 'GENERATION_FAILED', 'ARTICLE_GENERATION_FAILED', 'REJECTED')
), grouped AS (
  SELECT topic_id, TO_JSON_STRING(ARRAY_AGG(STRUCT(article_id, status, doctor_name, article_html) ORDER BY article_id)) AS sources_json
  FROM sources
  WHERE article_html != ''
  GROUP BY topic_id
)
SELECT tr.*, COALESCE(g.sources_json, '[]') AS sources_json
FROM topic_rows tr
LEFT JOIN grouped g ON g.topic_id = tr.topic_id
ORDER BY tr.topic_sort_order;`;

const prepareCode = `const masterPrompt = ${JSON.stringify(masterPrompt)};
const practicePrompt = ${JSON.stringify(practicePrompt)};

const request = $('When Executed by Another Workflow').first().json;
const rows = $input.all().map((item) => item.json).filter((row) => row.topic_id);
if (!rows.length) throw new Error('This campaign has no active topics, so there is nothing to write.');

const MAX_SOURCES = 20;
const MAX_SOURCE_CHARACTERS = 15000;
const SUFFIXES = new Set(['jr', 'sr', 'ii', 'iii', 'iv', 'dds', 'dmd', 'md']);
const escapeRegExp = (value) => value.replace(/[.*+?^\${}()|[\\]\\\\]/g, '\\\\$&');
// Names to keep out of the practice article: each source doctor's full name and "Dr. <last name>".
const namesFor = (doctorName) => {
  const words = String(doctorName || '').replace(/^dr\\.?\\s+/i, '').split(/\\s+/).filter(Boolean);
  const meaningful = words.filter((word) => !SUFFIXES.has(word.toLowerCase().replace(/[.,]/g, '')));
  const names = [];
  if (meaningful.length >= 2) names.push(meaningful.join(' '));
  const last = meaningful[meaningful.length - 1] || '';
  if (last.length >= 3) names.push('Dr. ' + last, 'Dr ' + last);
  return names;
};
const toReadableText = (html, names) => {
  let text = String(html || '')
    .replace(/<!--\\s*AAC_AUTHOR_BYLINE_START\\s*-->[\\s\\S]*?<!--\\s*AAC_AUTHOR_BYLINE_END\\s*-->/gi, ' ')
    .replace(/<!--\\s*AAC_AUTHOR_BIO_START\\s*-->[\\s\\S]*?<!--\\s*AAC_AUTHOR_BIO_END\\s*-->/gi, ' ')
    .replace(/<!--[\\s\\S]*?-->/g, ' ')
    .replace(/<h1[^>]*>/gi, '\\n# ').replace(/<h2[^>]*>/gi, '\\n## ').replace(/<h3[^>]*>/gi, '\\n### ')
    .replace(/<li[^>]*>/gi, '\\n- ')
    .replace(/<\\/(?:p|h1|h2|h3|h4|li|ul|ol|section|blockquote)>/gi, '\\n')
    .replace(/<[^>]+>/g, ' ')
    .replace(/&nbsp;/g, ' ').replace(/&quot;/g, '"').replace(/&#0?39;/g, "'").replace(/&lt;/g, '<').replace(/&gt;/g, '>').replace(/&amp;/g, '&')
    .replace(/[ \\t]+/g, ' ').replace(/\\n[ \\t]+/g, '\\n').replace(/\\n{3,}/g, '\\n\\n').trim();
  for (const name of names) text = text.replace(new RegExp(escapeRegExp(name), 'gi'), 'the dentist');
  return text.slice(0, MAX_SOURCE_CHARACTERS);
};

const schema = {
  type: 'object',
  additionalProperties: false,
  required: ['article_html', 'review_document_markdown', 'metadata'],
  properties: {
    article_html: { type: 'string' },
    review_document_markdown: { type: 'string' },
    metadata: {
      type: 'object',
      additionalProperties: false,
      required: ['h1', 'seo_title', 'slug', 'meta_description', 'primary_search_intent', 'focus_keyphrase', 'word_count'],
      properties: {
        h1: { type: 'string' },
        seo_title: { type: 'string' },
        slug: { type: 'string' },
        meta_description: { type: 'string' },
        primary_search_intent: { type: 'string' },
        focus_keyphrase: { type: 'string' },
        word_count: { type: 'integer' }
      }
    }
  }
};

return rows.map((row) => {
  let sources = [];
  try { sources = JSON.parse(row.sources_json || '[]'); } catch (error) { sources = []; }
  sources = sources.filter((source) => String(source.article_html || '').trim()).slice(0, MAX_SOURCES);
  const blockedNames = [...new Set(sources.flatMap((source) => namesFor(source.doctor_name)))];
  const sourceText = sources.length
    ? sources.map((source, index) => '--- Source article ' + (index + 1) + ' ---\\n' + toReadableText(source.article_html, blockedNames)).join('\\n\\n')
    : 'No source articles. Write from the topic and careful research alone.';
  const inputText = [
    'AUTOMATION TRANSPORT INSTRUCTION',
    'This is PRACTICE ARTICLE MODE: follow the final section of your instructions.',
    'Return the article package through the supplied JSON schema.',
    'The article_html field must be the exact contents of article.html.',
    'The review_document_markdown field must contain the short review document described in PRACTICE ARTICLE MODE.',
    'This JSON wrapper is only a transport envelope and does not change the editorial specification.',
    '',
    'TOPIC',
    JSON.stringify({
      topic_title: row.topic_title,
      topic_description: row.topic_description || '',
      interview_guidance: row.interview_guidance || '',
      campaign_name: row.campaign_name,
      campaign_month: row.campaign_month
    }, null, 2),
    '',
    'SOURCE ARTICLES (' + sources.length + ')',
    sourceText,
    '',
    'PRACTICE CONTEXT',
    JSON.stringify({
      practice: 'Several Apex practices. Use only the website fields for the practice name, city and state, and phone number.',
      byline: 'none',
      author_bio: 'none'
    }, null, 2)
  ].join('\\n');
  return {
    json: {
      campaign_id: row.campaign_id,
      campaign_name: row.campaign_name,
      topic_id: row.topic_id,
      topic_title: row.topic_title,
      actor_email: String(request.actor_email || ''),
      source_count: sources.length,
      source_article_ids: sources.map((source) => source.article_id),
      blocked_names: blockedNames,
      openai_body: {
        model: 'gpt-6-astra',
        tools: [{ type: 'web_search' }],
        include: ['web_search_call.action.sources'],
        instructions: masterPrompt + '\\n\\n' + practicePrompt,
        input: inputText,
        text: { format: { type: 'json_schema', name: 'practice_article_package', strict: true, schema } },
        max_output_tokens: 30000
      }
    }
  };
});`;

const checkCode = `// Checks one written practice article. A problem is saved as a failed attempt (shown in the dashboard) instead of
// stopping the other topics.
const response = $json;
const context = $('Prepare Practice Article Requests').item.json;
const base = {
  campaign_id: context.campaign_id,
  topic_id: context.topic_id,
  topic_title: context.topic_title,
  actor_email: context.actor_email,
  source_count: context.source_count,
  source_article_ids: context.source_article_ids
};
const result = (ok, details) => ({ json: {
  ok: ok ? 'true' : 'false',
  campaign_id: context.campaign_id,
  topic_id: context.topic_id,
  payload_json: JSON.stringify({ ...base, ...details })
} });
const fail = (message) => result(false, { error: message });

if (response.error) return fail('The AI writer could not finish: ' + (response.error.message || JSON.stringify(response.error)).slice(0, 500));
if (response.status && response.status !== 'completed') return fail('The AI writer stopped before finishing (status: ' + response.status + ').');
const message = (response.output || []).find((item) => item.type === 'message');
const outputText = message && message.content ? (message.content.find((item) => item.type === 'output_text') || {}).text : '';
if (!outputText) return fail('The AI writer returned no article.');
let pkg;
try { pkg = JSON.parse(outputText); } catch (error) { return fail('The AI writer returned an article package that was not valid JSON.'); }

const html = String(pkg.article_html || '').trim();
const review = String(pkg.review_document_markdown || '').trim();
const metadata = pkg.metadata || {};
const problems = [];
if (!html) problems.push('the article is empty');
if (!html.startsWith('<!-- SEO_TITLE:')) problems.push('the SEO metadata comments are missing');
const h1 = html.match(/<h1(?:\\s[^>]*)?>([\\s\\S]*?)<\\/h1>/i);
if (!h1) problems.push('the H1 is missing');
else if (/\\[(?:hh_short|sc)\\b/i.test(h1[1])) problems.push('a website field is in the H1');
if (/<(?:html|head|body|script|style|iframe)(?:\\s|>)/i.test(html)) problems.push('it contains a document wrapper or a script or style tag');
if (/<!--\\s*(?:FACT CHECK|INTERVIEW BASIS|REVIEW NOTE|SOURCE|CLINICAL REVIEW|RESEARCH ADDITION)/i.test(html)) problems.push('it contains internal review comments');
if (/AAC_AUTHOR_|<p>\\s*<strong>\\s*By\\s/i.test(html) || /<h[1-4][^>]*>\\s*About\\s+Dr\\b/i.test(html)) problems.push('it has a byline or a doctor bio');
const faq = html.match(/<section class="aac-article-faq">([\\s\\S]*?)<\\/section>/i);
if (!faq) problems.push('the FAQ section is missing');
else if ((faq[1].match(/<h3(?:\\s[^>]*)?>/gi) || []).length !== 4) problems.push('the FAQ does not have exactly 4 questions');
const allowedFields = new Set(['practice_name', 'practice_city_and_state', 'practice_phone_number']);
for (const tag of html.match(/\\[(?:hh_short|sc)\\b[^\\]]*\\]/gi) || []) {
  const name = (tag.match(/name="([^"]+)"/) || [])[1] || '';
  if (!/^\\[hh_short\\b/i.test(tag) || !allowedFields.has(name)) problems.push('it uses a website field that is not allowed (' + tag.slice(0, 60) + ')');
}
const plainText = html.replace(/<[^>]+>/g, ' ');
for (const name of context.blocked_names || []) {
  if (plainText.toLowerCase().includes(String(name).toLowerCase())) problems.push('it names a source doctor');
}
if (review.length < 300) problems.push('the review notes are missing or too short');
if (problems.length) return fail('The written article was not saved because ' + [...new Set(problems)].join('; ') + '.');

return result(true, {
  article_html: html,
  review_document_markdown: review,
  metadata,
  openai_response_id: response.id || '',
  generated_at: new Date().toISOString()
});`;

const saveSql = `-- Saves one practice article (or a failed attempt with its reason) as a workflow event for the dashboard.
INSERT INTO ${t('workflow_events')}
(event_id, entity_type, entity_id, event_type, event_timestamp, source_system, workflow_execution_id, payload)
VALUES (GENERATE_UUID(), 'campaign_topic', CONCAT(@campaign_id, ':', @topic_id),
  IF(@ok = 'true', 'practice_article.generated', 'practice_article.failed'),
  CURRENT_TIMESTAMP(), 'n8n:practice-articles', @execution_id, SAFE.PARSE_JSON(@payload_json));
SELECT @campaign_id AS campaign_id, @topic_id AS topic_id, @ok AS ok;`;

const workflow27 = {
  name: 'AAC - 27 - Create Practice Articles',
  nodes: [
    {
      parameters: { workflowInputs: { values: [{ name: 'campaign_id' }, { name: 'actor_email' }] } },
      id: 'aac-27-trigger',
      name: 'When Executed by Another Workflow',
      type: 'n8n-nodes-base.executeWorkflowTrigger',
      typeVersion: 1.1,
      position: [-720, 300],
    },
    {
      parameters: {
        projectId,
        sqlQuery: loadSql,
        options: { location: 'US', queryParameters: { namedParameters: [{ name: 'campaign_id', value: '={{ $json.campaign_id }}' }] } },
      },
      id: 'aac-27-load',
      name: 'Load Topics and Source Articles',
      type: 'n8n-nodes-base.googleBigQuery',
      typeVersion: 2.1,
      position: [-480, 300],
      ...retry,
    },
    {
      parameters: { jsCode: prepareCode },
      id: 'aac-27-prepare',
      name: 'Prepare Practice Article Requests',
      type: 'n8n-nodes-base.code',
      typeVersion: 2,
      position: [-240, 300],
    },
    {
      parameters: {
        method: 'POST',
        url: 'https://api.openai.com/v1/responses',
        authentication: 'predefinedCredentialType',
        nodeCredentialType: 'openAiApi',
        sendBody: true,
        contentType: 'raw',
        rawContentType: 'application/json',
        body: '={{ JSON.stringify($json.openai_body) }}',
        options: { timeout: 900000, batching: { batch: { batchSize: 1, batchInterval: 0 } } },
      },
      id: 'aac-27-write',
      name: 'Write Practice Article',
      type: 'n8n-nodes-base.httpRequest',
      typeVersion: 4.2,
      position: [0, 300],
      onError: 'continueRegularOutput',
    },
    {
      parameters: { mode: 'runOnceForEachItem', jsCode: checkCode },
      id: 'aac-27-check',
      name: 'Check Practice Article',
      type: 'n8n-nodes-base.code',
      typeVersion: 2,
      position: [240, 300],
    },
    {
      parameters: {
        projectId,
        sqlQuery: saveSql,
        options: {
          location: 'US',
          queryParameters: {
            namedParameters: [
              { name: 'campaign_id', value: '={{ $json.campaign_id }}' },
              { name: 'topic_id', value: '={{ $json.topic_id }}' },
              { name: 'ok', value: '={{ $json.ok }}' },
              { name: 'payload_json', value: '={{ $json.payload_json }}' },
              { name: 'execution_id', value: '={{ $execution.id }}' },
            ],
          },
        },
      },
      id: 'aac-27-save',
      name: 'Save Practice Article',
      type: 'n8n-nodes-base.googleBigQuery',
      typeVersion: 2.1,
      position: [480, 300],
      ...retry,
    },
    {
      parameters: {
        content: '## Practice articles\nStarted by the dashboard ("Practice articles" on a campaign card) through the admin router (24).\n\nFor each active campaign topic it writes one practice-voice article, with no byline or doctor bio, from the doctors\' own articles on that topic, using the article master prompt plus prompts/practice-article-prompt.md. Each result (or a failed attempt with its reason) is saved as a workflow event; the marketing team downloads the articles from the dashboard and posts them. Nothing is published.\n\nAfter importing: connect the BigQuery credential on both database steps and the OpenAI credential on "Write Practice Article". Then, in workflow 24, open "Start Practice Articles" and choose this workflow.\n\nDo not edit the prompts here; edit the files in prompts/ and run node scripts/build-practice-articles.mjs.',
        height: 360,
        width: 520,
      },
      id: 'aac-27-notes',
      name: 'Practice Article Notes',
      type: 'n8n-nodes-base.stickyNote',
      typeVersion: 1,
      position: [-740, -120],
    },
  ],
  connections: {
    'When Executed by Another Workflow': { main: [[{ node: 'Load Topics and Source Articles', type: 'main', index: 0 }]] },
    'Load Topics and Source Articles': { main: [[{ node: 'Prepare Practice Article Requests', type: 'main', index: 0 }]] },
    'Prepare Practice Article Requests': { main: [[{ node: 'Write Practice Article', type: 'main', index: 0 }]] },
    'Write Practice Article': { main: [[{ node: 'Check Practice Article', type: 'main', index: 0 }]] },
    'Check Practice Article': { main: [[{ node: 'Save Practice Article', type: 'main', index: 0 }]] },
  },
  pinData: {},
  active: false,
  settings: { executionOrder: 'v1' },
  versionId: null,
  meta: null,
  tags: [],
};
writeFileSync('n8n/27-create-practice-articles.json', `${JSON.stringify(workflow27, null, 2)}\n`);

// ---------------------------------------------------------------------------------------------------------------
// Admin router (24): the create_practice_articles command
// ---------------------------------------------------------------------------------------------------------------

const routerFile = 'n8n/24-admin-command-router.json';
const router = JSON.parse(readFileSync(routerFile, 'utf8'));
const node = (name) => router.nodes.find((entry) => entry.name === name);

const validate = node('Validate and Normalize Command');
const branchMarker = "if (action === 'create_practice_articles') {";
if (!validate.parameters.jsCode.includes(branchMarker)) {
  const anchor = "if (action === 'export_interview_links') {";
  if (!validate.parameters.jsCode.includes(anchor)) throw new Error('Router validation: export branch not found.');
  validate.parameters.jsCode = validate.parameters.jsCode.replace(anchor, `${branchMarker}
  // One practice-voice article per campaign topic (no byline or doctor bio), written in the background by workflow 27 from
  // the doctors' articles, for practices whose doctors did not interview. Nothing is emailed or published.
  return [{ json: { action, actor_email: actorEmail, idempotency_key: idempotencyKey, campaign_id: required('campaign_id') } }];
}

${anchor}`);
}

const switchNode = node('Route Narrow Command');
const rules = switchNode.parameters.rules.values;
let ruleIndex = rules.findIndex((rule) => rule.outputKey === 'create_practice_articles');
if (ruleIndex < 0) {
  rules.push({
    conditions: {
      options: { caseSensitive: true, leftValue: '', typeValidation: 'strict', version: 2 },
      conditions: [{ id: 'aac-24-route-practice-articles', leftValue: '={{ $json.action }}', rightValue: 'create_practice_articles', operator: { type: 'string', operation: 'equals', name: 'filter.operator.equals' } }],
      combinator: 'and',
    },
    renameOutput: true,
    outputKey: 'create_practice_articles',
  });
  ruleIndex = rules.length - 1;
}

const requestSql = `CREATE TABLE IF NOT EXISTS ${t('admin_commands')} (
  idempotency_key STRING NOT NULL, action STRING NOT NULL, actor_email STRING NOT NULL,
  entity_id STRING NOT NULL, requested_at TIMESTAMP NOT NULL, completed_at TIMESTAMP, payload JSON
);
ASSERT NOT EXISTS (SELECT 1 FROM ${t('admin_commands')} WHERE idempotency_key = @idempotency_key) AS 'This command was already processed.';
ASSERT (SELECT COUNT(*) FROM ${t('campaigns')} c WHERE c.campaign_id = @campaign_id AND NOT COALESCE(c.preview_only, FALSE)) = 1
  AS 'This campaign was not found, or it is a preview-only campaign.';
ASSERT (SELECT COUNT(*) FROM ${t('campaign_topics')} WHERE campaign_id = @campaign_id AND active = TRUE) > 0
  AS 'This campaign has no active topics, so there is nothing to write.';
ASSERT NOT EXISTS (SELECT 1 FROM ${t('workflow_events')} WHERE entity_type = 'campaign' AND entity_id = @campaign_id
  AND event_type = 'practice_articles.requested' AND event_timestamp > TIMESTAMP_SUB(CURRENT_TIMESTAMP(), INTERVAL 20 MINUTE))
  AS 'Practice articles were requested for this campaign in the last 20 minutes and are probably still being written. Wait, then refresh the practice articles.';
BEGIN TRANSACTION;
INSERT INTO ${t('workflow_events')}
(event_id, entity_type, entity_id, event_type, event_timestamp, source_system, workflow_execution_id, payload)
VALUES (GENERATE_UUID(), 'campaign', @campaign_id, 'practice_articles.requested', CURRENT_TIMESTAMP(), 'admin_dashboard', NULL,
  TO_JSON(STRUCT(@actor_email AS actor_email, @idempotency_key AS idempotency_key)));
INSERT INTO ${t('admin_commands')}
(idempotency_key, action, actor_email, entity_id, requested_at, completed_at, payload)
VALUES (@idempotency_key, 'create_practice_articles', @actor_email, @campaign_id, CURRENT_TIMESTAMP(), CURRENT_TIMESTAMP(),
  TO_JSON(STRUCT(@campaign_id AS campaign_id)));
COMMIT TRANSACTION;
SELECT TRUE AS ok, 'PRACTICE_ARTICLES_REQUESTED' AS status, @campaign_id AS campaign_id, @actor_email AS actor_email,
  (SELECT COUNT(*) FROM ${t('campaign_topics')} WHERE campaign_id = @campaign_id AND active = TRUE) AS topic_count;`;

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
  parameters: {
    projectId,
    sqlQuery: requestSql,
    options: {
      location: 'US',
      queryParameters: {
        namedParameters: [
          { name: 'idempotency_key', value: '={{ $json.idempotency_key }}' },
          { name: 'campaign_id', value: '={{ $json.campaign_id }}' },
          { name: 'actor_email', value: '={{ $json.actor_email }}' },
        ],
      },
    },
  },
  id: 'aac-24-practice-articles',
  name: 'Record Practice Article Request',
  type: 'n8n-nodes-base.googleBigQuery',
  typeVersion: 2.1,
  position: [240, 2964],
  ...retry,
});
upsertNode({
  parameters: {
    respondWith: 'json',
    responseBody: "={{ { ok: true, action: 'create_practice_articles', status: 'PRACTICE_ARTICLES_REQUESTED', campaign_id: $json.campaign_id, topic_count: Number($json.topic_count || 0) } }}",
    options: {},
  },
  id: 'aac-24-practice-articles-return',
  name: 'Return Practice Article Request',
  type: 'n8n-nodes-base.respondToWebhook',
  typeVersion: 1.4,
  position: [464, 2964],
});
upsertNode({
  parameters: {
    workflowId: { __rl: true, value: '', mode: 'list', cachedResultName: 'AAC - 27 - Create Practice Articles' },
    workflowInputs: {
      mappingMode: 'defineBelow',
      value: { campaign_id: '={{ $json.campaign_id }}', actor_email: '={{ $json.actor_email }}' },
      matchingColumns: [],
      schema: [
        { id: 'campaign_id', displayName: 'campaign_id', type: 'string' },
        { id: 'actor_email', displayName: 'actor_email', type: 'string' },
      ],
      attemptToConvertTypes: false,
      convertFieldsToString: true,
    },
    options: { waitForSubWorkflow: false },
  },
  id: 'aac-24-practice-articles-start',
  name: 'Start Practice Articles',
  type: 'n8n-nodes-base.executeWorkflow',
  typeVersion: 1.2,
  position: [688, 2964],
});

const outputs = router.connections['Route Narrow Command'].main;
while (outputs.length <= ruleIndex) outputs.push([]);
outputs[ruleIndex] = [{ node: 'Record Practice Article Request', type: 'main', index: 0 }];
router.connections['Record Practice Article Request'] = { main: [[{ node: 'Return Practice Article Request', type: 'main', index: 0 }]] };
// Answer the dashboard first; the articles take several minutes to write.
router.connections['Return Practice Article Request'] = { main: [[{ node: 'Start Practice Articles', type: 'main', index: 0 }]] };
delete router.connections['Start Practice Articles'];

writeFileSync(routerFile, `${JSON.stringify(router, null, 2)}\n`);
console.log('Wrote n8n/27-create-practice-articles.json and updated n8n/24-admin-command-router.json');
