import { createRemoteJWKSet, importPKCS8, jwtVerify, SignJWT } from 'jose';

type AdminEnv = Env & {
  GOOGLE_SERVICE_ACCOUNT_JSON?: string;
  ADMIN_ACTION_EMAILS?: string;
  ADMIN_ACCESS_MANAGEMENT_URL?: string;
  ADMIN_ROLE_MANAGEMENT_URL?: string;
  ADMIN_COMMAND_SECRET?: string;
  ADMIN_COMMAND_PATH?: string;
};

type AccessClaims = { email?: string; sub?: string };
type ServiceAccount = { client_email: string; private_key: string; token_uri?: string };
type BigQueryQueryResponse = {
  jobComplete?: boolean;
  rows?: Array<{ f?: Array<{ v?: string | null }> }>;
  errors?: Array<{ message?: string }>;
  error?: { message?: string };
};

const GOOGLE_SCOPE = 'https://www.googleapis.com/auth/bigquery.readonly';

function configurationMissing(env: AdminEnv): string[] {
  const missing: string[] = [];
  if (!env.ADMIN_ACCESS_TEAM_DOMAIN || env.ADMIN_ACCESS_TEAM_DOMAIN.startsWith('REPLACE_')) missing.push('ADMIN_ACCESS_TEAM_DOMAIN');
  if (!env.ADMIN_ACCESS_AUD || env.ADMIN_ACCESS_AUD.startsWith('REPLACE_')) missing.push('ADMIN_ACCESS_AUD');
  if (!env.BQ_PROJECT_ID) missing.push('BQ_PROJECT_ID');
  if (!env.BQ_DATASET) missing.push('BQ_DATASET');
  if (!env.GOOGLE_SERVICE_ACCOUNT_JSON) missing.push('GOOGLE_SERVICE_ACCOUNT_JSON');
  return missing;
}

function isSafeIdentifier(value: string): boolean {
  return /^[A-Za-z0-9_-]+$/.test(value);
}

async function authenticateAdmin(request: Request, env: AdminEnv): Promise<AccessClaims> {
  const assertion = request.headers.get('Cf-Access-Jwt-Assertion');
  if (!assertion) throw new Error('ACCESS_TOKEN_MISSING');
  const issuer = `https://${env.ADMIN_ACCESS_TEAM_DOMAIN}`;
  const keySet = createRemoteJWKSet(new URL(`${issuer}/cdn-cgi/access/certs`));
  const { payload } = await jwtVerify(assertion, keySet, { audience: env.ADMIN_ACCESS_AUD, issuer });
  return { email: typeof payload.email === 'string' ? payload.email.toLowerCase() : undefined, sub: payload.sub };
}

function parseServiceAccount(value: string): ServiceAccount {
  const parsed: unknown = JSON.parse(value);
  if (!parsed || typeof parsed !== 'object') throw new Error('Invalid Google service account JSON.');
  const candidate = parsed as Partial<ServiceAccount>;
  if (!candidate.client_email || !candidate.private_key) throw new Error('Google service account JSON is incomplete.');
  return { client_email: candidate.client_email, private_key: candidate.private_key, token_uri: candidate.token_uri };
}

async function getGoogleAccessToken(serviceAccount: ServiceAccount): Promise<string> {
  const tokenUri = serviceAccount.token_uri ?? 'https://oauth2.googleapis.com/token';
  const now = Math.floor(Date.now() / 1000);
  const key = await importPKCS8(serviceAccount.private_key, 'RS256');
  const assertion = await new SignJWT({ scope: GOOGLE_SCOPE })
    .setProtectedHeader({ alg: 'RS256', typ: 'JWT' })
    .setIssuer(serviceAccount.client_email)
    .setSubject(serviceAccount.client_email)
    .setAudience(tokenUri)
    .setIssuedAt(now)
    .setExpirationTime(now + 3600)
    .sign(key);
  const response = await fetch(tokenUri, {
    method: 'POST',
    headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
    body: new URLSearchParams({ grant_type: 'urn:ietf:params:oauth:grant-type:jwt-bearer', assertion }),
  });
  const body: unknown = await response.json();
  if (!response.ok || !body || typeof body !== 'object' || !('access_token' in body)) {
    const message = body && typeof body === 'object' && 'error_description' in body ? String(body.error_description) : `Google OAuth returned ${response.status}`;
    throw new Error(message);
  }
  return String(body.access_token);
}

async function queryJson(env: AdminEnv, query: string, namedParameters: Array<Record<string, unknown>> = [], maximumBytesBilled = '250000000'): Promise<unknown> {
  if (!isSafeIdentifier(env.BQ_PROJECT_ID) || !isSafeIdentifier(env.BQ_DATASET)) throw new Error('BigQuery project or dataset identifier is invalid.');
  const accessToken = await getGoogleAccessToken(parseServiceAccount(env.GOOGLE_SERVICE_ACCOUNT_JSON ?? ''));
  const endpoint = `https://bigquery.googleapis.com/bigquery/v2/projects/${encodeURIComponent(env.BQ_PROJECT_ID)}/queries`;
  const response = await fetch(endpoint, {
    method: 'POST',
    headers: { Authorization: `Bearer ${accessToken}`, 'Content-Type': 'application/json' },
    body: JSON.stringify({ query, useLegacySql: false, useQueryCache: false, location: env.BQ_LOCATION || 'US', timeoutMs: 15000, maxResults: 1, maximumBytesBilled,
      parameterMode: namedParameters.length ? 'NAMED' : undefined, queryParameters: namedParameters }),
  });
  const result = await response.json<BigQueryQueryResponse>();
  if (!response.ok || result.error || result.errors?.length) throw new Error(result.error?.message ?? result.errors?.[0]?.message ?? `BigQuery returned ${response.status}`);
  if (!result.jobComplete) throw new Error('BigQuery did not finish the dashboard query within 15 seconds.');
  const payload = result.rows?.[0]?.f?.[0]?.v;
  if (!payload) throw new Error('BigQuery returned no dashboard payload.');
  return JSON.parse(payload);
}

function tableFactory(project: string, dataset: string): (name: string) => string {
  return (name: string): string => `\`${project}.${dataset}.${name}\``;
}

function adminOverviewQuery(project: string, dataset: string): string {
  const table = tableFactory(project, dataset);
  return `
WITH latest_interviews AS (
  SELECT * EXCEPT(row_number) FROM (
    SELECT i.*, ROW_NUMBER() OVER (PARTITION BY campaign_id, doctor_id ORDER BY COALESCE(completed_at, started_at) DESC) AS row_number
    FROM ${table('interviews')} i
  ) WHERE row_number = 1
),
latest_articles AS (
  SELECT * EXCEPT(row_number) FROM (
    SELECT a.*, ROW_NUMBER() OVER (PARTITION BY campaign_id, doctor_id ORDER BY created_at DESC) AS row_number
    FROM ${table('articles')} a
  ) WHERE row_number = 1
),
campaign_article_counts AS (
  SELECT campaign_id, COUNT(DISTINCT article_id) AS article_count,
    COUNT(DISTINCT IF(status = 'PUBLISHED', article_id, NULL)) AS published_count
  FROM ${table('articles')} GROUP BY campaign_id
),
-- One work item per interview (a doctor can do several interviews in one campaign). An unfinished interview with
-- no article is hidden when the doctor has a newer or completed attempt at the same topic, so restarts do not
-- add duplicate rows. Window functions, not correlated subqueries: BigQuery rejects those here.
interview_articles AS (
  SELECT * EXCEPT(row_number) FROM (
    SELECT a.*, COALESCE(a.interview_id, CONCAT('no-interview:', a.campaign_id, ':', a.doctor_id)) AS join_key,
      ROW_NUMBER() OVER (PARTITION BY COALESCE(a.interview_id, CONCAT('no-interview:', a.campaign_id, ':', a.doctor_id)) ORDER BY a.created_at DESC, a.article_id DESC) AS row_number
    FROM ${table('articles')} a
  ) WHERE row_number = 1
),
-- A doctor who records a topic again replaces the earlier interview: once a newer interview on the same topic is
-- completed, an earlier one is hidden if it has no article or its draft was stopped (an approved draft stays).
work_interviews AS (
  SELECT * EXCEPT(topic_rank, has_article, article_status, latest_topic_completion) FROM (
    SELECT i.*,
      ROW_NUMBER() OVER (PARTITION BY i.campaign_id, i.doctor_id, COALESCE(i.topic_id, '')
        ORDER BY IF(i.completed_at IS NULL, 1, 0), COALESCE(i.completed_at, i.started_at) DESC) AS topic_rank,
      MAX(i.completed_at) OVER (PARTITION BY i.campaign_id, i.doctor_id, COALESCE(i.topic_id, '')) AS latest_topic_completion,
      ia.article_id IS NOT NULL AS has_article,
      ia.status AS article_status
    FROM ${table('interviews')} i
    LEFT JOIN interview_articles ia ON ia.join_key = i.interview_id
  ) WHERE (completed_at IS NOT NULL OR has_article OR topic_rank = 1)
    AND NOT (topic_id IS NOT NULL AND latest_topic_completion > completed_at
      AND (article_status IS NULL OR article_status = 'DO_NOT_USE'))
),
campaign_rows AS (
  SELECT c.campaign_id, c.campaign_name, CAST(c.campaign_month AS STRING) AS campaign_month,
    c.status, c.require_marketing_approval, COALESCE(c.preview_only, FALSE) AS preview_only,
    c.created_at, c.launched_at,
    c.invitation_send_at, MIN(cd.invited_at) AS first_invitation_sent_at,
    MAX(SAFE_CAST(JSON_VALUE(TO_JSON_STRING(c), '$.archived_at') AS TIMESTAMP)) AS archived_at,
    MAX(SAFE_CAST(JSON_VALUE(TO_JSON_STRING(c), '$.interview_deadline') AS DATE)) AS interview_deadline,
    COUNT(DISTINCT cd.doctor_id) AS doctor_count,
    COUNT(DISTINCT IF(i.interview_id IS NOT NULL, cd.doctor_id, NULL)) AS interview_count,
    -- Counts every article in the campaign, including a doctor's earlier interviews.
    ANY_VALUE(COALESCE(ac.article_count, 0)) AS article_count,
    ANY_VALUE(COALESCE(ac.published_count, 0)) AS published_count,
    COUNT(DISTINCT IF(COALESCE(a.status, i.status, cd.status) IN ('INTERVIEW_ABANDONED','GENERATION_FAILED','ARTICLE_GENERATION_FAILED','COMMUNICATION_FAILED','PUBLISH_FAILED','ON_HOLD','REJECTED'), cd.doctor_id, NULL)) AS issue_count
  FROM ${table('campaigns')} c
  LEFT JOIN ${table('campaign_doctors')} cd USING (campaign_id)
  LEFT JOIN latest_interviews i ON i.campaign_id = cd.campaign_id AND i.doctor_id = cd.doctor_id
  LEFT JOIN latest_articles a ON a.campaign_id = cd.campaign_id AND a.doctor_id = cd.doctor_id
  LEFT JOIN campaign_article_counts ac ON ac.campaign_id = c.campaign_id
  GROUP BY c.campaign_id, c.campaign_name, c.campaign_month, c.status, c.require_marketing_approval, c.preview_only,
    c.created_at, c.launched_at, c.invitation_send_at
),
-- Latest archive/restore decision per work item (campaign + doctor), recorded by the admin command workflow.
work_item_archive AS (
  SELECT entity_id, event_type, JSON_VALUE(payload, '$.reason') AS reason, JSON_VALUE(payload, '$.do_not_use') AS do_not_use, event_timestamp
  FROM ${table('workflow_events')}
  WHERE entity_type = 'work_item' AND event_type IN ('work_item.archived', 'work_item.restored')
  QUALIFY ROW_NUMBER() OVER (PARTITION BY entity_id ORDER BY event_timestamp DESC) = 1
),
-- Latest "hold for a future month" decision per work item (campaign + doctor + interview). A hold only labels the item
-- for the "On hold" view; reviews and other automatic steps continue, and the team does not push a held article live.
work_item_hold AS (
  SELECT entity_id, event_type, JSON_VALUE(payload, '$.reason') AS reason, event_timestamp
  FROM ${table('workflow_events')}
  WHERE entity_type = 'work_item' AND event_type IN ('work_item.held', 'work_item.released')
  QUALIFY ROW_NUMBER() OVER (PARTITION BY entity_id ORDER BY event_timestamp DESC) = 1
),
-- Articles currently live on the website: marked live after their latest re-send to WordPress (a re-sent page
-- must be pushed live again). Built here, not as a correlated subquery, because BigQuery rejects those.
-- Each work item (campaign + doctor + interview) and its latest archive/restore decision. Decisions made for the
-- whole doctor row (before work items were split per interview) still apply; the newest decision wins.
queue_units AS (
  SELECT cd.campaign_id, cd.doctor_id, i.interview_id,
    CONCAT(cd.campaign_id, ':', cd.doctor_id, IF(i.interview_id IS NULL, '', CONCAT(':', i.interview_id))) AS work_item_id
  FROM ${table('campaign_doctors')} cd
  LEFT JOIN work_interviews i ON i.campaign_id = cd.campaign_id AND i.doctor_id = cd.doctor_id
),
queue_archive AS (
  SELECT * FROM (
    SELECT u.work_item_id, wa.event_type, wa.reason, wa.do_not_use, wa.event_timestamp
    FROM queue_units u JOIN work_item_archive wa ON wa.entity_id = CONCAT(u.campaign_id, ':', u.doctor_id)
    UNION ALL
    SELECT u.work_item_id, wa.event_type, wa.reason, wa.do_not_use, wa.event_timestamp
    FROM queue_units u JOIN work_item_archive wa ON wa.entity_id = u.work_item_id
    WHERE u.interview_id IS NOT NULL
  )
  WHERE TRUE -- BigQuery requires a WHERE clause alongside QUALIFY.
  QUALIFY ROW_NUMBER() OVER (PARTITION BY work_item_id ORDER BY event_timestamp DESC) = 1
),
live_articles AS (
  SELECT e.entity_id, MAX(e.event_timestamp) AS live_at
  FROM ${table('workflow_events')} e
  LEFT JOIN (SELECT entity_id, MAX(event_timestamp) AS resent_at FROM ${table('workflow_events')}
    WHERE entity_type = 'article' AND event_type = 'article.resent_to_wordpress' GROUP BY entity_id) r
    ON r.entity_id = e.entity_id
  WHERE e.entity_type = 'article' AND e.event_type = 'article.marked_live' AND e.entity_id IS NOT NULL
    AND e.event_timestamp > COALESCE(r.resent_at, TIMESTAMP '1970-01-01')
  GROUP BY e.entity_id
),
${siteRivalsSql(table)},
-- Earlier articles each doctor had published on each website in other campaigns, so the recommendation among competing
-- articles can favor a doctor the website has not featured yet. (Only articles sent through this app are known.)
site_doctor_history AS (
  SELECT c.campaign_id, h.site_key, h.doctor_id, COUNT(*) AS article_count, MAX(h.published_at) AS last_published_at
  FROM ${table('campaigns')} c
  JOIN site_article_rows h ON h.campaign_id != c.campaign_id AND h.status = 'PUBLISHED'
  GROUP BY c.campaign_id, h.site_key, h.doctor_id
),
-- Interviews saved as they went (workflow 29, every 15 seconds) but never submitted with End Interview: the longest
-- attempt per doctor and campaign, unless the doctor has since completed an interview (or the team added one).
unsubmitted_interviews AS (
  SELECT * FROM (
    SELECT e.entity_id AS interview_id, JSON_VALUE(e.payload, '$.campaign_id') AS campaign_id,
      JSON_VALUE(e.payload, '$.doctor_id') AS doctor_id, SAFE_CAST(JSON_VALUE(e.payload, '$.words') AS INT64) AS words,
      e.event_timestamp AS saved_at
    FROM ${table('workflow_events')} e
    LEFT JOIN ${table('interviews')} si ON si.interview_id = e.entity_id
    WHERE e.entity_type = 'interview' AND e.event_type = 'interview.progress_saved' AND si.interview_id IS NULL
      AND e.event_timestamp >= TIMESTAMP_SUB(CURRENT_TIMESTAMP(), INTERVAL 120 DAY)
  ) u
  LEFT JOIN (SELECT campaign_id AS done_campaign_id, doctor_id AS done_doctor_id, MAX(completed_at) AS last_completed_at
    FROM ${table('interviews')} WHERE completed_at IS NOT NULL GROUP BY campaign_id, doctor_id) done
    ON done.done_campaign_id = u.campaign_id AND done.done_doctor_id = u.doctor_id
  WHERE done.last_completed_at IS NULL OR done.last_completed_at < u.saved_at
  QUALIFY ROW_NUMBER() OVER (PARTITION BY u.campaign_id, u.doctor_id ORDER BY u.words DESC, u.saved_at DESC) = 1
),
queue_rows AS (
  SELECT CONCAT(cd.campaign_id, ':', cd.doctor_id, IF(i.interview_id IS NULL, '', CONCAT(':', i.interview_id))) AS work_item_id,
    cd.campaign_id, c.campaign_name, cd.doctor_id, d.doctor_name, d.credentials,
    p.practice_name, ${siteKeySql('p')} AS site_key, COALESCE(a.article_id, '') AS article_id,
    COALESCE(i.interview_id, '') AS interview_id,
    -- Interview length; under 300 words is too short to write an article (the same minimum the draft step enforces).
    IF(i.interview_id IS NULL, NULL, ARRAY_LENGTH(REGEXP_EXTRACT_ALL(TRIM(COALESCE(i.transcript, '')), r'\\S+'))) AS transcript_words,
    i.completed_at AS interview_completed_at,
    -- An interview saved as it went but not submitted (only on a doctor's row with no interview yet).
    IF(i.interview_id IS NULL, ui.words, NULL) AS unsubmitted_words,
    IF(i.interview_id IS NULL, ui.saved_at, NULL) AS unsubmitted_saved_at,
    -- Other articles competing for the same website this campaign, and whether an administrator cleared this one to send anyway.
    COALESCE(sr.rival_count, 0) AS site_rival_count,
    dc.article_id IS NOT NULL AS duplicate_cleared,
    COALESCE(sh.article_count, 0) AS doctor_site_articles,
    sh.last_published_at AS doctor_site_last_published_at,
    COALESCE(t.topic_title, 'Topic not selected') AS topic_title,
    COALESCE(a.status, i.status, cd.status) AS status,
    COALESCE(a.published_url, '') AS published_url,
    la.entity_id IS NOT NULL AS live_on_website,
    a.current_version, c.require_marketing_approval,
    EXISTS(SELECT 1 FROM ${table('approvals')} ap WHERE ap.article_id = a.article_id
      AND ap.approval_type = 'MARKETING_REVIEW' AND ap.status = 'AUTO_APPROVED') AS marketing_auto_approved,
    EXISTS(SELECT 1 FROM ${table('approvals')} ap WHERE ap.article_id = a.article_id
      AND ap.approval_type = 'DOCTOR_REVIEW' AND ap.status = 'AUTO_APPROVED') AS doctor_auto_approved,
    COALESCE(wa.event_type = 'work_item.archived', FALSE) AS archived,
    IF(wa.event_type = 'work_item.archived', wa.reason, NULL) AS archive_reason,
    COALESCE(wa.event_type = 'work_item.archived' AND wa.do_not_use = 'true', FALSE) AS do_not_use,
    COALESCE(wh.event_type = 'work_item.held', FALSE) AS held,
    IF(wh.event_type = 'work_item.held', wh.reason, NULL) AS hold_note,
    IF(wh.event_type = 'work_item.held', wh.event_timestamp, NULL) AS held_at,
    GREATEST(
      COALESCE(a.published_at, TIMESTAMP '1970-01-01'),
      COALESCE(a.marketing_approved_at, TIMESTAMP '1970-01-01'),
      COALESCE(a.doctor_approved_at, TIMESTAMP '1970-01-01'),
      COALESCE(a.created_at, TIMESTAMP '1970-01-01'),
      COALESCE(i.updated_at, i.completed_at, i.started_at, TIMESTAMP '1970-01-01'),
      COALESCE(cd.updated_at, cd.invited_at, c.launched_at, c.created_at, TIMESTAMP '1970-01-01')
    ) AS updated_at,
    CASE WHEN COALESCE(a.status, i.status, cd.status) IN ('GENERATION_FAILED','ARTICLE_GENERATION_FAILED','COMMUNICATION_FAILED','PUBLISH_FAILED') THEN 'error'
      WHEN COALESCE(a.status, i.status, cd.status) IN ('DOCTOR_REVIEW_PENDING','DOCTOR_REVIEW','REVISION_REQUESTED','DOCTOR_CHANGES_REQUESTED','MARKETING_REVIEW','MARKETING_CHANGES_REQUESTED','ON_HOLD') THEN 'attention'
      ELSE 'active' END AS urgency
  FROM ${table('campaign_doctors')} cd
  JOIN ${table('campaigns')} c USING (campaign_id)
  JOIN ${table('doctors')} d USING (doctor_id)
  LEFT JOIN ${table('practices')} p ON p.practice_id = d.practice_id
  LEFT JOIN work_interviews i ON i.campaign_id = cd.campaign_id AND i.doctor_id = cd.doctor_id
  LEFT JOIN ${table('campaign_topics')} t ON t.topic_id = i.topic_id
  LEFT JOIN interview_articles a ON a.join_key = COALESCE(i.interview_id, CONCAT('no-interview:', cd.campaign_id, ':', cd.doctor_id))
  LEFT JOIN live_articles la ON la.entity_id = a.article_id
  LEFT JOIN site_rivals sr ON sr.article_id = a.article_id
  LEFT JOIN unsubmitted_interviews ui ON ui.campaign_id = cd.campaign_id AND ui.doctor_id = cd.doctor_id
  LEFT JOIN duplicate_cleared dc ON dc.article_id = a.article_id
  LEFT JOIN site_doctor_history sh ON sh.campaign_id = cd.campaign_id AND sh.site_key = ${siteKeySql('p')} AND sh.doctor_id = cd.doctor_id
  LEFT JOIN queue_archive wa ON wa.work_item_id = CONCAT(cd.campaign_id, ':', cd.doctor_id, IF(i.interview_id IS NULL, '', CONCAT(':', i.interview_id)))
  LEFT JOIN work_item_hold wh ON wh.entity_id = CONCAT(cd.campaign_id, ':', cd.doctor_id, ':', i.interview_id)
  -- Articles on WordPress stay in the queue until the team marks them live (pushed through Headless Hostman), then
  -- under "Published" for 30 days after they were marked live.
  WHERE COALESCE(a.status, i.status, cd.status) != 'PUBLISHED'
    OR (a.published_at >= TIMESTAMP_SUB(CURRENT_TIMESTAMP(), INTERVAL 90 DAY) AND la.entity_id IS NULL)
    OR la.live_at >= TIMESTAMP_SUB(CURRENT_TIMESTAMP(), INTERVAL 30 DAY)
),
event_rows AS (
  SELECT event_id, entity_type, entity_id, event_type, event_timestamp, source_system, workflow_execution_id,
    CASE WHEN REGEXP_CONTAINS(LOWER(event_type), r'(failed|error)') THEN 'error'
      WHEN REGEXP_CONTAINS(LOWER(event_type), r'(approved|published|completed)') THEN 'success' ELSE 'info' END AS severity
  FROM ${table('workflow_events')} WHERE event_timestamp >= TIMESTAMP_SUB(CURRENT_TIMESTAMP(), INTERVAL 90 DAY)
    -- Saved every 15 seconds during an interview; too many to list.
    AND event_type != 'interview.progress_saved'
),
communication_failures AS (
  SELECT communication_id, doctor_id, article_id, campaign_id, communication_type, channel, recipient, status, sent_at
  FROM ${table('communications')} WHERE status = 'FAILED'
),
campaign_launch_practices AS (
  SELECT practice_id, practice_name, website_domain, publisher_type
  FROM ${table('practices')}
  WHERE active = TRUE
    AND UPPER(COALESCE(publisher_type, '')) = 'WORDPRESS'
    AND NULLIF(TRIM(publisher_config_reference), '') IS NOT NULL
    AND (
      practice_id = 'practice_test_001'
      OR UPPER(COALESCE(JSON_VALUE(SAFE.PARSE_JSON(publisher_config_reference), '$.mapping_status'), '')) = 'VERIFIED'
    )
),
campaign_launch_doctors AS (
  SELECT d.doctor_id, d.doctor_name, d.credentials, d.email, d.practice_id,
    p.practice_name, p.website_domain,
    (
      p.active = TRUE
      AND UPPER(COALESCE(p.publisher_type, '')) = 'WORDPRESS'
      AND NULLIF(TRIM(JSON_VALUE(SAFE.PARSE_JSON(p.publisher_config_reference), '$.wordpress_base_url')), '') IS NOT NULL
      AND NULLIF(TRIM(JSON_VALUE(SAFE.PARSE_JSON(p.publisher_config_reference), '$.credential_name')), '') IS NOT NULL
      AND (
        p.practice_id = 'practice_test_001'
        OR UPPER(COALESCE(JSON_VALUE(SAFE.PARSE_JSON(p.publisher_config_reference), '$.mapping_status'), '')) = 'VERIFIED'
      )
    ) AS publishing_ready
  FROM ${table('doctors')} d
  JOIN ${table('practices')} p USING (practice_id)
  WHERE d.active = TRUE AND NULLIF(TRIM(d.email), '') IS NOT NULL
)
SELECT TO_JSON_STRING(STRUCT(
  CURRENT_TIMESTAMP() AS generated_at,
  STRUCT(
    ARRAY(SELECT AS STRUCT * FROM campaign_launch_practices ORDER BY practice_name) AS practices,
    ARRAY(SELECT AS STRUCT * FROM campaign_launch_doctors ORDER BY doctor_name) AS doctors
  ) AS campaign_launch_options,
  STRUCT(
    (SELECT COUNT(*) FROM campaign_rows WHERE status IN ('SCHEDULED','READY','LAUNCHED','ACTIVE')) AS active_campaigns,
    (SELECT COUNT(*) FROM queue_rows WHERE urgency != 'complete') AS open_work_items,
    (SELECT COUNT(*) FROM event_rows WHERE severity = 'error' AND event_timestamp >= TIMESTAMP_SUB(CURRENT_TIMESTAMP(), INTERVAL 24 HOUR))
      + (SELECT COUNT(*) FROM communication_failures WHERE sent_at >= TIMESTAMP_SUB(CURRENT_TIMESTAMP(), INTERVAL 24 HOUR)) AS errors_24h,
    (SELECT COUNT(*) FROM ${table('articles')} WHERE status = 'PUBLISHED' AND published_at >= TIMESTAMP_SUB(CURRENT_TIMESTAMP(), INTERVAL 30 DAY)) AS published_30d
  ) AS summary,
  ARRAY(SELECT AS STRUCT * FROM campaign_rows
    ORDER BY COALESCE(first_invitation_sent_at, invitation_send_at, launched_at, created_at) DESC LIMIT 250) AS campaigns,
  ARRAY(SELECT AS STRUCT * FROM queue_rows ORDER BY archived, CASE urgency WHEN 'error' THEN 0 WHEN 'attention' THEN 1 ELSE 2 END, updated_at ASC LIMIT 1500) AS work_queue,
  ARRAY(SELECT AS STRUCT * FROM event_rows ORDER BY event_timestamp DESC LIMIT 150) AS recent_events,
  ARRAY(SELECT AS STRUCT * FROM communication_failures ORDER BY sent_at DESC LIMIT 50) AS communication_failures,
  -- Rows the latest hourly doctor sync skipped or adjusted (for example a duplicate or incomplete Doctor Profiles row).
  (SELECT AS STRUCT event_timestamp AS synced_at,
      ARRAY(SELECT JSON_VALUE(w) FROM UNNEST(COALESCE(JSON_QUERY_ARRAY(payload, '$.warnings'), [])) w) AS warnings
    FROM ${table('workflow_events')}
    WHERE entity_type = 'roster' AND event_type = 'roster.synced' AND event_timestamp >= TIMESTAMP_SUB(CURRENT_TIMESTAMP(), INTERVAL 7 DAY)
    ORDER BY event_timestamp DESC LIMIT 1) AS roster_sync
)) AS payload;`;
}

function campaignTemplateQuery(project: string, dataset: string): string {
  const table = tableFactory(project, dataset);
  return `
WITH campaign AS (
  SELECT campaign_id, campaign_name, CAST(campaign_month AS STRING) AS campaign_month,
    COALESCE(preview_only, FALSE) AS preview_only,
    JSON_VALUE(TO_JSON_STRING(c), '$.training_resource_url') AS training_resource_url,
    COALESCE(SAFE_CAST(JSON_VALUE(TO_JSON_STRING(c), '$.send_doctor_review_reminders') AS BOOL), TRUE) AS send_doctor_review_reminders,
    COALESCE(JSON_VALUE(TO_JSON_STRING(c), '$.interview_reminders'), 'auto') AS interview_reminders
  FROM ${table('campaigns')} AS c
  WHERE campaign_id = @campaign_id
),
topics AS (
  SELECT
    topic_title,
    featured_image_source_url,
    featured_image_alt_text,
    JSON_VALUE(TO_JSON_STRING(t), '$.wordpress_slug') AS wordpress_slug,
    topic_sort_order
  FROM ${table('campaign_topics')} AS t
  WHERE campaign_id = @campaign_id
  ORDER BY topic_sort_order
),
recipients AS (
  SELECT d.doctor_id, d.doctor_name, d.email, d.practice_id
  FROM ${table('campaign_doctors')} cd
  JOIN ${table('doctors')} d USING (doctor_id)
  WHERE cd.campaign_id = @campaign_id
  ORDER BY d.doctor_name
)
SELECT TO_JSON_STRING(STRUCT(
  (SELECT campaign_id FROM campaign LIMIT 1) AS campaign_id,
  (SELECT campaign_name FROM campaign LIMIT 1) AS campaign_name,
  (SELECT campaign_month FROM campaign LIMIT 1) AS campaign_month,
  (SELECT training_resource_url FROM campaign LIMIT 1) AS training_resource_url,
  (SELECT send_doctor_review_reminders FROM campaign LIMIT 1) AS send_doctor_review_reminders,
  (SELECT interview_reminders FROM campaign LIMIT 1) AS interview_reminders,
  IF((SELECT preview_only FROM campaign LIMIT 1), 'Presentation preview', 'Linked doctors') AS audience,
  CASE
    WHEN (SELECT COUNT(DISTINCT practice_id) FROM recipients) = 1
      THEN (SELECT ANY_VALUE(practice_id) FROM recipients)
    ELSE NULL
  END AS practice_id,
  ARRAY(SELECT AS STRUCT * FROM topics) AS topics,
  ARRAY(SELECT AS STRUCT * FROM recipients) AS recipients
)) AS payload
FROM campaign
LIMIT 1;`;
}

function campaignStatusQuery(project: string, dataset: string): string {
  const table = tableFactory(project, dataset);
  return `
WITH -- One work item per interview (a doctor can do several interviews in one campaign). An unfinished interview with
-- no article is hidden when the doctor has a newer or completed attempt at the same topic, so restarts do not
-- add duplicate rows. Window functions, not correlated subqueries: BigQuery rejects those here.
interview_articles AS (
  SELECT * EXCEPT(row_number) FROM (
    SELECT a.*, COALESCE(a.interview_id, CONCAT('no-interview:', a.campaign_id, ':', a.doctor_id)) AS join_key,
      ROW_NUMBER() OVER (PARTITION BY COALESCE(a.interview_id, CONCAT('no-interview:', a.campaign_id, ':', a.doctor_id)) ORDER BY a.created_at DESC, a.article_id DESC) AS row_number
    FROM ${table('articles')} a
  ) WHERE row_number = 1
),
-- A doctor who records a topic again replaces the earlier interview: once a newer interview on the same topic is
-- completed, an earlier one is hidden if it has no article or its draft was stopped (an approved draft stays).
work_interviews AS (
  SELECT * EXCEPT(topic_rank, has_article, article_status, latest_topic_completion) FROM (
    SELECT i.*,
      ROW_NUMBER() OVER (PARTITION BY i.campaign_id, i.doctor_id, COALESCE(i.topic_id, '')
        ORDER BY IF(i.completed_at IS NULL, 1, 0), COALESCE(i.completed_at, i.started_at) DESC) AS topic_rank,
      MAX(i.completed_at) OVER (PARTITION BY i.campaign_id, i.doctor_id, COALESCE(i.topic_id, '')) AS latest_topic_completion,
      ia.article_id IS NOT NULL AS has_article,
      ia.status AS article_status
    FROM ${table('interviews')} i
    LEFT JOIN interview_articles ia ON ia.join_key = i.interview_id
  ) WHERE (completed_at IS NOT NULL OR has_article OR topic_rank = 1)
    AND NOT (topic_id IS NOT NULL AND latest_topic_completion > completed_at
      AND (article_status IS NULL OR article_status = 'DO_NOT_USE'))
),
-- Latest "hold for a future month" decision per interview's work item.
work_item_hold AS (
  SELECT entity_id, event_type, JSON_VALUE(payload, '$.reason') AS reason
  FROM ${table('workflow_events')}
  WHERE entity_type = 'work_item' AND event_type IN ('work_item.held', 'work_item.released')
  QUALIFY ROW_NUMBER() OVER (PARTITION BY entity_id ORDER BY event_timestamp DESC) = 1
),
campaign AS (
  SELECT campaign_name, CAST(campaign_month AS STRING) AS campaign_month,
    JSON_VALUE(TO_JSON_STRING(c), '$.interview_deadline') AS interview_deadline
  FROM ${table('campaigns')} AS c
  WHERE campaign_id = @campaign_id
), roster AS (
  SELECT
    c.campaign_name,
    c.campaign_month,
    c.interview_deadline,
    d.doctor_name,
    d.email,
    p.practice_name,
    COALESCE(t.topic_title, '') AS topic_title,
    CASE
      WHEN a.status IS NOT NULL THEN a.status
      WHEN i.completed_at IS NOT NULL THEN 'INTERVIEW_COMPLETED'
      WHEN i.started_at IS NOT NULL THEN 'INTERVIEW_IN_PROGRESS'
      WHEN i.interview_id IS NULL AND cd.invited_at IS NOT NULL THEN 'INVITED_NO_RESPONSE'
      ELSE cd.status
    END AS current_status,
    cd.invited_at AS invitation_sent_at,
    i.started_at AS interview_started_at,
    i.completed_at AS interview_completed_at,
    a.article_id,
    a.current_version AS article_version,
    a.doctor_review_deadline,
    a.published_at,
    COALESCE(a.published_url, '') AS published_url,
    IF(wh.event_type = 'work_item.held', IF(NULLIF(TRIM(wh.reason), '') IS NULL, 'Yes', CONCAT('Yes: ', wh.reason)), '') AS on_hold
  FROM ${table('campaign_doctors')} cd
  CROSS JOIN campaign c
  JOIN ${table('doctors')} d USING (doctor_id)
  LEFT JOIN ${table('practices')} p ON p.practice_id = d.practice_id
  LEFT JOIN work_interviews i ON i.campaign_id = cd.campaign_id AND i.doctor_id = cd.doctor_id
  LEFT JOIN ${table('campaign_topics')} t ON t.topic_id = i.topic_id
  LEFT JOIN interview_articles a ON a.join_key = COALESCE(i.interview_id, CONCAT('no-interview:', cd.campaign_id, ':', cd.doctor_id))
  LEFT JOIN work_item_hold wh ON wh.entity_id = CONCAT(cd.campaign_id, ':', cd.doctor_id, ':', i.interview_id)
  WHERE cd.campaign_id = @campaign_id
)
SELECT TO_JSON_STRING(STRUCT(
  (SELECT campaign_name FROM campaign LIMIT 1) AS campaign_name,
  (SELECT campaign_month FROM campaign LIMIT 1) AS campaign_month,
  (SELECT interview_deadline FROM campaign LIMIT 1) AS interview_deadline,
  ARRAY(SELECT AS STRUCT * FROM roster ORDER BY practice_name, doctor_name, interview_started_at) AS roster_rows
)) AS payload;`;
}

function workItemDetailQuery(project: string, dataset: string): string {
  const table = tableFactory(project, dataset);
  return `
WITH latest_interview AS (
  SELECT * EXCEPT(row_number) FROM (
    SELECT i.*, ROW_NUMBER() OVER (ORDER BY COALESCE(i.completed_at, i.started_at) DESC) row_number
    FROM ${table('interviews')} i WHERE i.campaign_id = @campaign_id AND i.doctor_id = @doctor_id
      AND (@interview_id = '' OR i.interview_id = @interview_id)
  ) WHERE row_number = 1
), latest_article AS (
  SELECT * EXCEPT(row_number) FROM (
    SELECT a.*, ROW_NUMBER() OVER (ORDER BY a.created_at DESC) row_number
    FROM ${table('articles')} a WHERE a.campaign_id = @campaign_id AND a.doctor_id = @doctor_id
      -- With an interview chosen, only that interview's article (a doctor can have several in one campaign).
      AND (@interview_id = '' OR a.interview_id = @interview_id)
  ) WHERE row_number = 1
), item AS (
  SELECT cd.campaign_id, c.campaign_name, CAST(c.campaign_month AS STRING) campaign_month,
    c.require_marketing_approval, cd.doctor_id, d.doctor_name, d.credentials, d.email,
    p.practice_id, p.practice_name, p.website_domain, p.publisher_type,
    cd.status campaign_doctor_status, cd.invited_at,
    i.interview_id, i.topic_id, i.status interview_status, i.started_at, i.completed_at, i.transcript,
    t.topic_title, t.topic_description,
    a.article_id, a.status article_status, a.current_version, a.created_at article_created_at,
    a.doctor_review_deadline, a.doctor_approved_at, a.marketing_approved_at, a.published_at, a.published_url,
    -- Live page on the practice website: /blog/<slug>/ (the slug WordPress published).
    IF(REGEXP_EXTRACT(a.published_url, r'/([^/?#]+)/?(?:[?#].*)?$') IS NULL OR NULLIF(TRIM(p.website_domain), '') IS NULL, NULL,
      CONCAT(REGEXP_REPLACE(TRIM(p.website_domain), r'/+$', ''), '/blog/', REGEXP_EXTRACT(a.published_url, r'/([^/?#]+)/?(?:[?#].*)?$'), '/')) AS live_url,
    ARRAY_LENGTH(REGEXP_EXTRACT_ALL(TRIM(COALESCE(i.transcript, '')), r'\\S+')) AS transcript_words,
    v.version_type, v.content article_content, v.created_at version_created_at
  FROM ${table('campaign_doctors')} cd
  JOIN ${table('campaigns')} c USING (campaign_id)
  JOIN ${table('doctors')} d USING (doctor_id)
  LEFT JOIN ${table('practices')} p ON p.practice_id = d.practice_id
  LEFT JOIN latest_interview i ON TRUE
  LEFT JOIN ${table('campaign_topics')} t ON t.topic_id = i.topic_id
  LEFT JOIN latest_article a ON TRUE
  LEFT JOIN ${table('article_versions')} v ON v.article_id = a.article_id AND v.version_number = a.current_version
  WHERE cd.campaign_id = @campaign_id AND cd.doctor_id = @doctor_id
)
SELECT TO_JSON_STRING(STRUCT(
  (SELECT AS STRUCT * EXCEPT(transcript, article_content) FROM item LIMIT 1) AS item,
  (SELECT transcript FROM item LIMIT 1) AS transcript,
  (SELECT article_content FROM item LIMIT 1) AS article_content,
  -- Campaign topics, for resending interview links; a topic whose article the doctor already approved is not offered.
  -- (Joined to an uncorrelated list of approved topics: BigQuery rejects correlated subqueries that read other tables.)
  ARRAY(SELECT AS STRUCT tp.topic_id, tp.topic_title, tp.topic_sort_order, ap.topic_id IS NOT NULL AS approved
    FROM ${table('campaign_topics')} tp
    LEFT JOIN (SELECT DISTINCT ti.topic_id FROM ${table('interviews')} ti JOIN ${table('articles')} ta ON ta.interview_id = ti.interview_id
      WHERE ti.campaign_id = @campaign_id AND ti.doctor_id = @doctor_id AND ti.topic_id IS NOT NULL
        AND ta.status IN ('DOCTOR_APPROVED', 'DOCTOR_AUTO_APPROVED', 'MARKETING_REVIEW', 'MARKETING_CHANGES_REQUESTED', 'MARKETING_APPROVED', 'PUBLISHING', 'PUBLISHED')) ap
      ON ap.topic_id = tp.topic_id
    WHERE tp.campaign_id = @campaign_id AND tp.active = TRUE ORDER BY tp.topic_sort_order) AS topics,
  ARRAY(SELECT AS STRUCT version_number, version_type, revision_instruction, created_at, created_by
    FROM ${table('article_versions')} WHERE article_id = (SELECT article_id FROM item LIMIT 1) ORDER BY version_number DESC) AS versions,
  ARRAY(SELECT AS STRUCT approval_id, approval_type, status, requested_at, deadline, responded_at, response
    FROM ${table('approvals')} WHERE article_id = (SELECT article_id FROM item LIMIT 1) ORDER BY requested_at DESC) AS approvals,
  ARRAY(SELECT AS STRUCT communication_id, communication_type, channel, recipient, status, sent_at, delivered_at
    FROM ${table('communications')} WHERE campaign_id = @campaign_id AND doctor_id = @doctor_id ORDER BY sent_at DESC LIMIT 50) AS communications,
  ARRAY(SELECT AS STRUCT event_id, entity_type, entity_id, event_type, event_timestamp, source_system, workflow_execution_id, TO_JSON_STRING(payload) payload
    FROM ${table('workflow_events')}
    WHERE event_type != 'interview.progress_saved'
      AND (entity_id IN (@campaign_id, @doctor_id, CONCAT(@campaign_id, ':', @doctor_id), CONCAT(@campaign_id, ':', @doctor_id, ':', @interview_id), COALESCE((SELECT interview_id FROM item LIMIT 1), ''), COALESCE((SELECT article_id FROM item LIMIT 1), ''))
        -- This doctor's interview links being opened, and interviews started, in this campaign (any topic).
        OR (event_type IN ('interview.link_validated', 'interview.started')
          AND JSON_VALUE(payload, '$.campaign_id') = @campaign_id AND JSON_VALUE(payload, '$.doctor_id') = @doctor_id))
    ORDER BY event_timestamp DESC LIMIT 100) AS events,
  -- The longest interview this doctor saved as they went in this campaign but never submitted (workflow 29), so the
  -- team can add it as the doctor's interview. Left out once the doctor has completed an interview since.
  (SELECT AS STRUCT e.entity_id AS interview_id, JSON_VALUE(e.payload, '$.topic_id') AS topic_id,
      SAFE_CAST(JSON_VALUE(e.payload, '$.words') AS INT64) AS words, JSON_VALUE(e.payload, '$.transcript') AS transcript,
      e.event_timestamp AS saved_at
    FROM ${table('workflow_events')} e
    LEFT JOIN ${table('interviews')} si ON si.interview_id = e.entity_id
    LEFT JOIN (SELECT MAX(completed_at) AS last_completed_at FROM ${table('interviews')}
      WHERE campaign_id = @campaign_id AND doctor_id = @doctor_id) done ON TRUE
    WHERE e.entity_type = 'interview' AND e.event_type = 'interview.progress_saved' AND si.interview_id IS NULL
      AND JSON_VALUE(e.payload, '$.campaign_id') = @campaign_id AND JSON_VALUE(e.payload, '$.doctor_id') = @doctor_id
      AND e.event_timestamp > COALESCE(done.last_completed_at, TIMESTAMP '1970-01-01')
    ORDER BY SAFE_CAST(JSON_VALUE(e.payload, '$.words') AS INT64) DESC, e.event_timestamp DESC LIMIT 1) AS saved_progress
)) AS payload FROM item LIMIT 1;`;
}

function stringParameter(name: string, value: string): Record<string, unknown> {
  return { name, parameterType: { type: 'STRING' }, parameterValue: { value } };
}

function actionEmails(env: AdminEnv): string[] {
  return (env.ADMIN_ACTION_EMAILS ?? '').split(',').map((email) => email.trim().toLowerCase()).filter(Boolean);
}

function managementUrl(value: string | undefined, fallback: string): string {
  if (!value) return fallback;
  try {
    const url = new URL(value);
    if (url.protocol === 'https:' && (url.hostname === 'dash.cloudflare.com' || url.hostname === 'one.dash.cloudflare.com')) return url.toString();
  } catch {
    // Use the safe Cloudflare fallback below.
  }
  return fallback;
}

function accessManagement(viewer: AccessClaims, env: AdminEnv): Record<string, unknown> {
  const administratorEmails = actionEmails(env);
  const isAdministrator = Boolean(viewer.email && administratorEmails.includes(viewer.email));
  return {
    signInProvider: 'Cloudflare Access',
    signInManagementUrl: isAdministrator ? managementUrl(env.ADMIN_ACCESS_MANAGEMENT_URL, 'https://one.dash.cloudflare.com/') : null,
    roleManagementUrl: isAdministrator ? managementUrl(env.ADMIN_ROLE_MANAGEMENT_URL, 'https://dash.cloudflare.com/') : null,
    actionAdministrators: isAdministrator ? administratorEmails : [],
  };
}

// Actions the dashboard may send to the audited n8n command workflow (24).
const ADMIN_ACTIONS = ['approve_for_doctor', 'approve_for_marketing', 'request_marketing_changes', 'mark_live_on_website', 'republish_to_wordpress', 'resend_interview_links', 'export_interview_links', 'change_campaign_deadline', 'create_practice_articles', 'import_transcript', 'archive_work_item', 'restore_work_item', 'hold_work_item', 'release_work_item', 'send_practice_article', 'mark_practice_article_live', 'generate_article', 'launch_campaign', 'archive_campaign', 'restore_campaign'] as const;

function capabilities(viewer: AccessClaims, env: AdminEnv): Record<string, unknown> {
  const canAct = Boolean(viewer.email && actionEmails(env).includes(viewer.email) && env.ADMIN_COMMAND_SECRET && env.ADMIN_COMMAND_PATH);
  return { readOnly: !canAct, actionsEnabled: canAct, actionApiVersion: 'v1', role: canAct ? 'administrator' : 'viewer',
    enabledActions: canAct ? [...ADMIN_ACTIONS] : [] };
}

function unavailable(error: unknown): Response {
  return Response.json({ error: 'ADMIN_DATA_UNAVAILABLE', message: error instanceof Error ? error.message : 'The admin data source is unavailable.' }, { status: 502 });
}

export async function handleAdminOverview(request: Request, env: Env): Promise<Response> {
  const adminEnv: AdminEnv = env;
  const missing = configurationMissing(adminEnv);
  if (missing.length) return Response.json({ error: 'ADMIN_CONFIGURATION_REQUIRED', message: 'The protected dashboard data connection is not configured.', missing }, { status: 503 });
  let viewer: AccessClaims;
  try { viewer = await authenticateAdmin(request, adminEnv); }
  catch { return Response.json({ error: 'UNAUTHORIZED', message: 'Cloudflare Access authentication is required.' }, { status: 401 }); }
  try {
    const overview = await queryJson(adminEnv, adminOverviewQuery(adminEnv.BQ_PROJECT_ID, adminEnv.BQ_DATASET));
    return Response.json({ viewer: { email: viewer.email ?? null }, capabilities: capabilities(viewer, adminEnv), access: accessManagement(viewer, adminEnv), overview }, { headers: { 'Cache-Control': 'private, no-store' } });
  } catch (error) {
    console.error(JSON.stringify({ event: 'admin_overview_failed', viewer: viewer.email ?? viewer.sub ?? 'unknown', error: error instanceof Error ? error.message : String(error) }));
    return unavailable(error);
  }
}

export async function handleAdminCampaignTemplate(request: Request, env: Env, campaignId: string): Promise<Response> {
  const adminEnv: AdminEnv = env;
  const missing = configurationMissing(adminEnv);
  if (missing.length) return Response.json({ error: 'ADMIN_CONFIGURATION_REQUIRED', message: 'The protected dashboard data connection is not configured.', missing }, { status: 503 });
  let viewer: AccessClaims;
  try { viewer = await authenticateAdmin(request, adminEnv); }
  catch { return Response.json({ error: 'UNAUTHORIZED', message: 'Cloudflare Access authentication is required.' }, { status: 401 }); }
  if (!campaignId || campaignId.length > 200) return Response.json({ error: 'INVALID_CAMPAIGN', message: 'The campaign identifier is invalid.' }, { status: 400 });
  try {
    const template = await queryJson(
      adminEnv,
      campaignTemplateQuery(adminEnv.BQ_PROJECT_ID, adminEnv.BQ_DATASET),
      [stringParameter('campaign_id', campaignId)],
    );
    return Response.json({ viewer: { email: viewer.email ?? null }, template }, { headers: { 'Cache-Control': 'private, no-store' } });
  } catch (error) {
    console.error(JSON.stringify({ event: 'admin_campaign_template_failed', viewer: viewer.email ?? viewer.sub ?? 'unknown', campaignId, error: error instanceof Error ? error.message : String(error) }));
    return unavailable(error);
  }
}

function csvCell(value: unknown): string {
  let text = value === null || value === undefined ? '' : String(value);
  if (/^[=+\-@\t\r]/.test(text)) text = `'${text}`;
  return `"${text.replaceAll('"', '""')}"`;
}

export async function handleAdminCampaignStatusCsv(request: Request, env: Env, campaignId: string): Promise<Response> {
  const adminEnv: AdminEnv = env;
  const missing = configurationMissing(adminEnv);
  if (missing.length) return Response.json({ error: 'ADMIN_CONFIGURATION_REQUIRED', message: 'The protected dashboard data connection is not configured.', missing }, { status: 503 });
  let viewer: AccessClaims;
  try { viewer = await authenticateAdmin(request, adminEnv); }
  catch { return Response.json({ error: 'UNAUTHORIZED', message: 'Cloudflare Access authentication is required.' }, { status: 401 }); }
  if (!campaignId || campaignId.length > 200) return Response.json({ error: 'INVALID_CAMPAIGN', message: 'The campaign identifier is invalid.' }, { status: 400 });
  try {
    const result = await queryJson(
      adminEnv,
      campaignStatusQuery(adminEnv.BQ_PROJECT_ID, adminEnv.BQ_DATASET),
      [stringParameter('campaign_id', campaignId)],
    ) as { campaign_name?: string; roster_rows?: Array<Record<string, unknown>> };
    if (!result.campaign_name) return Response.json({ error: 'CAMPAIGN_NOT_FOUND', message: 'That campaign was not found.' }, { status: 404 });
    const columns: Array<[string, string]> = [
      ['Campaign', 'campaign_name'], ['Campaign Month', 'campaign_month'], ['Doctor', 'doctor_name'],
      ['Email', 'email'], ['Practice', 'practice_name'], ['Topic', 'topic_title'], ['Current Status', 'current_status'],
      ['Invitation Sent At', 'invitation_sent_at'], ['Interview Started At', 'interview_started_at'],
      ['Interview Completed At', 'interview_completed_at'], ['Article ID', 'article_id'], ['Article Version', 'article_version'],
      ['Interview Completion Deadline', 'interview_deadline'], ['Doctor Review Deadline', 'doctor_review_deadline'],
      ['Published At', 'published_at'], ['Published URL', 'published_url'], ['On Hold for a Future Month', 'on_hold'],
    ];
    const lines = [
      columns.map(([label]) => csvCell(label)).join(','),
      ...(result.roster_rows ?? []).map((row) => columns.map(([, key]) => csvCell(row[key])).join(',')),
    ];
    const filenameId = campaignId.replace(/[^A-Za-z0-9_-]/g, '_').slice(0, 64) || 'campaign';
    return new Response(`\uFEFF${lines.join('\r\n')}`, {
      headers: {
        'Content-Type': 'text/csv; charset=utf-8',
        'Content-Disposition': `attachment; filename="aac-campaign-status-${filenameId}.csv"`,
        'Cache-Control': 'private, no-store',
      },
    });
  } catch (error) {
    console.error(JSON.stringify({ event: 'admin_campaign_status_export_failed', viewer: viewer.email ?? viewer.sub ?? 'unknown', campaignId, error: error instanceof Error ? error.message : String(error) }));
    return unavailable(error);
  }
}

// Final campaign CSV: one row per practice location in the campaign, showing the one article published for its website
// this month (locations that share a website share a blog page, so they share the row's article): the chosen doctor's
// article, else the practice article sent there. The chosen doctor article is the one furthest along (live, then on
// WordPress, then sending, marketing review, doctor review), earliest first; archived, "Do not use", failed, and held
// articles are not chosen and are listed under "Other articles for this website".
function campaignFinalQuery(project: string, dataset: string): string {
  const table = tableFactory(project, dataset);
  return `
WITH latest_articles AS (
  SELECT * FROM ${table('articles')} WHERE campaign_id = @campaign_id
  QUALIFY ROW_NUMBER() OVER (PARTITION BY COALESCE(interview_id, article_id) ORDER BY created_at DESC, article_id DESC) = 1
), work_item_decisions AS (
  SELECT entity_id, event_type, event_timestamp FROM ${table('workflow_events')}
  WHERE entity_type = 'work_item' AND STARTS_WITH(entity_id, CONCAT(@campaign_id, ':'))
    AND event_type IN ('work_item.archived', 'work_item.restored')
  QUALIFY ROW_NUMBER() OVER (PARTITION BY entity_id ORDER BY event_timestamp DESC) = 1
), holds AS (
  SELECT entity_id, event_type, JSON_VALUE(payload, '$.reason') AS reason FROM ${table('workflow_events')}
  WHERE entity_type = 'work_item' AND STARTS_WITH(entity_id, CONCAT(@campaign_id, ':'))
    AND event_type IN ('work_item.held', 'work_item.released')
  QUALIFY ROW_NUMBER() OVER (PARTITION BY entity_id ORDER BY event_timestamp DESC) = 1
), live_articles AS (
  SELECT e.entity_id, MAX(e.event_timestamp) AS live_at
  FROM ${table('workflow_events')} e
  LEFT JOIN (SELECT entity_id, MAX(event_timestamp) AS resent_at FROM ${table('workflow_events')}
    WHERE entity_type = 'article' AND event_type = 'article.resent_to_wordpress' GROUP BY entity_id) r ON r.entity_id = e.entity_id
  WHERE e.entity_type = 'article' AND e.event_type = 'article.marked_live'
    AND e.event_timestamp > COALESCE(r.resent_at, TIMESTAMP '1970-01-01')
  GROUP BY e.entity_id
), doctor_articles AS (
  SELECT a.article_id, a.status, a.published_url, a.created_at, la.live_at,
    CONCAT(d.doctor_name, IF(NULLIF(TRIM(d.credentials), '') IS NULL, '', CONCAT(', ', d.credentials))) AS doctor,
    COALESCE(t.topic_title, '') AS topic_title, ${siteKeySql('ap')} AS site_key,
    CONCAT(REGEXP_REPLACE(TRIM(ap.website_domain), r'/+$', ''), '/blog/', REGEXP_EXTRACT(a.published_url, r'/([^/?#]+)/?(?:[?#].*)?$'), '/') AS live_link,
    -- Archived: the newer of the interview's own decision and one made for the doctor's whole row.
    COALESCE(IF(COALESCE(w2.event_timestamp, TIMESTAMP '1970-01-01') >= COALESCE(w1.event_timestamp, TIMESTAMP '1970-01-01'),
      w2.event_type, w1.event_type) = 'work_item.archived', FALSE) AS archived,
    COALESCE(h.event_type = 'work_item.held', FALSE) AS held, h.reason AS hold_note,
    CASE WHEN la.live_at IS NOT NULL AND a.status = 'PUBLISHED' THEN 0 WHEN a.status = 'PUBLISHED' THEN 1
      WHEN a.status IN ('MARKETING_APPROVED', 'PUBLISHING') THEN 2
      WHEN a.status IN ('DOCTOR_APPROVED', 'DOCTOR_AUTO_APPROVED', 'MARKETING_REVIEW', 'MARKETING_CHANGES_REQUESTED') THEN 3
      ELSE 4 END AS stage_rank
  FROM latest_articles a
  JOIN ${table('doctors')} d ON d.doctor_id = a.doctor_id
  JOIN ${table('practices')} ap ON ap.practice_id = a.practice_id
  LEFT JOIN ${table('interviews')} ai ON ai.interview_id = a.interview_id
  LEFT JOIN ${table('campaign_topics')} t ON t.topic_id = ai.topic_id
  LEFT JOIN live_articles la ON la.entity_id = a.article_id
  LEFT JOIN work_item_decisions w1 ON w1.entity_id = CONCAT(a.campaign_id, ':', a.doctor_id)
  LEFT JOIN work_item_decisions w2 ON w2.entity_id = CONCAT(a.campaign_id, ':', a.doctor_id, ':', a.interview_id)
  LEFT JOIN holds h ON h.entity_id = CONCAT(a.campaign_id, ':', a.doctor_id, ':', a.interview_id)
  WHERE a.practice_id != 'practice_test_001'
    AND a.status NOT IN ('DO_NOT_USE', 'REJECTED') AND NOT REGEXP_CONTAINS(a.status, r'FAILED')
), chosen AS (
  SELECT * FROM doctor_articles WHERE NOT archived AND NOT held
  QUALIFY ROW_NUMBER() OVER (PARTITION BY site_key ORDER BY stage_rank, created_at, article_id) = 1
), others AS (
  SELECT da.site_key, STRING_AGG(CONCAT(da.doctor, ' (', da.topic_title, '): ',
      IF(da.archived, 'archived', IF(da.held, IF(NULLIF(TRIM(da.hold_note), '') IS NULL, 'on hold for a future month', CONCAT('on hold for a future month, ', da.hold_note)),
        LOWER(REPLACE(da.status, '_', ' '))))), '; ' ORDER BY da.created_at) AS other_articles
  FROM doctor_articles da LEFT JOIN chosen c ON c.article_id = da.article_id
  WHERE c.article_id IS NULL GROUP BY da.site_key
), ${practiceArticleSendsSql(table)}, practice_sites AS (
  SELECT ps.*, t.topic_title, sp.website_domain,
    CONCAT(REGEXP_REPLACE(TRIM(sp.website_domain), r'/+$', ''), '/blog/', REGEXP_EXTRACT(ps.published_url, r'/([^/?#]+)/?(?:[?#].*)?$'), '/') AS live_link
  FROM practice_sends ps
  LEFT JOIN ${table('campaign_topics')} t ON t.topic_id = ps.topic_id
  LEFT JOIN ${table('practices')} sp ON sp.practice_id = ps.practice_id
  WHERE TRUE
  QUALIFY ROW_NUMBER() OVER (PARTITION BY ps.site_key ORDER BY ps.requested_at DESC) = 1
), locations AS (
  SELECT DISTINCT p.practice_id, p.practice_name, p.website_domain, ${siteKeySql('p')} AS site_key
  FROM ${table('campaign_doctors')} cd
  JOIN ${table('doctors')} d ON d.doctor_id = cd.doctor_id
  JOIN ${table('practices')} p ON p.practice_id = d.practice_id
  WHERE cd.campaign_id = @campaign_id AND p.practice_id != 'practice_test_001'
), site_locations AS (
  SELECT site_key, ARRAY_AGG(STRUCT(practice_id, practice_name)) AS locs FROM locations GROUP BY site_key
), final_rows AS (
  SELECT l.practice_name, l.website_domain,
    COALESCE((SELECT STRING_AGG(o.practice_name, '; ' ORDER BY o.practice_name) FROM UNNEST(sl.locs) o
      WHERE o.practice_id != l.practice_id), '') AS shares_website_with,
    CASE WHEN c.article_id IS NOT NULL THEN 'Doctor article' WHEN ps.site_key IS NOT NULL THEN 'Practice article' ELSE 'None yet' END AS article_type,
    COALESCE(c.doctor, IF(ps.site_key IS NOT NULL, 'No author (practice article)', '')) AS doctor,
    COALESCE(c.topic_title, ps.topic_title, '') AS topic,
    CASE
      WHEN c.article_id IS NOT NULL THEN CASE c.stage_rank
        WHEN 0 THEN 'Published (live on the website)'
        WHEN 1 THEN 'On WordPress, waiting to be pushed live'
        WHEN 2 THEN 'Sending to WordPress'
        WHEN 3 THEN 'In marketing review'
        ELSE 'In doctor review' END
      WHEN ps.site_key IS NOT NULL THEN CASE
        WHEN ps.live_at IS NOT NULL AND ps.published_at IS NOT NULL AND ps.published_at >= ps.requested_at THEN 'Published (live on the website)'
        WHEN ps.published_at IS NOT NULL AND ps.published_at >= ps.requested_at THEN 'On WordPress, waiting to be pushed live'
        ELSE 'Sending to WordPress' END
      ELSE 'No article yet' END AS final_status,
    CASE
      WHEN c.article_id IS NOT NULL THEN CASE c.stage_rank
        WHEN 0 THEN ''
        WHEN 1 THEN 'Push live through Headless Hostman, then mark published'
        WHEN 2 THEN 'Check the dashboard if it is not on WordPress within 2 hours'
        WHEN 3 THEN 'Approve and send to WordPress'
        ELSE 'Doctor approves (or approve on their behalf)' END
      WHEN ps.site_key IS NOT NULL THEN CASE
        WHEN ps.live_at IS NOT NULL AND ps.published_at IS NOT NULL AND ps.published_at >= ps.requested_at THEN ''
        WHEN ps.published_at IS NOT NULL AND ps.published_at >= ps.requested_at THEN 'Push live through Headless Hostman, then mark published in Practice articles'
        ELSE 'Check Practice articles if it is not on WordPress within 30 minutes' END
      ELSE 'Send a practice article (Practice articles on the campaign card)' END AS next_step,
    COALESCE(IF(c.stage_rank <= 1, c.published_url, NULL), IF(ps.published_at IS NOT NULL, ps.published_url, NULL), '') AS wordpress_link,
    COALESCE(IF(c.stage_rank <= 1, c.live_link, NULL), IF(ps.published_at IS NOT NULL, ps.live_link, NULL), '') AS live_link,
    COALESCE(IF(c.stage_rank = 0, CAST(DATE(c.live_at, 'America/Chicago') AS STRING), NULL),
      IF(ps.live_at IS NOT NULL, CAST(DATE(ps.live_at, 'America/Chicago') AS STRING), NULL), '') AS marked_published_on,
    COALESCE(ot.other_articles, '') AS other_articles
  FROM locations l
  LEFT JOIN chosen c ON c.site_key = l.site_key
  LEFT JOIN practice_sites ps ON ps.site_key = l.site_key AND c.article_id IS NULL
  LEFT JOIN others ot ON ot.site_key = l.site_key
  LEFT JOIN site_locations sl ON sl.site_key = l.site_key
)
SELECT TO_JSON_STRING(STRUCT(
  (SELECT campaign_name FROM ${table('campaigns')} WHERE campaign_id = @campaign_id LIMIT 1) AS campaign_name,
  ARRAY(SELECT AS STRUCT * FROM final_rows ORDER BY practice_name) AS final_rows
)) AS payload;`;
}

export async function handleAdminCampaignFinalCsv(request: Request, env: Env, campaignId: string): Promise<Response> {
  const adminEnv: AdminEnv = env;
  const missing = configurationMissing(adminEnv);
  if (missing.length) return Response.json({ error: 'ADMIN_CONFIGURATION_REQUIRED', message: 'The protected dashboard data connection is not configured.', missing }, { status: 503 });
  let viewer: AccessClaims;
  try { viewer = await authenticateAdmin(request, adminEnv); }
  catch { return Response.json({ error: 'UNAUTHORIZED', message: 'Cloudflare Access authentication is required.' }, { status: 401 }); }
  if (!campaignId || campaignId.length > 200) return Response.json({ error: 'INVALID_CAMPAIGN', message: 'The campaign identifier is invalid.' }, { status: 400 });
  try {
    const result = await queryJson(adminEnv, campaignFinalQuery(adminEnv.BQ_PROJECT_ID, adminEnv.BQ_DATASET), [stringParameter('campaign_id', campaignId)]) as {
      campaign_name?: string; final_rows?: Array<Record<string, unknown>> };
    if (!result.campaign_name) return Response.json({ error: 'CAMPAIGN_NOT_FOUND', message: 'That campaign was not found.' }, { status: 404 });
    const columns: Array<[string, string]> = [
      ['Practice', 'practice_name'], ['Website', 'website_domain'], ['Shares Website With', 'shares_website_with'],
      ['Article Published', 'article_type'], ['Doctor', 'doctor'], ['Topic', 'topic'], ['Final Status', 'final_status'],
      ['Next Step', 'next_step'], ['WordPress Link', 'wordpress_link'], ['Live Website Link', 'live_link'],
      ['Marked Published On', 'marked_published_on'], ['Other Articles for This Website', 'other_articles'],
    ];
    const lines = [
      columns.map(([label]) => csvCell(label)).join(','),
      ...(result.final_rows ?? []).map((row) => columns.map(([, key]) => csvCell(row[key])).join(',')),
    ];
    const filenameId = campaignId.replace(/[^A-Za-z0-9_-]/g, '_').slice(0, 64) || 'campaign';
    return new Response(`﻿${lines.join('\r\n')}`, {
      headers: {
        'Content-Type': 'text/csv; charset=utf-8',
        'Content-Disposition': `attachment; filename="aac-campaign-final-${filenameId}.csv"`,
        'Cache-Control': 'private, no-store',
      },
    });
  } catch (error) {
    console.error(JSON.stringify({ event: 'admin_campaign_final_export_failed', viewer: viewer.email ?? viewer.sub ?? 'unknown', campaignId, error: error instanceof Error ? error.message : String(error) }));
    return unavailable(error);
  }
}

// Practice articles: one practice-voice article per campaign topic (no byline or doctor bio), written by workflow 27
// from the doctors' articles, for practices whose doctors did not record an interview. Read-only: returns the latest
// article (or failed attempt) per topic and the practices still without an interview, each assigned one topic in turn
// so the same article appears on as few websites as possible.
// Locations that share a website (and so a blog page) count as one practice: matched by their website domain without
// the scheme, "www." or path. A practice with no website stands alone.
function siteKeySql(alias: string): string {
  return `COALESCE(NULLIF(REGEXP_EXTRACT(LOWER(TRIM(${alias}.website_domain)), r'^(?:https?://)?(?:www\\.)?([^/?#:]+)'), ''), ${alias}.practice_id)`;
}

// Possible duplicates: articles for the same practice website in the same campaign. Locations that share a website share
// a blog page, so only one article a month should reach WordPress for it (removing one afterwards is a lot of work and
// breaks the slug). An article "competes" unless it is archived, "Do not use", rejected, failed, or held for a future
// month. Its own hold does not matter: a held article released later still competes with the one already sent. The
// shared test practice is exempt. The same rules guard the WordPress workflows (15, 21, 24 in n8n/).
function siteRivalsSql(table: (name: string) => string): string {
  return `site_article_rows AS (
  SELECT a.article_id, a.campaign_id, a.doctor_id, a.interview_id, a.practice_id, a.status, a.published_at, ${siteKeySql('sp')} AS site_key
  FROM (SELECT * FROM ${table('articles')} WHERE TRUE
    QUALIFY ROW_NUMBER() OVER (PARTITION BY COALESCE(interview_id, article_id) ORDER BY created_at DESC, article_id DESC) = 1) a
  JOIN ${table('practices')} sp ON sp.practice_id = a.practice_id
  WHERE a.practice_id != 'practice_test_001'
), site_work_decisions AS (
  SELECT entity_id, event_type, event_timestamp FROM ${table('workflow_events')}
  WHERE entity_type = 'work_item' AND event_type IN ('work_item.archived', 'work_item.restored')
  QUALIFY ROW_NUMBER() OVER (PARTITION BY entity_id ORDER BY event_timestamp DESC) = 1
), site_work_holds AS (
  SELECT entity_id, event_type FROM ${table('workflow_events')}
  WHERE entity_type = 'work_item' AND event_type IN ('work_item.held', 'work_item.released')
  QUALIFY ROW_NUMBER() OVER (PARTITION BY entity_id ORDER BY event_timestamp DESC) = 1
), site_active_articles AS (
  SELECT s.* FROM site_article_rows s
  LEFT JOIN site_work_decisions w1 ON w1.entity_id = CONCAT(s.campaign_id, ':', s.doctor_id)
  LEFT JOIN site_work_decisions w2 ON w2.entity_id = CONCAT(s.campaign_id, ':', s.doctor_id, ':', s.interview_id)
  LEFT JOIN site_work_holds h ON h.entity_id = CONCAT(s.campaign_id, ':', s.doctor_id, ':', s.interview_id)
  WHERE s.status NOT IN ('DO_NOT_USE', 'REJECTED') AND NOT REGEXP_CONTAINS(s.status, r'FAILED')
    AND COALESCE(IF(COALESCE(w2.event_timestamp, TIMESTAMP '1970-01-01') >= COALESCE(w1.event_timestamp, TIMESTAMP '1970-01-01'),
      w2.event_type, w1.event_type), '') != 'work_item.archived'
    AND COALESCE(h.event_type, '') != 'work_item.held'
), site_rivals AS (
  SELECT x.article_id, COUNT(*) AS rival_count
  FROM site_article_rows x
  JOIN site_active_articles r ON r.campaign_id = x.campaign_id AND r.site_key = x.site_key AND r.article_id != x.article_id
  GROUP BY x.article_id
), duplicate_cleared AS (
  -- An administrator confirmed this article is not a duplicate (for example a held article sent in a later month).
  SELECT DISTINCT entity_id AS article_id FROM ${table('workflow_events')}
  WHERE entity_type = 'article' AND event_type = 'article.duplicate_cleared'
)`;
}

function wordpressReadySql(alias: string): string {
  return `(${alias}.active = TRUE AND UPPER(COALESCE(${alias}.publisher_type, '')) = 'WORDPRESS'
      AND NULLIF(TRIM(${alias}.website_domain), '') IS NOT NULL
      AND NULLIF(TRIM(JSON_VALUE(SAFE.PARSE_JSON(${alias}.publisher_config_reference), '$.wordpress_base_url')), '') IS NOT NULL
      AND NULLIF(TRIM(JSON_VALUE(SAFE.PARSE_JSON(${alias}.publisher_config_reference), '$.credential_name')), '') IS NOT NULL
      AND UPPER(COALESCE(JSON_VALUE(SAFE.PARSE_JSON(${alias}.publisher_config_reference), '$.mapping_status'), '')) = 'VERIFIED')`;
}

// Practice article sends for a campaign, one row per practice website: when it was sent (approved), when it reached
// WordPress, and when the team marked it published. Shared by the Practice articles panel and the final CSV.
function practiceArticleSendsSql(table: (name: string) => string): string {
  return `practice_sends AS (
  SELECT s.entity_id, JSON_VALUE(s.payload, '$.topic_id') AS topic_id, JSON_VALUE(s.payload, '$.practice_id') AS practice_id,
    JSON_VALUE(s.payload, '$.site_key') AS site_key, s.event_timestamp AS requested_at,
    pub.published_url, pub.published_at, live.live_at
  FROM ${table('workflow_events')} s
  LEFT JOIN (
    SELECT entity_id, JSON_VALUE(payload, '$.published_url') AS published_url, event_timestamp AS published_at
    FROM ${table('workflow_events')} WHERE entity_type = 'practice_article' AND event_type = 'practice_article.published'
    QUALIFY ROW_NUMBER() OVER (PARTITION BY entity_id ORDER BY event_timestamp DESC) = 1
  ) pub ON pub.entity_id = s.entity_id
  LEFT JOIN (
    SELECT entity_id, MAX(event_timestamp) AS live_at FROM ${table('workflow_events')}
    WHERE entity_type = 'practice_article' AND event_type = 'practice_article.marked_live' GROUP BY entity_id
  ) live ON live.entity_id = s.entity_id
  WHERE s.entity_type = 'practice_article' AND s.event_type = 'practice_article.send_requested'
    AND JSON_VALUE(s.payload, '$.campaign_id') = @campaign_id
  QUALIFY ROW_NUMBER() OVER (PARTITION BY s.entity_id ORDER BY s.event_timestamp DESC) = 1
)`;
}

function practiceArticlesQuery(project: string, dataset: string): string {
  const table = tableFactory(project, dataset);
  return `
WITH topics AS (
  SELECT t.topic_id, t.topic_title, t.topic_sort_order, t.featured_image_source_url, t.featured_image_alt_text,
    JSON_VALUE(TO_JSON_STRING(t), '$.wordpress_slug') AS wordpress_slug
  FROM ${table('campaign_topics')} t
  WHERE t.campaign_id = @campaign_id AND t.active = TRUE
), latest_results AS (
  SELECT entity_id, event_type, event_timestamp, payload
  FROM ${table('workflow_events')}
  WHERE entity_type = 'campaign_topic' AND STARTS_WITH(entity_id, CONCAT(@campaign_id, ':'))
    AND event_type IN ('practice_article.generated', 'practice_article.failed')
  QUALIFY ROW_NUMBER() OVER (PARTITION BY entity_id, event_type ORDER BY event_timestamp DESC) = 1
), approvals AS (
  SELECT entity_id, MAX(event_timestamp) AS approved_at FROM ${table('workflow_events')}
  WHERE entity_type = 'campaign_topic' AND STARTS_WITH(entity_id, CONCAT(@campaign_id, ':')) AND event_type = 'practice_article.approved'
  GROUP BY entity_id
), campaign_practices AS (
  SELECT DISTINCT p.practice_id, p.practice_name, p.website_domain, ${siteKeySql('p')} AS site_key,
    ${wordpressReadySql('p')} AS publishing_ready
  FROM ${table('campaign_doctors')} cd
  JOIN ${table('doctors')} d ON d.doctor_id = cd.doctor_id
  JOIN ${table('practices')} p ON p.practice_id = d.practice_id
  WHERE cd.campaign_id = @campaign_id AND p.practice_id != 'practice_test_001' AND COALESCE(p.active, TRUE)
), participating AS (
  -- A website takes part when a doctor at any of its locations completed an interview of 300+ words in this campaign.
  SELECT DISTINCT ${siteKeySql('pp')} AS site_key
  FROM ${table('interviews')} pi
  JOIN ${table('doctors')} pd ON pd.doctor_id = pi.doctor_id
  JOIN ${table('practices')} pp ON pp.practice_id = pd.practice_id
  LEFT JOIN ${table('articles')} pa ON pa.interview_id = pi.interview_id
  WHERE pi.campaign_id = @campaign_id AND pi.completed_at IS NOT NULL
    AND ARRAY_LENGTH(REGEXP_EXTRACT_ALL(TRIM(COALESCE(pi.transcript, '')), r'\\S+')) >= 300
    AND COALESCE(pa.status, '') != 'DO_NOT_USE'
), ${practiceArticleSendsSql(table)}
SELECT TO_JSON_STRING(STRUCT(
  (SELECT campaign_name FROM ${table('campaigns')} WHERE campaign_id = @campaign_id LIMIT 1) AS campaign_name,
  (SELECT MAX(event_timestamp) FROM ${table('workflow_events')}
    WHERE entity_type = 'campaign' AND entity_id = @campaign_id AND event_type = 'practice_articles.requested') AS requested_at,
  ARRAY(SELECT AS STRUCT t.topic_id, t.topic_title, t.topic_sort_order, t.featured_image_source_url, t.featured_image_alt_text,
      t.wordpress_slug, g.event_timestamp AS generated_at, TO_JSON_STRING(g.payload) AS generated_payload,
      f.event_timestamp AS failed_at, JSON_VALUE(f.payload, '$.error') AS failed_reason, ap.approved_at
    FROM topics t
    LEFT JOIN approvals ap ON ap.entity_id = CONCAT(@campaign_id, ':', t.topic_id)
    LEFT JOIN latest_results g ON g.entity_id = CONCAT(@campaign_id, ':', t.topic_id) AND g.event_type = 'practice_article.generated'
    LEFT JOIN latest_results f ON f.entity_id = CONCAT(@campaign_id, ':', t.topic_id) AND f.event_type = 'practice_article.failed'
    ORDER BY t.topic_sort_order) AS topics,
  ARRAY(SELECT AS STRUCT practice_id, practice_name, website_domain, site_key, publishing_ready FROM campaign_practices
    WHERE site_key NOT IN (SELECT site_key FROM participating) ORDER BY practice_name, practice_id) AS practices,
  ARRAY(SELECT AS STRUCT topic_id, practice_id, site_key, requested_at, published_url, published_at, live_at FROM practice_sends) AS sends
)) AS payload;`;
}

type PracticeArticleTopicRow = { topic_id: string; topic_title: string; topic_sort_order?: number | string; featured_image_source_url?: string | null;
  featured_image_alt_text?: string | null; wordpress_slug?: string | null; generated_at?: string | null; generated_payload?: string | null;
  failed_at?: string | null; failed_reason?: string | null; approved_at?: string | null };
type PracticeRow = { practice_id: string; practice_name: string | null; website_domain: string | null; site_key: string; publishing_ready: boolean };
type PracticeSendRow = { topic_id: string; practice_id: string; site_key: string; requested_at: string; published_url?: string | null;
  published_at?: string | null; live_at?: string | null };

// Practices without a doctor interview, grouped into websites (locations sharing a website share a blog page, so they get
// one practice article). Each website is assigned one topic in turn (alphabetically), unless an article was already sent
// there, which keeps its topic. The article is sent to the location that was sent it before, else the first location
// with a verified WordPress setup.
function practiceArticleSites(practices: PracticeRow[], sends: PracticeSendRow[], topicIds: string[]) {
  const groups = new Map<string, PracticeRow[]>();
  for (const practice of practices) groups.set(practice.site_key, [...(groups.get(practice.site_key) ?? []), practice]);
  return [...groups.values()].map((locations, index) => {
    const send = sends.filter((entry) => entry.site_key === locations[0].site_key)
      .sort((a, b) => String(b.requested_at).localeCompare(String(a.requested_at)))[0] ?? null;
    const target = locations.find((location) => location.practice_id === send?.practice_id)
      ?? locations.find((location) => location.publishing_ready) ?? locations[0];
    return {
      site_key: locations[0].site_key,
      website_domain: target.website_domain,
      practice_names: locations.map((location) => location.practice_name ?? location.practice_id),
      practice_id: send?.practice_id ?? target.practice_id,
      publishing_ready: Boolean(send) || target.publishing_ready,
      topic_id: send?.topic_id ?? (topicIds.length ? topicIds[index % topicIds.length] : null),
      sent: send ? { requested_at: send.requested_at, published_url: send.published_url ?? null, published_at: send.published_at ?? null, live_at: send.live_at ?? null } : null,
    };
  });
}

export async function handleAdminPracticeArticles(request: Request, env: Env, campaignId: string): Promise<Response> {
  const adminEnv: AdminEnv = env;
  const missing = configurationMissing(adminEnv);
  if (missing.length) return Response.json({ error: 'ADMIN_CONFIGURATION_REQUIRED', message: 'The protected dashboard data connection is not configured.', missing }, { status: 503 });
  let viewer: AccessClaims;
  try { viewer = await authenticateAdmin(request, adminEnv); }
  catch { return Response.json({ error: 'UNAUTHORIZED', message: 'Cloudflare Access authentication is required.' }, { status: 401 }); }
  if (!campaignId || campaignId.length > 200) return Response.json({ error: 'INVALID_CAMPAIGN', message: 'The campaign identifier is invalid.' }, { status: 400 });
  try {
    const result = await queryJson(adminEnv, practiceArticlesQuery(adminEnv.BQ_PROJECT_ID, adminEnv.BQ_DATASET), [stringParameter('campaign_id', campaignId)]) as {
      campaign_name?: string; requested_at?: string | null; topics?: PracticeArticleTopicRow[];
      practices?: PracticeRow[]; sends?: PracticeSendRow[] };
    if (!result.campaign_name) return Response.json({ error: 'CAMPAIGN_NOT_FOUND', message: 'That campaign was not found.' }, { status: 404 });
    const topics = (result.topics ?? []).map((topic) => {
      let article: Record<string, unknown> | null = null;
      try { article = topic.generated_payload ? JSON.parse(topic.generated_payload) as Record<string, unknown> : null; } catch { article = null; }
      const failedIsNewer = Boolean(topic.failed_at && (!topic.generated_at || topic.failed_at > topic.generated_at));
      return {
        topic_id: topic.topic_id,
        topic_title: topic.topic_title,
        featured_image_source_url: topic.featured_image_source_url ?? '',
        featured_image_alt_text: topic.featured_image_alt_text ?? '',
        wordpress_slug: topic.wordpress_slug ?? '',
        generated_at: topic.generated_at ?? null,
        source_count: article ? Number(article.source_count ?? 0) : 0,
        article_html: article ? String(article.article_html ?? '') : '',
        review_document_markdown: article ? String(article.review_document_markdown ?? '') : '',
        metadata: article && article.metadata && typeof article.metadata === 'object' ? article.metadata : {},
        failed_at: failedIsNewer ? topic.failed_at : null,
        failed_reason: failedIsNewer ? topic.failed_reason ?? 'The article could not be written.' : null,
        approved_at: topic.approved_at ?? null,
      };
    });
    // Each website without an interview gets one topic in turn (alphabetical by practice), spreading every article
    // across as few websites as possible.
    const sites = practiceArticleSites(result.practices ?? [], result.sends ?? [], topics.map((topic) => topic.topic_id));
    return Response.json({ campaign_id: campaignId, campaign_name: result.campaign_name, requested_at: result.requested_at ?? null, topics, sites },
      { headers: { 'Cache-Control': 'private, no-store' } });
  } catch (error) {
    console.error(JSON.stringify({ event: 'admin_practice_articles_failed', viewer: viewer.email ?? viewer.sub ?? 'unknown', campaignId, error: error instanceof Error ? error.message : String(error) }));
    return unavailable(error);
  }
}

export async function handleAdminWorkItem(request: Request, env: Env, campaignId: string, doctorId: string, interviewId = ''): Promise<Response> {
  const adminEnv: AdminEnv = env;
  const missing = configurationMissing(adminEnv);
  if (missing.length) return Response.json({ error: 'ADMIN_CONFIGURATION_REQUIRED', message: 'The protected dashboard data connection is not configured.', missing }, { status: 503 });
  let viewer: AccessClaims;
  try { viewer = await authenticateAdmin(request, adminEnv); }
  catch { return Response.json({ error: 'UNAUTHORIZED', message: 'Cloudflare Access authentication is required.' }, { status: 401 }); }
  if (!campaignId || !doctorId || campaignId.length > 200 || doctorId.length > 200 || interviewId.length > 200) return Response.json({ error: 'INVALID_WORK_ITEM', message: 'The work item identifier is invalid.' }, { status: 400 });
  try {
    const detail = await queryJson(adminEnv, workItemDetailQuery(adminEnv.BQ_PROJECT_ID, adminEnv.BQ_DATASET), [stringParameter('campaign_id', campaignId), stringParameter('doctor_id', doctorId), stringParameter('interview_id', interviewId)]);
    return Response.json({ viewer: { email: viewer.email ?? null }, capabilities: capabilities(viewer, adminEnv), detail }, { headers: { 'Cache-Control': 'private, no-store' } });
  } catch (error) {
    console.error(JSON.stringify({ event: 'admin_work_item_failed', viewer: viewer.email ?? viewer.sub ?? 'unknown', campaignId, doctorId, error: error instanceof Error ? error.message : String(error) }));
    return unavailable(error);
  }
}

export async function handleAdminCommand(request: Request, env: Env): Promise<Response> {
  const adminEnv: AdminEnv = env;
  let viewer: AccessClaims;
  try { viewer = await authenticateAdmin(request, adminEnv); }
  catch { return Response.json({ error: 'UNAUTHORIZED', message: 'Cloudflare Access authentication is required.' }, { status: 401 }); }
  if (!viewer.email || !actionEmails(adminEnv).includes(viewer.email)) return Response.json({ error: 'FORBIDDEN', message: 'Your account has read-only access.' }, { status: 403 });
  if (!adminEnv.ADMIN_COMMAND_SECRET || !adminEnv.ADMIN_COMMAND_PATH) return Response.json({ error: 'ADMIN_ACTIONS_NOT_CONFIGURED', message: 'The audited n8n command workflow is not connected yet.' }, { status: 503 });
  let body: unknown;
  try { body = await request.json(); } catch { return Response.json({ error: 'INVALID_REQUEST', message: 'A JSON command body is required.' }, { status: 400 }); }
  if (!body || typeof body !== 'object') return Response.json({ error: 'INVALID_REQUEST', message: 'A JSON command body is required.' }, { status: 400 });
  const command = body as Record<string, unknown>;
  if (!(ADMIN_ACTIONS as readonly string[]).includes(String(command.action))) return Response.json({ error: 'INVALID_ACTION', message: 'This administrative action is not supported.' }, { status: 400 });
  const idempotencyKey = request.headers.get('Idempotency-Key');
  if (!idempotencyKey || idempotencyKey.length > 100) return Response.json({ error: 'IDEMPOTENCY_KEY_REQUIRED', message: 'A valid idempotency key is required.' }, { status: 400 });
  try {
    const upstream = new URL(adminEnv.ADMIN_COMMAND_PATH, adminEnv.N8N_BASE_URL);
    const response = await fetch(upstream, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', 'X-AAC-Admin-Secret': adminEnv.ADMIN_COMMAND_SECRET },
      body: JSON.stringify({ ...command, actor_email: viewer.email, idempotency_key: idempotencyKey, requested_at: new Date().toISOString() }),
    });
    const raw = await response.text();
    if (!response.ok) {
      let message = `The n8n command workflow failed with HTTP ${response.status}.`;
      if (raw.trim()) {
        try {
          const parsed = JSON.parse(raw) as { message?: unknown; error?: unknown };
          message = String(parsed.message ?? parsed.error ?? message);
        } catch {
          message = raw.slice(0, 500);
        }
      }
      console.error(JSON.stringify({ event: 'admin_command_upstream_failed', viewer: viewer.email, action: command.action, status: response.status, message }));
      return Response.json({ error: 'N8N_COMMAND_FAILED', message, upstream_status: response.status }, { status: 502, headers: { 'Cache-Control': 'no-store' } });
    }
    if (!raw.trim()) {
      console.error(JSON.stringify({ event: 'admin_command_empty_response', viewer: viewer.email, action: command.action, status: response.status }));
      return Response.json({
        error: 'N8N_EMPTY_RESPONSE',
        message: 'The n8n command workflow returned an empty response, so the result is not confirmed. Check the workflow 24 execution in n8n before retrying.',
      }, { status: 502, headers: { 'Cache-Control': 'no-store' } });
    }
    return new Response(raw, { status: response.status, statusText: response.statusText,
      headers: { 'Content-Type': response.headers.get('Content-Type') ?? 'application/json', 'Cache-Control': 'no-store' } });
  } catch (error) {
    console.error(JSON.stringify({ event: 'admin_command_failed', viewer: viewer.email, action: command.action, error: error instanceof Error ? error.message : String(error) }));
    return Response.json({ error: 'ADMIN_COMMAND_UNAVAILABLE', message: 'The workflow command service is temporarily unavailable.' }, { status: 502 });
  }
}

// Pre-launch campaign checks: featured image links open as images, and WordPress slugs are not already in use (in
// earlier campaigns, published articles, or as a live page at <practice website>/blog/<slug>/ for any
// selected practice). Returns warnings only; the team can still choose to launch.
function campaignChecksQuery(project: string, dataset: string): string {
  const table = tableFactory(project, dataset);
  return `
WITH slugs AS (SELECT DISTINCT LOWER(slug) AS slug FROM UNNEST(JSON_VALUE_ARRAY(PARSE_JSON(@slugs_json))) slug WHERE NULLIF(TRIM(slug), '') IS NOT NULL),
topic_uses AS (
  -- Read the slug through TO_JSON_STRING: the wordpress_slug column is only added when the first campaign with slugs launches.
  SELECT LOWER(JSON_VALUE(TO_JSON_STRING(t), '$.wordpress_slug')) AS slug, STRING_AGG(DISTINCT c.campaign_name, ', ' LIMIT 3) AS used_by
  FROM ${table('campaign_topics')} t JOIN ${table('campaigns')} c ON c.campaign_id = t.campaign_id
  WHERE LOWER(JSON_VALUE(TO_JSON_STRING(t), '$.wordpress_slug')) IN (SELECT slug FROM slugs)
  GROUP BY 1
),
published_uses AS (
  SELECT LOWER(REGEXP_EXTRACT(published_url, r'/([^/?#]+)/?(?:[?#].*)?$')) AS slug, COUNT(*) AS article_count
  FROM ${table('articles')}
  WHERE published_url IS NOT NULL AND LOWER(REGEXP_EXTRACT(published_url, r'/([^/?#]+)/?(?:[?#].*)?$')) IN (SELECT slug FROM slugs)
  GROUP BY 1
),
sites AS (
  SELECT DISTINCT p.practice_name, REGEXP_REPLACE(TRIM(p.website_domain), r'/+$', '') AS website
  FROM ${table('doctors')} d JOIN ${table('practices')} p ON p.practice_id = d.practice_id
  WHERE d.doctor_id IN UNNEST(JSON_VALUE_ARRAY(PARSE_JSON(@doctor_ids_json))) AND NULLIF(TRIM(p.website_domain), '') IS NOT NULL
)
SELECT TO_JSON_STRING(STRUCT(
  ARRAY(SELECT AS STRUCT slug, used_by FROM topic_uses) AS topic_uses,
  ARRAY(SELECT AS STRUCT slug, article_count FROM published_uses) AS published_uses,
  ARRAY(SELECT AS STRUCT practice_name, website FROM sites ORDER BY practice_name LIMIT 250) AS sites
)) AS payload;`;
}

async function fetchWithTimeout(url: string, init: RequestInit, ms: number): Promise<Response | null> {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), ms);
  try { return await fetch(url, { ...init, signal: controller.signal, redirect: 'follow' }); }
  catch { return null; }
  finally { clearTimeout(timer); }
}

export async function handleAdminCampaignChecks(request: Request, env: Env): Promise<Response> {
  const adminEnv: AdminEnv = env;
  let viewer: AccessClaims;
  try { viewer = await authenticateAdmin(request, adminEnv); }
  catch { return Response.json({ error: 'UNAUTHORIZED', message: 'Cloudflare Access authentication is required.' }, { status: 401 }); }
  if (!viewer.email || !actionEmails(adminEnv).includes(viewer.email)) return Response.json({ error: 'FORBIDDEN', message: 'Your account has read-only access.' }, { status: 403 });
  let body: { topics?: Array<{ title?: string; featured_image_source_url?: string; wordpress_slug?: string }>; doctor_ids?: string[] };
  try { body = await request.json(); } catch { return Response.json({ error: 'INVALID_REQUEST', message: 'The checks request was not valid.' }, { status: 400 }); }
  const topics = Array.isArray(body.topics) ? body.topics.slice(0, 3) : [];
  const doctorIds = Array.isArray(body.doctor_ids) ? body.doctor_ids.map(String).slice(0, 200) : [];
  const warnings: string[] = [];

  // 1. Each distinct featured image link must open as an image.
  const images = [...new Set(topics.map((topic) => String(topic.featured_image_source_url ?? '').trim()).filter((url) => url.startsWith('https://apexparent.hostmanpowered.com/wp-content/uploads/')))];
  await Promise.all(images.map(async (url) => {
    const response = await fetchWithTimeout(url, { method: 'GET', headers: { Range: 'bytes=0-0' } }, 8000);
    const type = response?.headers.get('content-type') ?? '';
    if (!response || !(response.ok || response.status === 206) || !type.startsWith('image/')) {
      const which = topics.map((topic, index) => (topic.featured_image_source_url === url ? index + 1 : 0)).filter(Boolean).join(' and ');
      warnings.push(`Topic ${which}: the featured image link did not open as an image${response ? ` (the site answered ${response.status}${type ? `, ${type.split(';')[0]}` : ''})` : ' (no answer)'}. Check the Media Library file URL.`);
    }
  }));

  // 2. Slugs already used by earlier campaigns or articles, or as a live page on a selected practice's site.
  const slugs = [...new Set(topics.map((topic) => String(topic.wordpress_slug ?? '').trim().toLowerCase()).filter(Boolean))];
  if (slugs.length) {
    try {
      const result = await queryJson(adminEnv, campaignChecksQuery(adminEnv.BQ_PROJECT_ID, adminEnv.BQ_DATASET),
        [stringParameter('slugs_json', JSON.stringify(slugs)), stringParameter('doctor_ids_json', JSON.stringify(doctorIds))]) as {
          topic_uses?: Array<{ slug: string; used_by: string }>; published_uses?: Array<{ slug: string; article_count: number }>; sites?: Array<{ practice_name: string; website: string }>;
        };
      for (const use of result.topic_uses ?? []) warnings.push(`The slug "${use.slug}" was already used by an earlier campaign (${use.used_by}).`);
      for (const use of result.published_uses ?? []) warnings.push(`The slug "${use.slug}" is already used by ${use.article_count} published article${Number(use.article_count) === 1 ? '' : 's'}.`);
      const pages = (result.sites ?? []).flatMap((site) => slugs.map((slug) => ({ ...site, slug, url: `${site.website}/blog/${slug}/` })))
        .filter((page) => /^https:\/\//.test(page.url));
      const taken: string[] = [];
      let unreachable = 0;
      for (let index = 0; index < pages.length; index += 10) {
        await Promise.all(pages.slice(index, index + 10).map(async (page) => {
          const response = await fetchWithTimeout(page.url, { method: 'GET' }, 6000);
          if (!response) { unreachable += 1; return; }
          // Only a real page at that address counts (not a redirect to the blog list or home page).
          let finalPath = '';
          try { finalPath = new URL(response.url || page.url).pathname.replace(/\/+$/, ''); } catch { finalPath = ''; }
          if (response.ok && finalPath.endsWith(`/blog/${page.slug}`)) taken.push(`${page.practice_name}: ${page.url}`);
        }));
      }
      if (unreachable) warnings.push(`${unreachable} practice site${unreachable === 1 ? '' : 's'} could not be checked for an existing page with this slug.`);
      if (taken.length) warnings.push(`A blog page already exists at this address on ${taken.length} selected practice site${taken.length === 1 ? '' : 's'}: ${taken.slice(0, 8).join('; ')}${taken.length > 8 ? '; and more' : ''}. Choose a different slug, or launch anyway if that page should be replaced.`);
    } catch (error) {
      warnings.push(`The slug check could not finish (${error instanceof Error ? error.message : 'unknown error'}). You can still launch.`);
    }
  }
  return Response.json({ warnings, checked: { images: images.length, slugs: slugs.length } }, { headers: { 'Cache-Control': 'private, no-store' } });
}
