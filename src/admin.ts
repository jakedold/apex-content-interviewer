import './admin.css';
import { labelShortcodesInHtml } from './shortcodes';

type Campaign = {
  campaign_id: string;
  campaign_name: string;
  campaign_month: string;
  status: string;
  require_marketing_approval: boolean;
  preview_only: boolean;
  created_at: string;
  launched_at: string | null;
  invitation_send_at: string | null;
  interview_deadline: string | null;
  first_invitation_sent_at: string | null;
  archived_at: string | null;
  doctor_count: number | string;
  interview_count: number | string;
  article_count: number | string;
  published_count: number | string;
  issue_count: number | string;
};

type CampaignTemplateTopic = {
  topic_title: string;
  featured_image_source_url: string | null;
  featured_image_alt_text: string | null;
  wordpress_slug?: string | null;
  topic_sort_order: number | string;
};

type CampaignTemplateRecipient = {
  doctor_id: string;
  doctor_name: string;
  email: string | null;
  practice_id: string | null;
};

type CampaignTemplate = {
  campaign_id: string;
  campaign_name: string;
  campaign_month: string;
  audience: 'Linked doctors' | 'Presentation preview';
  practice_id: string | null;
  training_resource_url: string | null;
  send_doctor_review_reminders: boolean | null;
  interview_reminders?: string | null;
  topics: CampaignTemplateTopic[];
  recipients: CampaignTemplateRecipient[];
};

type CampaignTemplateResponse = {
  viewer: { email: string | null };
  template: CampaignTemplate;
};

type WorkItem = {
  work_item_id: string;
  campaign_id: string;
  campaign_name: string;
  doctor_id: string;
  doctor_name: string;
  credentials: string | null;
  practice_name: string | null;
  // Website domain (locations that share a website share a blog page, so they count as one practice).
  site_key?: string | null;
  article_id: string;
  topic_title: string;
  status: string;
  published_url: string;
  // Marked live on the website (pushed through Headless Hostman) in the last 30 days.
  live_on_website?: boolean;
  transcript_words?: number | null;
  updated_at: string | null;
  urgency: 'error' | 'attention' | 'complete' | 'active';
  current_version?: number | null;
  require_marketing_approval?: boolean;
  marketing_auto_approved?: boolean;
  doctor_auto_approved?: boolean;
  archived?: boolean;
  archive_reason?: string | null;
  do_not_use?: boolean;
  // Held for a future month's publishing (marked by the team). Reviews continue; the team does not push it live yet.
  held?: boolean;
  hold_note?: string | null;
  held_at?: string | null;
  interview_id?: string;
  interview_completed_at?: string | null;
  // Possible duplicate: other articles competing for the same website in this campaign (not archived, "Do not use",
  // failed, or held), and whether an administrator confirmed this one is not a duplicate.
  site_rival_count?: number | null;
  duplicate_cleared?: boolean;
  // Articles this doctor had published on this website in earlier campaigns (sent through this app).
  doctor_site_articles?: number | null;
  doctor_site_last_published_at?: string | null;
  // An interview saved as the doctor went (every 15 seconds) but never submitted with End Interview.
  unsubmitted_words?: number | null;
  unsubmitted_saved_at?: string | null;
};

type WorkflowEvent = {
  event_id: string;
  entity_type: string;
  entity_id: string;
  event_type: string;
  event_timestamp: string;
  source_system: string | null;
  workflow_execution_id: string | null;
  severity: 'error' | 'success' | 'info';
  payload?: string | null;
};

type CommunicationFailure = {
  communication_id: string;
  doctor_id: string;
  article_id: string | null;
  campaign_id: string | null;
  communication_type: string;
  channel: string;
  recipient: string | null;
  status: string;
  sent_at: string | null;
};

type CampaignLaunchPractice = {
  practice_id: string;
  practice_name: string;
  website_domain: string | null;
  publisher_type: string | null;
};

type CampaignLaunchDoctor = {
  doctor_id: string;
  doctor_name: string;
  credentials: string | null;
  email: string | null;
  practice_id: string;
  practice_name: string;
  website_domain: string | null;
  publishing_ready: boolean;
};

type Overview = {
  generated_at: string;
  campaign_launch_options: {
    practices: CampaignLaunchPractice[];
    doctors: CampaignLaunchDoctor[];
  };
  summary: {
    active_campaigns: number | string;
    open_work_items: number | string;
    errors_24h: number | string;
    published_30d: number | string;
  };
  campaigns: Campaign[];
  work_queue: WorkItem[];
  recent_events: WorkflowEvent[];
  communication_failures: CommunicationFailure[];
  roster_sync?: { synced_at: string; warnings: string[] } | null;
};

type AdminResponse = {
  viewer: { email: string | null };
  capabilities: {
    readOnly: boolean;
    actionsEnabled: boolean;
    actionApiVersion: string;
    role: 'administrator' | 'viewer';
    enabledActions: string[];
  };
  access: {
    signInProvider: string;
    signInManagementUrl: string | null;
    roleManagementUrl: string | null;
    actionAdministrators: string[];
  };
  overview: Overview;
};

type WorkItemDetail = {
  topics?: Array<{ topic_id: string; topic_title: string; topic_sort_order: number; approved: boolean }>;
  item: {
    live_url?: string | null;
    transcript_words?: number | null;
    campaign_id: string;
    campaign_name: string;
    campaign_month: string;
    require_marketing_approval: boolean;
    doctor_id: string;
    doctor_name: string;
    credentials: string | null;
    email: string | null;
    practice_id: string | null;
    practice_name: string | null;
    website_domain: string | null;
    publisher_type: string | null;
    campaign_doctor_status: string;
    invited_at: string | null;
    interview_id: string | null;
    topic_id: string | null;
    interview_status: string | null;
    started_at: string | null;
    completed_at: string | null;
    topic_title: string | null;
    topic_description: string | null;
    article_id: string | null;
    article_status: string | null;
    current_version: number | null;
    article_created_at: string | null;
    doctor_review_deadline: string | null;
    doctor_approved_at: string | null;
    marketing_approved_at: string | null;
    published_at: string | null;
    published_url: string | null;
    version_type: string | null;
    version_created_at: string | null;
  };
  transcript: string | null;
  article_content: string | null;
  versions: Array<{ version_number: number; version_type: string; revision_instruction: string | null; created_at: string; created_by: string }>;
  approvals: Array<{ approval_id: string; approval_type: string; status: string; requested_at: string; deadline: string | null; responded_at: string | null; response: string | null }>;
  communications: Array<{ communication_id: string; communication_type: string; channel: string; recipient: string | null; status: string; sent_at: string | null; delivered_at: string | null }>;
  events: WorkflowEvent[];
  // The longest interview the doctor saved as they went in this campaign but never submitted.
  saved_progress?: { interview_id: string; topic_id: string | null; words: number | null; transcript: string | null; saved_at: string } | null;
};

type WorkItemDetailResponse = Pick<AdminResponse, 'viewer' | 'capabilities'> & { detail: WorkItemDetail };

type ApiError = {
  error?: string;
  message?: string;
  missing?: string[];
};

const appElement = document.querySelector<HTMLDivElement>('#app');
if (!appElement) throw new Error('App container not found.');
const app = appElement;

let adminData: AdminResponse | null = null;
let queueFilter = 'active';
let queueCampaign = 'all';
let queuePage = 0;
let queueSearch = '';
// Work items selected in the queue for a bulk action (next step, archive, do not use, restore).
const selectedWorkItems = new Set<string>();
let campaignArchiveFilter: 'active' | 'archived' = 'active';
let campaignSort: 'month_desc' | 'month_asc' | 'name_asc' = 'month_desc';

function escapeHtml(value: unknown): string {
  return String(value ?? '')
    .replaceAll('&', '&amp;')
    .replaceAll('<', '&lt;')
    .replaceAll('>', '&gt;')
    .replaceAll('"', '&quot;')
    .replaceAll("'", '&#039;');
}

function numberValue(value: number | string | null | undefined): number {
  const parsed = Number(value ?? 0);
  return Number.isFinite(parsed) ? parsed : 0;
}

function formatDate(value: string | null | undefined, includeTime = false): string {
  if (!value) return 'Not recorded';
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) return value;
  return new Intl.DateTimeFormat('en-US', {
    month: 'short',
    day: 'numeric',
    year: 'numeric',
    ...(includeTime ? { hour: 'numeric', minute: '2-digit' } : {}),
  }).format(date);
}

function campaignSendLabel(campaign: Campaign): string {
  if (campaign.first_invitation_sent_at) {
    return `Sent ${formatDate(campaign.first_invitation_sent_at, true)}`;
  }
  if (campaign.invitation_send_at) {
    return `Scheduled ${formatDate(campaign.invitation_send_at, true)}`;
  }
  return 'Invitations not sent';
}

function campaignMonthLabel(value: string): string {
  const date = new Date(`${value.slice(0, 10)}T12:00:00Z`);
  if (Number.isNaN(date.getTime())) return value;
  return new Intl.DateTimeFormat('en-US', { month: 'long', year: 'numeric', timeZone: 'UTC' }).format(date);
}

function titleCase(value: string): string {
  return value
    .toLowerCase()
    .replaceAll('_', ' ')
    .replaceAll('.', ' ')
    .replace(/\b\w/g, (letter) => letter.toUpperCase());
}

function statusTone(status: string): string {
  const normalized = status.toUpperCase();
  if (/(FAILED|ERROR|REJECTED|ABANDONED)/.test(normalized)) return 'danger';
  if (/(REVIEW|REVISION|HOLD|PENDING)/.test(normalized)) return 'warning';
  if (/(PUBLISHED|APPROVED|COMPLETED|SENT|DELIVERED|LIVE_ON_WEBSITE)/.test(normalized)) return 'success';
  return 'info';
}

function statusPill(status: string): string {
  return `<span class="admin-status admin-status-${statusTone(status)}">${escapeHtml(titleCase(status))}</span>`;
}

function renderLoading(): void {
  document.title = 'Content Operations | Apex Dental Partners';
  app.innerHTML = `
    <main class="admin-loading">
      <img src="/brand/color_landscape.svg" alt="Apex Dental Partners" />
      <div class="admin-spinner" aria-hidden="true"></div>
      <h1>Loading content operations</h1>
      <p>Reading the latest campaign and workflow state from BigQuery.</p>
    </main>`;
}

function renderConfiguration(error: ApiError): void {
  const fields = (error.missing ?? []).map((field) => `<li><code>${escapeHtml(field)}</code></li>`).join('');
  app.innerHTML = `
    <main class="admin-setup-page">
      <section class="admin-setup-card">
        <img src="/brand/color_landscape.svg" alt="Apex Dental Partners" />
        <span class="admin-kicker">Content operations</span>
        <h1>The dashboard foundation is ready.</h1>
        <p>${escapeHtml(error.message ?? 'Protected data access still needs to be configured.')}</p>
        <div class="admin-setup-list">
          <h2>Configuration still needed</h2>
          <ul>${fields}</ul>
        </div>
        <p class="admin-muted">No alternate database or sample production data has been created. Once these values are supplied, this page reads directly from the existing BigQuery system of record.</p>
      </section>
    </main>`;
}

function renderFailure(error: ApiError, status: number): void {
  const authFailure = status === 401 || error.error === 'UNAUTHORIZED';
  app.innerHTML = `
    <main class="admin-setup-page">
      <section class="admin-setup-card">
        <img src="/brand/color_landscape.svg" alt="Apex Dental Partners" />
        <span class="admin-kicker">${authFailure ? 'Protected dashboard' : 'Data connection issue'}</span>
        <h1>${authFailure ? 'Sign-in is required.' : 'The dashboard could not load.'}</h1>
        <p>${escapeHtml(error.message ?? 'Please try again in a moment.')}</p>
        <button class="admin-primary-button" id="retry-admin" type="button">Try again</button>
      </section>
    </main>`;
  document.querySelector<HTMLButtonElement>('#retry-admin')?.addEventListener('click', () => void initializeAdmin());
}

// Rows the latest hourly doctor sync skipped or adjusted, so the team can fix them in the roster workbook.
function rosterSyncNotice(data: AdminResponse): string {
  const sync = data.overview.roster_sync;
  const warnings = (sync?.warnings ?? []).filter(Boolean);
  if (!sync || !warnings.length) return '';
  return `<div class="admin-auto-approval-notice admin-roster-notice" role="note">
    <strong>Doctor sync: ${warnings.length} row${warnings.length === 1 ? '' : 's'} in the roster workbook need${warnings.length === 1 ? 's' : ''} attention</strong>
    <p>The hourly sync on ${escapeHtml(formatDate(sync.synced_at, true))} skipped or adjusted these rows; everything else synced normally. Fix them on the Doctor Profiles tab and the next hourly sync picks up the change.</p>
    <ul>${warnings.slice(0, 20).map((warning) => `<li>${escapeHtml(warning)}</li>`).join('')}</ul>
  </div>`;
}

function renderSummary(data: AdminResponse): string {
  const summary = data.overview.summary;
  return `${rosterSyncNotice(data)}
    <section class="admin-summary-grid" aria-label="Content operations summary">
      <article class="admin-summary-card">
        <span>Active campaigns</span><strong>${numberValue(summary.active_campaigns)}</strong>
        <small>Ready, launched, or active</small>
      </article>
      <article class="admin-summary-card">
        <span>Open work items</span><strong>${numberValue(summary.open_work_items)}</strong>
        <small>Across every workflow stage</small>
      </article>
      <article class="admin-summary-card ${numberValue(summary.errors_24h) ? 'admin-summary-alert' : ''}">
        <span>Errors in 24 hours</span><strong>${numberValue(summary.errors_24h)}</strong>
        <small>Workflow and delivery failures</small>
      </article>
      <article class="admin-summary-card">
        <span>Published in 30 days</span><strong>${numberValue(summary.published_30d)}</strong>
        <small>Confirmed publication records</small>
      </article>
    </section>`;
}

// An article that is on WordPress and waiting for the team to push it live through Headless Hostman.
function isReadyToPush(item: WorkItem): boolean {
  return item.status === 'PUBLISHED' && Boolean(item.article_id) && !item.archived && !item.live_on_website;
}

type QueueStage = 'invited' | 'interview' | 'drafting' | 'too_short' | 'on_hold' | 'doctor_review' | 'marketing_review' | 'sending' | 'ready_to_push' | 'published' | 'errors';

// A completed interview without an article that is under the 300-word minimum for writing one (a full 8 to 10
// minute interview is usually 1,000 words or more; under 300 means it got cut off). It cannot move forward; the next
// step is to resend the interview link.
const MIN_INTERVIEW_WORDS = 300;
function isTooShort(item: { article_id?: string | null; interview_id?: string | null; transcript_words?: number | null; status?: string | null }): boolean {
  return !item.article_id && Boolean(item.interview_id) && typeof item.transcript_words === 'number'
    && item.transcript_words < MIN_INTERVIEW_WORDS && /COMPLETED|FAILED/.test(String(item.status || '').toUpperCase());
}

// Where a work item sits in the Apex process, from its current status. Every status maps to one stage.
function queueStage(item: WorkItem): QueueStage {
  const status = String(item.status || '').toUpperCase();
  if (item.urgency === 'error' || /(FAILED|ERROR|UNAVAILABLE)/.test(status)) return 'errors';
  if (isTooShort(item)) return 'too_short';
  // Another doctor at the practice already did this campaign's interview; held without a draft (one article per practice).
  if (status === 'ON_HOLD_PRACTICE_COVERED') return 'on_hold';
  if (status === 'PUBLISHED') return item.live_on_website ? 'published' : 'ready_to_push';
  if (/^(MARKETING_APPROVED|PUBLISHING)$/.test(status)) return 'sending';
  if (/^(DOCTOR_APPROVED|DOCTOR_AUTO_APPROVED|MARKETING_REVIEW|MARKETING_CHANGES_REQUESTED)$/.test(status)) return 'marketing_review';
  if (item.article_id || /(DOCTOR_REVIEW|DOCTOR_CHANGES|REVISION|ARTICLE_DRAFTED)/.test(status)) return 'doctor_review';
  if (/COMPLETED/.test(status)) return 'drafting';
  if (/(STARTED|IN_PROGRESS)/.test(status)) return 'interview';
  return 'invited';
}

// Held for a future month by the team: listed under "On hold" (with the interviews saved because a colleague already
// recorded the practice's article) instead of "Active" and "Ready to push", so this month's lists stay clear.
function isHeld(item: WorkItem): boolean {
  return Boolean(item.held) && !item.archived;
}

// Filters follow the stages the team works in. Quick in-between steps (interview in progress, drafting, sending to
// WordPress) are grouped with the stage around them; if one gets stuck it shows under "Needs attention".
const QUEUE_FILTERS: Array<[string, string, (item: WorkItem) => boolean]> = [
  // In progress: leaves out doctors who have not responded to their invitation yet, and finished (published) items.
  ['active', 'Active', (item) => !item.archived && !isHeld(item) && !['invited', 'published', 'on_hold'].includes(queueStage(item))],
  ['awaiting', 'Awaiting interview', (item) => !item.archived && ['invited', 'interview'].includes(queueStage(item))],
  ['doctor_review', 'Doctor review', (item) => !item.archived && ['drafting', 'doctor_review'].includes(queueStage(item))],
  ['marketing_review', 'Marketing review', (item) => !item.archived && queueStage(item) === 'marketing_review'],
  // Saved interviews (a colleague already recorded the practice's article) and articles held for a future month.
  ['on_hold', 'On hold', (item) => !item.archived && (queueStage(item) === 'on_hold' || isHeld(item))],
  // More than one article for the same practice website this campaign: pick one before it goes to WordPress.
  ['duplicates', 'Possible duplicates', (item) => isPossibleDuplicate(item) || (!item.archived && siteCompetitors(item).some(isPossibleDuplicate))],
  ['ready', 'Ready to push', (item) => !item.archived && !isHeld(item) && ['sending', 'ready_to_push'].includes(queueStage(item))],
  // Approved automatically because nobody responded in time: give these a closer look before they are pushed live.
  ['auto_approved', 'Auto-approved', (item) => !item.archived && !item.live_on_website && Boolean(item.doctor_auto_approved || item.marketing_auto_approved)],
  ['published', 'Published', (item) => !item.archived && queueStage(item) === 'published'],
  ['attention', 'Needs attention', (item) => !item.archived && (['errors', 'too_short'].includes(queueStage(item)) || Boolean(stalledReason(item)) || Boolean(item.unsubmitted_words))],
  ['archived', 'Archived', (item) => Boolean(item.archived)],
  ['all', 'All', () => true],
];
const QUEUE_PAGE_SIZE = 50;

// An item that has sat at one step longer than expected, so it does not get stuck silently.
function stalledReason(item: WorkItem): string {
  if (item.archived || !item.updated_at || isTooShort(item)) return '';
  const hours = (Date.now() - new Date(item.updated_at).getTime()) / 3_600_000;
  if (!Number.isFinite(hours)) return '';
  const stage = queueStage(item);
  const status = String(item.status || '').toUpperCase();
  if (stage === 'drafting' && hours > 1) return 'no draft after 1 hour';
  if (/(CHANGES_REQUESTED|REVISION)/.test(status) && hours > 2) return 'rewrite not finished after 2 hours';
  if (stage === 'doctor_review' && hours > 24 * 6) return 'in doctor review over 6 days';
  if (stage === 'marketing_review' && hours > 48) return 'waiting for marketing over 2 days';
  if (stage === 'sending' && hours > 2) return 'not on WordPress after 2 hours';
  return '';
}

function campaignScopedQueue(): WorkItem[] {
  const items = adminData?.overview.work_queue ?? [];
  return queueCampaign === 'all' ? items : items.filter((item) => item.campaign_id === queueCampaign);
}

function filteredQueue(): WorkItem[] {
  const matches = (QUEUE_FILTERS.find(([key]) => key === queueFilter) ?? QUEUE_FILTERS[0])[2];
  const needle = queueSearch.trim().toLowerCase();
  const items = campaignScopedQueue().filter((item) => {
    const haystack = [item.doctor_name, item.practice_name, item.topic_title, item.campaign_name, item.status,
      isHeld(item) ? 'held hold' : '', item.hold_note]
      .filter(Boolean).join(' ').toLowerCase();
    return matches(item) && (!needle || haystack.includes(needle));
  });
  // "On hold" is reviewed practice by practice (for example at the end of each month), so it is sorted by practice.
  if (queueFilter === 'on_hold' || queueFilter === 'duplicates') {
    const key = (item: WorkItem) => [item.practice_name || '~', item.campaign_name, item.doctor_name].join('\u0000').toLowerCase();
    items.sort((a, b) => key(a).localeCompare(key(b)));
  }
  return items;
}

// Possible duplicates. Locations that share a website share one blog page, so only one article a month should reach
// WordPress for it: taking one down afterwards is a lot of work and breaks the slug. Articles compete unless archived,
// "Do not use", rejected, failed, or held for a future month. The WordPress workflows refuse to send a competing article
// until the team archives the others or confirms it is not a duplicate (the same rules, in the overview query).
function siteKey(item: WorkItem): string {
  return item.site_key || item.practice_name || '';
}

function isCompeting(item: WorkItem): boolean {
  const status = String(item.status || '').toUpperCase();
  return Boolean(item.article_id) && !item.archived && !isHeld(item)
    && !/^(DO_NOT_USE|REJECTED)$/.test(status) && !/FAILED/.test(status);
}

// The other articles competing with this one for its website this campaign (the item itself is left out).
function siteCompetitors(item: WorkItem): WorkItem[] {
  if (!siteKey(item) || !item.article_id) return [];
  return (adminData?.overview.work_queue ?? []).filter((other) => other.work_item_id !== item.work_item_id
    && other.campaign_id === item.campaign_id && siteKey(other) === siteKey(item) && isCompeting(other));
}

function isOnWordPress(item: WorkItem): boolean {
  return String(item.status || '').toUpperCase() === 'PUBLISHED' || Boolean(item.published_url);
}

// Not yet on WordPress, competing with another article for the website, and not cleared by an administrator.
function isPossibleDuplicate(item: WorkItem): boolean {
  if (!item.article_id || item.archived || item.duplicate_cleared || isOnWordPress(item)) return false;
  const status = String(item.status || '').toUpperCase();
  if (/^(DO_NOT_USE|REJECTED)$/.test(status) || /FAILED/.test(status)) return false;
  return Number(item.site_rival_count ?? 0) > 0 || siteCompetitors(item).length > 0;
}

function doctorLabel(item: WorkItem): string {
  return [item.doctor_name, item.credentials].filter(Boolean).join(', ');
}

// Which article to move forward with, among the articles competing for one website this campaign:
//   1. one already on WordPress (it is the website's article this month);
//   2. a doctor the website has not featured before (or featured longest ago), so a different doctor is featured;
//   3. the clearly fuller interview (at least 25% more words), as the article with more to offer;
//   4. the doctor who completed the interview first.
// Only articles sent through this app are known; posts added to a website by hand are not.
type DuplicateRecommendation = { item: WorkItem; reason: string };
function duplicateRecommendation(item: WorkItem): DuplicateRecommendation | null {
  const group = [item, ...siteCompetitors(item)];
  if (group.length < 2) return null;
  const onWordPress = group.find(isOnWordPress);
  if (onWordPress) return { item: onWordPress, reason: 'it is already on WordPress for this website' };
  const time = (value?: string | null) => (value ? Date.parse(String(value).replace(' UTC', 'Z').replace(' ', 'T')) || 0 : 0);
  const featured = (entry: WorkItem) => Number(entry.doctor_site_articles ?? 0) > 0;
  const words = (entry: WorkItem) => Number(entry.transcript_words ?? 0);
  const completed = (entry: WorkItem) => time(entry.interview_completed_at) || Number.MAX_SAFE_INTEGER;
  // Returns the better of two articles and why it won.
  const better = (a: WorkItem, b: WorkItem): [WorkItem, string] => {
    if (featured(a) !== featured(b)) {
      const pick = featured(a) ? b : a;
      return [pick, `${pick.doctor_name || 'This doctor'} has not had an article on this website yet`];
    }
    if (featured(a) && time(a.doctor_site_last_published_at) !== time(b.doctor_site_last_published_at)) {
      const pick = time(a.doctor_site_last_published_at) < time(b.doctor_site_last_published_at) ? a : b;
      return [pick, `${pick.doctor_name || 'This doctor'} was featured on this website longest ago`];
    }
    const [longer, shorter] = words(a) >= words(b) ? [a, b] : [b, a];
    if (words(longer) >= Math.max(1, words(shorter)) * 1.25) {
      return [longer, `the interview is fuller (${words(longer).toLocaleString()} words vs ${words(shorter).toLocaleString()})`];
    }
    const pick = completed(a) <= completed(b) ? a : b;
    return [pick, `${pick.doctor_name || 'This doctor'} completed the interview first`];
  };
  let best = group[0];
  for (const entry of group.slice(1)) best = better(best, entry)[0];
  // Explain the pick against the strongest other article.
  const others = group.filter((entry) => entry !== best);
  let runnerUp = others[0];
  for (const entry of others.slice(1)) runnerUp = better(runnerUp, entry)[0];
  const reason = better(best, runnerUp)[1];
  return { item: best, reason };
}

// The article view's explanation of a possible duplicate (HTML): the competing articles and the recommendation.
function duplicateNotice(item: WorkItem): string {
  const others = siteCompetitors(item);
  const count = Math.max(others.length, Number(item.site_rival_count ?? 0));
  const pick = duplicateRecommendation(item);
  const describe = (entry: WorkItem) => {
    const history = Number(entry.doctor_site_articles ?? 0) > 0
      ? `${entry.doctor_site_articles} earlier article${Number(entry.doctor_site_articles) === 1 ? '' : 's'} on this website`
      : 'no earlier articles on this website';
    const words = typeof entry.transcript_words === 'number' ? `${entry.transcript_words.toLocaleString()}-word interview` : '';
    const done = entry.interview_completed_at ? `completed ${formatDate(entry.interview_completed_at)}` : '';
    return `<li><strong>${escapeHtml(doctorLabel(entry))}</strong>${entry.work_item_id === item.work_item_id ? ' (this article)' : ''}: ${escapeHtml([titleCase(entry.status || ''), words, done, history].filter(Boolean).join(' · '))}</li>`;
  };
  const advice = pick
    ? pick.item.work_item_id === item.work_item_id
      ? `<p><strong>Recommended: move forward with this article</strong>, because ${escapeHtml(pick.reason)}. Archive the other${others.length === 1 ? '' : 's'} or mark ${others.length === 1 ? 'it' : 'them'} “Do not use” (or hold for a future month), then send this one.</p>`
      : `<p><strong>Recommended: ${escapeHtml(doctorLabel(pick.item))}’s article instead</strong>, because ${escapeHtml(pick.reason)}. Consider archiving this one, marking it “Do not use”, or holding it for a future month.</p>`
    : '';
  return `<strong>Possible duplicate</strong><p>This practice’s website (shared by any locations with the same website) has ${count} other article${count === 1 ? '' : 's'} in this campaign. Only one should go to WordPress.</p>
    ${others.length ? `<ul>${[item, ...others].map(describe).join('')}</ul>` : ''}${advice}`;
}

type QueueStep = 'generate_article' | 'approve_for_doctor' | 'approve_for_marketing' | 'mark_live_on_website';
const queueStepLabels: Record<QueueStep, { verb: string; done: string }> = {
  generate_article: { verb: 'write the article draft', done: 'draft started' },
  approve_for_doctor: { verb: 'approve on the doctor’s behalf', done: 'approved for the doctor' },
  approve_for_marketing: { verb: 'approve and send to WordPress', done: 'approved and sent to WordPress' },
  mark_live_on_website: { verb: 'mark as published', done: 'marked as published' },
};

function canAct(action: string): boolean {
  return Boolean(adminData?.capabilities.enabledActions.includes(action));
}

// The next step a work item can be moved to from the queue, if the viewer is allowed to take it.
function queueNextStep(item: WorkItem): QueueStep | null {
  let step: QueueStep | null = null;
  if (item.archived) step = null;
  // A saved (on hold) interview needs its own slug and hero image first, so it is drafted from its article view only.
  else if (!item.article_id && item.interview_id && queueStage(item) === 'drafting') step = 'generate_article';
  // A too-short interview has no next step here; resend the interview link from the article view.
  else if (!item.article_id || !item.current_version) step = null;
  else if (item.status === 'DOCTOR_REVIEW_PENDING') step = 'approve_for_doctor';
  // A possible duplicate is approved from its article view only, where the team confirms it is not a duplicate.
  else if (item.require_marketing_approval && /^(DOCTOR_APPROVED|DOCTOR_AUTO_APPROVED|MARKETING_REVIEW)$/.test(item.status)) step = isPossibleDuplicate(item) ? null : 'approve_for_marketing';
  // A held article waits for a future month, so it is not marked published from the queue.
  else if (isReadyToPush(item) && !isHeld(item)) step = 'mark_live_on_website';
  return step && canAct(step) ? step : null;
}

function canSelect(item: WorkItem): boolean {
  return Boolean(queueNextStep(item)) || canAct(item.archived ? 'restore_work_item' : 'archive_work_item')
    || (canHold(item) && canAct(item.held ? 'release_work_item' : 'hold_work_item'));
}

// Only an interview's own work item can be held (a doctor who has not recorded one has nothing to hold).
function canHold(item: WorkItem): boolean {
  return Boolean(item.interview_id) && !item.archived;
}

function holdFlag(item: WorkItem): string {
  if (!isHeld(item)) return '';
  const since = item.held_at ? ` since ${formatDate(item.held_at)}` : '';
  return `<span class="admin-flag admin-flag-held" title="Held for a future month${escapeHtml(since)}. Reviews can still be finished; don\'t push it live until the hold is released.${item.hold_note ? ` Note: ${escapeHtml(item.hold_note)}` : ''}">On hold for a future month${item.hold_note ? `: ${escapeHtml(item.hold_note.slice(0, 60))}` : ''}</span>`;
}

function practiceShareFlag(item: WorkItem): string {
  if (item.archived || !item.article_id) return '';
  if (isPossibleDuplicate(item)) {
    const others = siteCompetitors(item);
    const count = Math.max(others.length, Number(item.site_rival_count ?? 0));
    const pick = duplicateRecommendation(item);
    const isPick = pick?.item.work_item_id === item.work_item_id;
    const advice = pick ? (isPick ? `Recommended to move forward: ${pick.reason}.` : `Recommended instead: ${doctorLabel(pick.item)}, because ${pick.reason}.`) : '';
    const title = `${count} other article${count === 1 ? '' : 's'} for this practice's website${others.length ? ` (${others.map(doctorLabel).join('; ')})` : ''} this campaign. Only one should go to WordPress: archive or mark the others "Do not use", or hold them for a future month. ${advice}`;
    const label = pick ? (isPick ? 'Possible duplicate · recommended' : `Possible duplicate · recommend ${pick.item.doctor_name || 'another article'}`) : 'Possible duplicate';
    return `<span class="admin-flag admin-flag-duplicate" title="${escapeHtml(title)}">${escapeHtml(label)}</span>`;
  }
  const count = siteCompetitors(item).length + 1;
  if (count < 2) return '';
  return `<span class="admin-flag admin-flag-muted" title="This practice's website (shared by any locations with the same website) has ${count} articles in this campaign.">${count} articles on this practice's website this campaign</span>`;
}

// The doctor talked to the interviewer (saved as they went) but closed the page without clicking End Interview.
function unsubmittedFlag(item: WorkItem): string {
  if (item.archived || item.interview_id || !item.unsubmitted_words) return '';
  const when = item.unsubmitted_saved_at ? `, last saved ${formatDate(item.unsubmitted_saved_at, true)}` : '';
  return `<span class="admin-flag admin-flag-stalled" title="The doctor started the interview, and it was saved as they went, but they never clicked End Interview, so no article was written. Open it to add the saved interview as theirs, or resend the interview link.">Interview not submitted: ${escapeHtml(Number(item.unsubmitted_words).toLocaleString())} words saved${escapeHtml(when)}</span>`;
}

function autoApprovalFlag(item: { marketing_auto_approved?: boolean; doctor_auto_approved?: boolean }): string {
  const who = [item.doctor_auto_approved ? 'doctor' : '', item.marketing_auto_approved ? 'marketing' : ''].filter(Boolean);
  if (!who.length) return '';
  return `<span class="admin-flag" title="Approved automatically because nobody responded in time. Give it extra attention before pushing live.">Auto-approved (${escapeHtml(who.join(' and '))}) · check carefully</span>`;
}

function stalledFlag(item: WorkItem): string {
  if (queueStage(item) === 'on_hold') return '<span class="admin-flag" title="Another doctor at this practice already recorded this campaign\'s article, which uses the topic slug and hero image. This interview is saved for an upcoming month. To use it, open it, add a new slug and hero image, and write the draft.">Saved for an upcoming month: needs its own slug and hero image</span>';
  if (isTooShort(item)) return `<span class="admin-flag admin-flag-stalled" title="The interview is under ${MIN_INTERVIEW_WORDS} words, which is too short to write an article. Open it and resend the interview link.">Too short to write an article: resend the interview link</span>`;
  const reason = stalledReason(item);
  return reason ? `<span class="admin-flag admin-flag-stalled" title="This item has not moved for a while. Open it to see what it is waiting for.">Stalled: ${escapeHtml(reason)}</span>` : '';
}

function archiveFlag(item: WorkItem): string {
  if (!item.archived) return '';
  const label = item.do_not_use ? 'Do not use' : 'Archived';
  return `<span class="admin-flag admin-flag-muted"${item.archive_reason ? ` title="${escapeHtml(item.archive_reason)}"` : ''}>${label}${item.archive_reason ? `: ${escapeHtml(item.archive_reason.slice(0, 60))}` : ''}</span>`;
}

function workItemRow(item: WorkItem): string {
  const doctor = [item.doctor_name, item.credentials].filter(Boolean).join(', ');
  const step = queueNextStep(item);
  return `
    <tr data-work-item="${escapeHtml(item.work_item_id)}" class="${item.archived ? 'is-archived' : ''}">
      <td class="admin-select-cell">${canSelect(item) ? `<input type="checkbox" data-item-select="${escapeHtml(item.work_item_id)}" aria-label="Select ${escapeHtml(doctor)}" ${selectedWorkItems.has(item.work_item_id) ? 'checked' : ''} />` : ''}</td>
      <td><strong>${escapeHtml(doctor)}</strong><small>${escapeHtml(item.practice_name || 'Practice not assigned')}</small></td>
      <td><strong>${escapeHtml(item.topic_title)}</strong><small>${escapeHtml(item.campaign_name)}</small></td>
      <td>${statusPill(isReadyToPush(item) ? 'READY_TO_PUSH' : item.status)}${archiveFlag(item)}${holdFlag(item)}${stalledFlag(item)}${unsubmittedFlag(item)}${autoApprovalFlag(item)}${practiceShareFlag(item)}${step ? `<small class="admin-next-step">Next: ${escapeHtml(queueStepLabels[step].verb)}</small>` : ''}</td>
      <td><time datetime="${escapeHtml(item.updated_at)}">${escapeHtml(formatDate(item.updated_at, true))}</time></td>
      <td><button class="admin-text-button" type="button" data-view-item="${escapeHtml(item.work_item_id)}">View</button></td>
    </tr>`;
}

function renderQueueFilters(): void {
  const group = document.querySelector<HTMLElement>('#admin-queue-filters');
  if (!group) return;
  const scoped = campaignScopedQueue();
  group.innerHTML = QUEUE_FILTERS.map(([key, label, matches]) =>
    `<button class="admin-filter ${key === queueFilter ? 'is-active' : ''}" type="button" data-queue-filter="${key}">${label} <span>${scoped.filter(matches).length}</span></button>`).join('');
  for (const button of group.querySelectorAll<HTMLButtonElement>('[data-queue-filter]')) {
    button.addEventListener('click', () => {
      queueFilter = button.dataset.queueFilter ?? 'active';
      queuePage = 0;
      renderQueueRows();
    });
  }
}

function renderQueueRows(): void {
  const body = document.querySelector<HTMLTableSectionElement>('#admin-queue-body');
  const count = document.querySelector<HTMLElement>('#admin-queue-count');
  if (!body || !count) return;
  renderQueueFilters();
  const items = filteredQueue();
  const pages = Math.max(1, Math.ceil(items.length / QUEUE_PAGE_SIZE));
  queuePage = Math.min(queuePage, pages - 1);
  const pageItems = items.slice(queuePage * QUEUE_PAGE_SIZE, (queuePage + 1) * QUEUE_PAGE_SIZE);
  count.textContent = `${items.length} item${items.length === 1 ? '' : 's'}`;
  body.innerHTML = pageItems.length
    ? pageItems.map(workItemRow).join('')
    : '<tr><td colspan="6"><div class="admin-empty">No work items match this view.</div></td></tr>';
  const pager = document.querySelector<HTMLElement>('#admin-queue-pager');
  if (pager) {
    pager.hidden = items.length <= QUEUE_PAGE_SIZE;
    pager.innerHTML = `<span>Showing ${items.length ? queuePage * QUEUE_PAGE_SIZE + 1 : 0}–${queuePage * QUEUE_PAGE_SIZE + pageItems.length} of ${items.length}</span>
      <button class="admin-text-button" type="button" data-queue-page="-1" ${queuePage === 0 ? 'disabled' : ''}>Previous</button>
      <button class="admin-text-button" type="button" data-queue-page="1" ${queuePage >= pages - 1 ? 'disabled' : ''}>Next</button>`;
    for (const button of pager.querySelectorAll<HTMLButtonElement>('[data-queue-page]')) {
      button.addEventListener('click', () => { queuePage += Number(button.dataset.queuePage); renderQueueRows(); });
    }
  }
  for (const button of document.querySelectorAll<HTMLButtonElement>('[data-view-item]')) {
    button.addEventListener('click', () => openWorkItem(button.dataset.viewItem ?? ''));
  }
  for (const checkbox of document.querySelectorAll<HTMLInputElement>('[data-item-select]')) {
    checkbox.addEventListener('change', () => {
      const id = checkbox.dataset.itemSelect ?? '';
      if (checkbox.checked) selectedWorkItems.add(id); else selectedWorkItems.delete(id);
      updateBulkBar();
    });
  }
  const selectAll = document.querySelector<HTMLInputElement>('#admin-item-select-all');
  if (selectAll) {
    const shown = pageItems.filter(canSelect);
    selectAll.disabled = !shown.length;
    selectAll.checked = shown.length > 0 && shown.every((item) => selectedWorkItems.has(item.work_item_id));
    selectAll.onchange = () => {
      for (const item of shown) {
        if (selectAll.checked) selectedWorkItems.add(item.work_item_id); else selectedWorkItems.delete(item.work_item_id);
      }
      renderQueueRows();
    };
  }
  updateBulkBar();
}

function selectedQueueItems(): WorkItem[] {
  return (adminData?.overview.work_queue ?? []).filter((item) => selectedWorkItems.has(item.work_item_id) && canSelect(item));
}

type BulkAction = 'next' | 'archive' | 'do_not_use' | 'restore' | 'hold' | 'release';

// Which selected items each bulk button would act on.
function bulkTargets(action: BulkAction, selected = selectedQueueItems()): WorkItem[] {
  if (action === 'next') return selected.filter((item) => queueNextStep(item));
  if (action === 'archive') return canAct('archive_work_item') ? selected.filter((item) => !item.archived) : [];
  if (action === 'do_not_use') return canAct('archive_work_item') ? selected.filter((item) => !item.do_not_use) : [];
  if (action === 'hold') return canAct('hold_work_item') ? selected.filter((item) => canHold(item) && !item.held) : [];
  if (action === 'release') return canAct('release_work_item') ? selected.filter((item) => canHold(item) && item.held) : [];
  return canAct('restore_work_item') ? selected.filter((item) => item.archived) : [];
}

function updateBulkBar(): void {
  const bar = document.querySelector<HTMLFormElement>('#admin-bulk-step');
  if (!bar) return;
  const selected = selectedQueueItems();
  const keep = new Set(selected.map((item) => item.work_item_id));
  for (const id of [...selectedWorkItems]) if (!keep.has(id)) selectedWorkItems.delete(id);
  bar.hidden = selected.length === 0;
  const counts = new Map<QueueStep, number>();
  for (const item of selected) {
    const step = queueNextStep(item);
    if (step) counts.set(step, (counts.get(step) ?? 0) + 1);
  }
  const label = bar.querySelector<HTMLElement>('[data-bulk-count]');
  if (label) {
    label.textContent = `${selected.length} selected` + (counts.size ? ' · next steps: ' + [...counts].map(([step, number]) => `${number} to ${queueStepLabels[step].verb}`).join(' · ') : '');
  }
  for (const button of bar.querySelectorAll<HTMLButtonElement>('button[data-bulk-action]')) {
    const targets = bulkTargets(button.dataset.bulkAction as BulkAction, selected);
    button.hidden = targets.length === 0;
    const base = button.dataset.label ?? '';
    button.textContent = `${base} (${targets.length})`;
  }
}

async function submitBulkStep(event: SubmitEvent): Promise<void> {
  event.preventDefault();
  const form = event.currentTarget as HTMLFormElement;
  const action = ((event.submitter as HTMLButtonElement | null)?.dataset.bulkAction ?? 'next') as BulkAction;
  const message = form.querySelector<HTMLElement>('#admin-bulk-step-message');
  const confirmed = form.querySelector<HTMLInputElement>('input[name="confirmation"]')?.checked;
  const reason = String(new FormData(form).get('reason') ?? '').trim();
  const targets = bulkTargets(action);
  if (!targets.length) return;
  if (!confirmed) { if (message) message.textContent = 'Tick the confirmation box first.'; return; }
  if (action === 'next' && targets.some((item) => /^approve_for_/.test(queueNextStep(item) ?? '')) && reason.length < 12) {
    if (message) message.textContent = 'Add a reason (at least 12 characters) for the approvals.'; return;
  }
  if (action === 'do_not_use' && reason.length < 4) { if (message) message.textContent = 'Add a short reason for "Do not use".'; return; }
  const buttons = [...form.querySelectorAll<HTMLButtonElement>('button[data-bulk-action]')];
  buttons.forEach((button) => { button.disabled = true; });
  const failures: string[] = [];
  let done = 0;
  // One audited command per article, sent one at a time so each gets its own record and result.
  for (const item of targets) {
    if (message) message.textContent = `Working on ${done + failures.length + 1} of ${targets.length}…`;
    const step = queueNextStep(item);
    const command = action === 'next'
      ? step === 'generate_article'
        ? { action: step, interview_id: item.interview_id }
        : { action: step, article_id: item.article_id, expected_status: item.status, expected_version: item.current_version }
      : action === 'hold' || action === 'release'
        ? { action: action === 'hold' ? 'hold_work_item' : 'release_work_item', interview_id: item.interview_id }
        : { action: action === 'restore' ? 'restore_work_item' : 'archive_work_item', do_not_use: action === 'do_not_use', interview_id: item.interview_id || '' };
    try {
      await postAdminCommand({ ...command, campaign_id: item.campaign_id, doctor_id: item.doctor_id, reason });
      done += 1;
      selectedWorkItems.delete(item.work_item_id);
    } catch (error) {
      failures.push(`${[item.doctor_name, item.credentials].filter(Boolean).join(', ')}: ${friendlyCommandError(error)}`);
    }
  }
  if (!failures.length) {
    if (message) message.textContent = `Done for ${done} article${done === 1 ? '' : 's'}.`;
    await initializeAdmin();
    return;
  }
  if (message) message.textContent = `Done for ${done} of ${targets.length}. Not done: ${failures.join(' · ')}`;
  buttons.forEach((button) => { button.disabled = false; });
  if (done) renderQueueRows();
}

function renderQueue(data: AdminResponse): string {
  const campaigns = [...new Map(data.overview.work_queue.map((item) => [item.campaign_id, item.campaign_name])).entries()]
    .sort((a, b) => a[1].localeCompare(b[1]));
  return `
    <section class="admin-panel" id="work-queue">
      <div class="admin-panel-heading">
        <div><span class="admin-kicker">Needs visibility</span><h2>Work queue</h2></div>
        <span class="admin-count" id="admin-queue-count"></span>
      </div>
      <div class="admin-toolbar admin-queue-toolbar">
        <div class="admin-filter-group" id="admin-queue-filters" role="group" aria-label="Filter work queue by stage"></div>
        <div class="admin-queue-scope">
          <label class="admin-select"><span class="sr-only">Campaign</span><select id="admin-queue-campaign">
            <option value="all">All campaigns</option>
            ${campaigns.map(([id, name]) => `<option value="${escapeHtml(id)}" ${id === queueCampaign ? 'selected' : ''}>${escapeHtml(name)}</option>`).join('')}
          </select></label>
          <label class="admin-search"><span class="sr-only">Search work queue</span><input id="admin-queue-search" type="search" placeholder="Search doctor, practice, topic…" value="${escapeHtml(queueSearch)}" /></label>
        </div>
      </div>
      <form class="admin-bulk-publish" id="admin-bulk-step" hidden novalidate>
        <strong data-bulk-count></strong>
        <label class="admin-bulk-note"><span class="sr-only">Reason or note</span><textarea name="reason" rows="2" maxlength="2000" placeholder="Reason or note. Required for approvals and for “Do not use”; optional for marking published, archiving, or holding (for example, the month to publish)."></textarea></label>
        <label class="admin-confirm-check"><input name="confirmation" type="checkbox" /> I confirm the action for the selected articles.</label>
        <div class="admin-bulk-actions">
          <button class="admin-primary-button" type="submit" data-bulk-action="next" data-label="Move to next step">Move to next step</button>
          <button class="admin-secondary-button" type="submit" data-bulk-action="archive" data-label="Archive" title="Hides the item from active views. Automation continues.">Archive</button>
          <button class="admin-secondary-button" type="submit" data-bulk-action="do_not_use" data-label="Do not use" title="Stops all automation for the article (reviews, auto-approval, WordPress) and archives it.">Do not use</button>
          <button class="admin-secondary-button" type="submit" data-bulk-action="restore" data-label="Restore">Restore</button>
          <button class="admin-secondary-button" type="submit" data-bulk-action="hold" data-label="Hold for a future month" title="Lists the article under On hold to publish in a later month. Reviews continue.">Hold for a future month</button>
          <button class="admin-secondary-button" type="submit" data-bulk-action="release" data-label="Release hold" title="Returns a held article to this month's lists.">Release hold</button>
        </div>
        <p class="admin-bulk-help">Archive only hides an item. “Do not use” also stops every automatic step for that article, so it is never auto-approved or sent to WordPress. Both can be undone with Restore. “Hold for a future month” lists the article under <b>On hold</b> (the note can say which month); reviews continue, and “Release hold” brings it back.</p>
        <p class="admin-form-message" id="admin-bulk-step-message" role="status"></p>
      </form>
      <div class="admin-table-wrap">
        <table class="admin-table">
          <thead><tr><th class="admin-select-cell"><input type="checkbox" id="admin-item-select-all" aria-label="Select all items on this page" /></th><th>Doctor</th><th>Topic and campaign</th><th>Status</th><th>Last movement</th><th><span class="sr-only">Details</span></th></tr></thead>
          <tbody id="admin-queue-body"></tbody>
        </table>
      </div>
      <div class="admin-queue-pager" id="admin-queue-pager" hidden></div>
    </section>`;
}

function campaignCard(campaign: Campaign): string {
  const doctors = numberValue(campaign.doctor_count);
  const published = numberValue(campaign.published_count);
  const progress = doctors ? Math.round((published / doctors) * 100) : 0;
  const archived = Boolean(campaign.archived_at);
  const archiveAction = archived ? 'restore_campaign' : 'archive_campaign';
  const canArchive = adminData?.capabilities.enabledActions.includes(archiveAction) ?? false;
  return `
    <article class="admin-campaign-card">
      <div class="admin-campaign-topline">
        <span>${escapeHtml(campaignSendLabel(campaign))}${archived ? ` · Archived ${escapeHtml(formatDate(campaign.archived_at))}` : ''}</span>
        ${statusPill(campaign.status)}
      </div>
      <div class="admin-campaign-title-row">
        <h3>${escapeHtml(campaign.campaign_name)}</h3>
        <div class="admin-campaign-actions">
          <button class="admin-text-button" type="button" data-export-campaign="${escapeHtml(campaign.campaign_id)}">Download status CSV</button>
          ${campaign.preview_only ? '' : `<button class="admin-text-button" type="button" data-export-campaign="${escapeHtml(campaign.campaign_id)}" data-export-kind="final" title="One row per practice: the article published for its website this month (doctor or practice article), its final status, and its links">Download final CSV</button>`}
          <button class="admin-text-button" type="button" data-duplicate-campaign="${escapeHtml(campaign.campaign_id)}">Duplicate</button>
          ${!archived && canAct('change_campaign_deadline') ? `<button class="admin-text-button" type="button" data-change-deadline="${escapeHtml(campaign.campaign_id)}" data-campaign-name="${escapeHtml(campaign.campaign_name)}" data-current-deadline="${escapeHtml(String(campaign.interview_deadline ?? '').slice(0, 10))}">Change deadline</button>` : ''}
          ${!archived && canAct('export_interview_links') ? `<button class="admin-text-button" type="button" data-export-links="${escapeHtml(campaign.campaign_id)}" data-campaign-name="${escapeHtml(campaign.campaign_name)}">Export interview links</button>` : ''}
          ${campaign.preview_only ? '' : `<button class="admin-text-button" type="button" data-practice-articles="${escapeHtml(campaign.campaign_id)}" aria-expanded="false">Practice articles</button>`}
          <button class="admin-text-button" type="button" data-campaign-action="${archiveAction}" data-campaign-id="${escapeHtml(campaign.campaign_id)}" ${canArchive ? '' : 'disabled'}>${archived ? 'Restore' : 'Archive'}</button>
        </div>
      </div>
      <p class="admin-campaign-month">${escapeHtml(campaignMonthLabel(campaign.campaign_month))}</p>
      <div class="admin-progress" aria-label="${progress}% published"><span style="width:${progress}%"></span></div>
      <div class="admin-campaign-stats">
        <span><strong>${doctors}</strong> doctors</span>
        <span><strong>${numberValue(campaign.interview_count)}</strong> interviews</span>
        <span><strong>${numberValue(campaign.article_count)}</strong> articles</span>
        <span><strong>${published}</strong> published</span>
      </div>
      <footer>
        <span>${campaign.preview_only ? 'Presentation preview · transcript only' : campaign.require_marketing_approval ? 'Marketing approval required' : 'Direct publishing path'}</span>
        ${numberValue(campaign.issue_count) ? `<strong class="admin-issue-count">${numberValue(campaign.issue_count)} issue${numberValue(campaign.issue_count) === 1 ? '' : 's'}</strong>` : '<strong class="admin-clear">No current issues</strong>'}
      </footer>
      ${campaign.preview_only ? '' : `<div class="admin-practice-articles" data-practice-panel="${escapeHtml(campaign.campaign_id)}" hidden></div>`}
    </article>`;
}

function renderCampaigns(data: AdminResponse): string {
  return `
    <section class="admin-panel" id="campaigns">
      <div class="admin-panel-heading">
        <div><span class="admin-kicker">Campaign history</span><h2>Monthly campaigns</h2></div>
        <span class="admin-count" id="admin-campaign-count"></span>
      </div>
      <div class="admin-campaign-toolbar">
        <div class="admin-filter-group" role="group" aria-label="Filter campaigns">
          <button class="admin-filter is-active" type="button" data-campaign-filter="active">Current and unarchived</button>
          <button class="admin-filter" type="button" data-campaign-filter="archived">Archived</button>
        </div>
        <label class="admin-campaign-sort">Sort campaigns
          <select id="admin-campaign-sort">
            <option value="month_desc">Month, newest first</option>
            <option value="month_asc">Month, oldest first</option>
            <option value="name_asc">Campaign name, A–Z</option>
          </select>
        </label>
      </div>
      <p class="admin-campaign-message" id="admin-campaign-message" role="status"></p>
      <div class="admin-campaign-grid" id="admin-campaign-grid">
        ${data.overview.campaigns.length ? data.overview.campaigns.map(campaignCard).join('') : '<div class="admin-empty">No campaigns are recorded yet.</div>'}
      </div>
    </section>`;
}

function renderCampaignCards(): void {
  const grid = document.querySelector<HTMLElement>('#admin-campaign-grid');
  const count = document.querySelector<HTMLElement>('#admin-campaign-count');
  if (!grid || !count || !adminData) return;
  const campaigns = adminData.overview.campaigns
    .filter((campaign) => Boolean(campaign.archived_at) === (campaignArchiveFilter === 'archived'))
    .sort((a, b) => {
      if (campaignSort === 'name_asc') return a.campaign_name.localeCompare(b.campaign_name, undefined, { sensitivity: 'base' });
      const monthOrder = String(a.campaign_month).localeCompare(String(b.campaign_month));
      return campaignSort === 'month_asc' ? monthOrder : -monthOrder;
    });
  count.textContent = `${campaigns.length} shown · ${adminData.overview.campaigns.length} loaded`;
  grid.innerHTML = campaigns.length
    ? campaigns.map(campaignCard).join('')
    : `<div class="admin-empty">No ${campaignArchiveFilter === 'archived' ? 'archived' : 'unarchived'} campaigns in this view.</div>`;
  attachCampaignCardActions();
}

function setCampaignMessage(message: string): void {
  const element = document.querySelector<HTMLElement>('#admin-campaign-message');
  if (element) element.textContent = message;
}

function attachCampaignCardActions(): void {
  for (const button of document.querySelectorAll<HTMLButtonElement>('[data-export-campaign]')) {
    button.addEventListener('click', () => void downloadCampaignStatusCsv(button));
  }
  for (const button of document.querySelectorAll<HTMLButtonElement>('[data-campaign-action]')) {
    button.addEventListener('click', () => void updateCampaignArchive(button));
  }
  for (const button of document.querySelectorAll<HTMLButtonElement>('[data-duplicate-campaign]')) {
    button.addEventListener('click', () => void duplicateCampaign(button.dataset.duplicateCampaign ?? ''));
  }
  for (const button of document.querySelectorAll<HTMLButtonElement>('[data-export-links]')) {
    button.addEventListener('click', () => void exportInterviewLinks(button));
  }
  for (const button of document.querySelectorAll<HTMLButtonElement>('[data-change-deadline]')) {
    button.addEventListener('click', () => void changeCampaignDeadline(button));
  }
  for (const button of document.querySelectorAll<HTMLButtonElement>('[data-practice-articles]')) {
    button.addEventListener('click', () => void togglePracticeArticles(button));
  }
}

// Practice articles: one practice-voice article per campaign topic (no byline or doctor bio), written in the background
// (workflow 27) from the doctors' articles, for practice websites with no doctor interview. Once approved, each article
// is sent to WordPress (workflow 28) for the websites assigned its topic, and waits there to be pushed live, like doctor
// articles. Locations that share a website (and so a blog page) get one article.
type PracticeArticleTopic = { topic_id: string; topic_title: string; featured_image_source_url: string; featured_image_alt_text: string;
  wordpress_slug: string; generated_at: string | null; source_count: number; article_html: string; review_document_markdown: string;
  metadata: Record<string, unknown>; failed_at: string | null; failed_reason: string | null; approved_at: string | null };
type PracticeArticleSite = { site_key: string; website_domain: string | null; practice_names: string[]; practice_id: string;
  publishing_ready: boolean; topic_id: string | null;
  sent: { requested_at: string; published_url: string | null; published_at: string | null; live_at: string | null } | null };
type PracticeArticlesData = { campaign_id: string; campaign_name: string; requested_at: string | null; topics: PracticeArticleTopic[];
  sites: PracticeArticleSite[] };
const practiceArticles = new Map<string, PracticeArticlesData>();

function practicePanel(campaignId: string): HTMLElement | null {
  return [...document.querySelectorAll<HTMLElement>('[data-practice-panel]')].find((panel) => panel.dataset.practicePanel === campaignId) ?? null;
}

async function togglePracticeArticles(button: HTMLButtonElement): Promise<void> {
  const campaignId = button.dataset.practiceArticles ?? '';
  const panel = practicePanel(campaignId);
  if (!campaignId || !panel) return;
  if (!panel.hidden) {
    panel.hidden = true;
    button.setAttribute('aria-expanded', 'false');
    return;
  }
  panel.hidden = false;
  button.setAttribute('aria-expanded', 'true');
  await loadPracticeArticles(campaignId);
}

async function loadPracticeArticles(campaignId: string, note = ''): Promise<void> {
  const panel = practicePanel(campaignId);
  if (!panel) return;
  panel.innerHTML = '<p class="admin-practice-note">Loading practice articles…</p>';
  try {
    const response = await fetch(`/api/admin/campaigns/${encodeURIComponent(campaignId)}/practice-articles`, { headers: { Accept: 'application/json' } });
    const body = await response.json() as PracticeArticlesData & ApiError;
    if (!response.ok) throw new Error(body.message || 'The practice articles could not be loaded.');
    practiceArticles.set(campaignId, body);
    renderPracticeArticles(campaignId, note);
  } catch (error) {
    panel.innerHTML = `<p class="admin-practice-note">${escapeHtml(error instanceof Error ? error.message : 'The practice articles could not be loaded.')}</p>`;
  }
}

function practiceTopicStatus(topic: PracticeArticleTopic, requestedAt: string | null): string {
  const writing = Boolean(requestedAt && (!topic.generated_at || requestedAt > topic.generated_at) && (!topic.failed_at || requestedAt > topic.failed_at));
  if (writing) return `Being written (requested ${escapeHtml(formatDate(requestedAt, true))}). This usually takes 5 to 20 minutes; refresh to check.`;
  if (topic.failed_at) return `Not written: ${escapeHtml(topic.failed_reason || 'the article could not be written.')} (${escapeHtml(formatDate(topic.failed_at, true))})`;
  if (topic.generated_at) {
    const sources = topic.source_count ? `from ${topic.source_count} doctor article${topic.source_count === 1 ? '' : 's'}` : 'from research only (no doctor articles on this topic)';
    return `Ready · written ${escapeHtml(formatDate(topic.generated_at, true))}, ${sources}`;
  }
  return 'Not written yet';
}

// Where a practice website's article stands: not sent, on its way to WordPress, waiting on WordPress, or published.
type PracticeSiteStage = 'not_ready' | 'not_sent' | 'sending' | 'stuck' | 'on_wordpress' | 'published';
function practiceSiteStage(site: PracticeArticleSite): PracticeSiteStage {
  const sent = site.sent;
  if (!sent) return site.publishing_ready ? 'not_sent' : 'not_ready';
  if (sent.live_at && (!sent.published_at || sent.live_at >= sent.published_at) && (!sent.published_at || sent.published_at >= sent.requested_at)) return 'published';
  if (sent.published_at && sent.published_at >= sent.requested_at) return 'on_wordpress';
  return Date.now() - new Date(sent.requested_at).getTime() > 30 * 60_000 ? 'stuck' : 'sending';
}

function practiceSiteStatus(site: PracticeArticleSite): string {
  const stage = practiceSiteStage(site);
  if (stage === 'not_ready') return 'Can’t be sent: no verified WordPress setup for this practice';
  if (stage === 'not_sent') return 'Not sent yet';
  if (stage === 'sending') return 'Sending to WordPress…';
  if (stage === 'stuck') return `Sent ${formatDate(site.sent?.requested_at ?? null, true)} but not on WordPress yet: check workflow 28 in n8n`;
  if (stage === 'on_wordpress') return 'On WordPress: push live, then mark published';
  return `Published ${formatDate(site.sent?.live_at ?? null)}`;
}

// The websites assigned a topic that "Approve and send" would send to: not sent yet, sent an older version of the
// article, or sent over 30 minutes ago without reaching WordPress (sending again updates the same WordPress post).
function practiceSendTargets(data: PracticeArticlesData, topic: PracticeArticleTopic): PracticeArticleSite[] {
  if (!topic.generated_at) return [];
  return data.sites.filter((site) => site.topic_id === topic.topic_id && site.publishing_ready
    && (!site.sent || site.sent.requested_at < topic.generated_at! || practiceSiteStage(site) === 'stuck'));
}

function renderPracticeArticles(campaignId: string, note = ''): void {
  const panel = practicePanel(campaignId);
  const data = practiceArticles.get(campaignId);
  if (!panel || !data) return;
  const topics = new Map(data.topics.map((topic) => [topic.topic_id, topic]));
  const anyWritten = data.topics.some((topic) => topic.generated_at);
  const canWrite = canAct('create_practice_articles');
  const canSend = canAct('send_practice_article');
  const canMarkLive = canAct('mark_practice_article_live');
  const plural = (count: number, word: string) => `${count} ${word}${count === 1 ? '' : 's'}`;
  panel.innerHTML = `
    <h4>Practice articles</h4>
    <p class="admin-practice-note">One article per topic, written in the practice's voice with no byline or doctor bio, from this month's doctor articles on that topic. They are for the <strong>${plural(data.sites.length, 'practice website')}</strong> with no completed doctor interview (locations that share a website count once), and each website is assigned one topic in turn, so each article appears on as few websites as possible. Write them after the interview deadline, review each one, then <b>Approve and send to WordPress</b>: it waits there to be pushed live through Headless Hostman, like doctor articles. Nothing is emailed.</p>
    <ul class="admin-practice-topics">
      ${data.topics.map((topic) => {
        const assigned = data.sites.filter((site) => site.topic_id === topic.topic_id);
        const targets = practiceSendTargets(data, topic);
        const resend = targets.some((site) => site.sent);
        const onWordPress = assigned.filter((site) => ['on_wordpress', 'published'].includes(practiceSiteStage(site))).length;
        return `
        <li>
          <div><strong>${escapeHtml(topic.topic_title)}</strong><span>${practiceTopicStatus(topic, data.requested_at)}</span>
            <small>Assigned to ${plural(assigned.length, 'website')}${onWordPress ? ` · ${onWordPress} on WordPress` : ''}</small></div>
          <div class="admin-practice-topic-actions">
            ${topic.generated_at ? `<button class="admin-text-button" type="button" data-practice-download="${escapeHtml(topic.topic_id)}">Download article</button>` : ''}
            ${canSend && targets.length ? `<button class="admin-secondary-button" type="button" data-practice-send="${escapeHtml(topic.topic_id)}">${resend ? 'Send the updated article' : 'Approve and send'} to WordPress (${plural(targets.length, 'website')})</button>` : ''}
          </div>
        </li>`;
      }).join('')}
    </ul>
    ${data.sites.length ? `
    <table class="admin-practice-sites">
      <thead><tr><th>Website</th><th>Topic</th><th>Status</th><th></th></tr></thead>
      <tbody>${data.sites.map((site) => {
        const stage = practiceSiteStage(site);
        const link = site.sent?.published_url;
        return `<tr>
          <td><strong>${escapeHtml(site.practice_names.join(' · '))}</strong><small>${escapeHtml(site.website_domain || 'No website')}</small></td>
          <td>${escapeHtml(topics.get(site.topic_id ?? '')?.topic_title ?? '—')}</td>
          <td>${escapeHtml(practiceSiteStatus(site))}${link ? ` · <a href="${escapeHtml(link)}" target="_blank" rel="noopener">View on WordPress</a>` : ''}</td>
          <td>${canMarkLive && stage === 'on_wordpress' ? `<button class="admin-text-button" type="button" data-practice-live="${escapeHtml(site.practice_id)}" data-topic-id="${escapeHtml(site.topic_id ?? '')}">Mark published</button>` : ''}</td>
        </tr>`;
      }).join('')}</tbody>
    </table>` : ''}
    <div class="admin-practice-actions">
      ${canWrite ? `<button class="admin-secondary-button" type="button" data-practice-write>${anyWritten ? 'Write the articles again' : 'Write practice articles'}</button>` : ''}
      <button class="admin-text-button" type="button" data-practice-list ${data.sites.length ? '' : 'disabled'}>Download practice list (CSV)</button>
      <button class="admin-text-button" type="button" data-practice-refresh>Refresh</button>
    </div>
    <p class="admin-practice-note" role="status">${escapeHtml(note)}</p>`;
  panel.querySelector<HTMLButtonElement>('[data-practice-write]')?.addEventListener('click', (event) => void writePracticeArticles(campaignId, event.currentTarget as HTMLButtonElement));
  panel.querySelector<HTMLButtonElement>('[data-practice-list]')?.addEventListener('click', () => downloadPracticeList(campaignId));
  panel.querySelector<HTMLButtonElement>('[data-practice-refresh]')?.addEventListener('click', () => void loadPracticeArticles(campaignId));
  for (const button of panel.querySelectorAll<HTMLButtonElement>('[data-practice-download]')) {
    button.addEventListener('click', () => downloadPracticeArticle(campaignId, button.dataset.practiceDownload ?? ''));
  }
  for (const button of panel.querySelectorAll<HTMLButtonElement>('[data-practice-send]')) {
    button.addEventListener('click', () => void sendPracticeArticle(campaignId, button.dataset.practiceSend ?? '', button));
  }
  for (const button of panel.querySelectorAll<HTMLButtonElement>('[data-practice-live]')) {
    button.addEventListener('click', () => void markPracticeArticleLive(campaignId, button.dataset.topicId ?? '', button.dataset.practiceLive ?? '', button));
  }
}

async function sendPracticeArticle(campaignId: string, topicId: string, button: HTMLButtonElement): Promise<void> {
  const data = practiceArticles.get(campaignId);
  const topic = data?.topics.find((entry) => entry.topic_id === topicId);
  if (!data || !topic) return;
  const targets = practiceSendTargets(data, topic);
  if (!targets.length) return;
  const names = targets.map((site) => `• ${site.practice_names.join(' · ')}${site.sent ? ' (sends again; updates any post already there)' : ''}`).join('\n');
  const confirmed = window.confirm(`Approve "${String(topic.metadata.h1 || topic.topic_title)}" and send it to WordPress for ${targets.length} website${targets.length === 1 ? '' : 's'}?\n\n${names}\n\nIt has no byline or doctor bio. Each post waits on WordPress until it is pushed live through Headless Hostman. Nothing is emailed.`);
  if (!confirmed) return;
  button.disabled = true;
  try {
    await postAdminCommand({ action: 'send_practice_article', campaign_id: campaignId, topic_id: topicId, practice_ids: targets.map((site) => site.practice_id) });
    await loadPracticeArticles(campaignId, 'Sending to WordPress. Each website takes about a minute; refresh to check.');
  } catch (error) {
    button.disabled = false;
    renderPracticeArticles(campaignId, friendlyCommandError(error));
  }
}

async function markPracticeArticleLive(campaignId: string, topicId: string, practiceId: string, button: HTMLButtonElement): Promise<void> {
  if (!window.confirm('Mark this practice article as published? Do this after it has been pushed live through Headless Hostman.')) return;
  button.disabled = true;
  try {
    await postAdminCommand({ action: 'mark_practice_article_live', campaign_id: campaignId, topic_id: topicId, practice_id: practiceId });
    await loadPracticeArticles(campaignId, 'Marked as published.');
  } catch (error) {
    button.disabled = false;
    renderPracticeArticles(campaignId, friendlyCommandError(error));
  }
}

async function writePracticeArticles(campaignId: string, button: HTMLButtonElement): Promise<void> {
  const data = practiceArticles.get(campaignId);
  if (!data) return;
  const confirmed = window.confirm(`Write a practice article for each of the ${data.topics.length} topics in "${data.campaign_name}"?\n\nEach one is written from this month's doctor articles on that topic, so it is best to do this after the interview deadline. It takes about 5 to 20 minutes, and you can leave this page. Writing again replaces the articles shown here.`);
  if (!confirmed) return;
  button.disabled = true;
  try {
    await postAdminCommand({ action: 'create_practice_articles', campaign_id: campaignId });
    await loadPracticeArticles(campaignId, 'The practice articles are being written. Refresh in a few minutes to download them.');
  } catch (error) {
    button.disabled = false;
    renderPracticeArticles(campaignId, friendlyCommandError(error));
  }
}

function saveFile(contents: string, filename: string, type: string): void {
  const blob = new Blob([contents], { type });
  const objectUrl = URL.createObjectURL(blob);
  const anchor = document.createElement('a');
  anchor.href = objectUrl;
  anchor.download = filename;
  document.body.appendChild(anchor);
  anchor.click();
  anchor.remove();
  window.setTimeout(() => URL.revokeObjectURL(objectUrl), 1000);
}

const practiceFileName = (value: string): string => value.toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '').slice(0, 60) || 'article';

function practiceSlug(topic: PracticeArticleTopic): string {
  return topic.wordpress_slug || String(topic.metadata.slug ?? '');
}

// One self-contained file per topic: the WordPress fields, the HTML to paste into the code editor, a preview, and the
// review notes. Website fields such as [hh_short name="practice_name"] fill in on each practice's website.
function downloadPracticeArticle(campaignId: string, topicId: string): void {
  const data = practiceArticles.get(campaignId);
  const topic = data?.topics.find((entry) => entry.topic_id === topicId);
  if (!data || !topic || !topic.article_html) return;
  const field = (label: string, value: unknown) => `<dt>${escapeHtml(label)}</dt><dd>${escapeHtml(String(value ?? '') || '—')}</dd>`;
  const practices = data.sites.filter((site) => site.topic_id === topicId).map((site) => site.practice_names.join(' · '));
  const html = `<!doctype html>
<html lang="en"><head><meta charset="utf-8"><title>${escapeHtml(String(topic.metadata.h1 ?? topic.topic_title))}</title>
<style>body{font-family:system-ui,sans-serif;max-width:860px;margin:32px auto;padding:0 20px;line-height:1.55;color:#1d2a30}dt{font-weight:700;margin-top:10px}dd{margin:2px 0 0}textarea{width:100%;height:280px;font:12px/1.4 monospace}.box{border:1px solid #d5dee3;border-radius:8px;padding:6px 24px 20px;margin-top:12px}pre{white-space:pre-wrap;background:#f5f7f8;padding:16px;border-radius:8px}</style>
</head><body>
<p><strong>Practice article</strong> · ${escapeHtml(data.campaign_name)} · ${escapeHtml(topic.topic_title)}</p>
<p>No byline or doctor bio. Website fields such as [hh_short name="practice_name"] fill in automatically on each practice's website.</p>
<h2>WordPress fields</h2>
<dl>${field('SEO title', topic.metadata.seo_title)}${field('Slug', practiceSlug(topic))}${field('Meta description', topic.metadata.meta_description)}${field('Focus keyphrase', topic.metadata.focus_keyphrase)}${field('Featured image', topic.featured_image_source_url)}${field('Featured image alt text', topic.featured_image_alt_text)}${field('Practices assigned this article', practices.join('; '))}</dl>
<h2>HTML to paste into WordPress (code editor)</h2>
<textarea readonly>${escapeHtml(topic.article_html)}</textarea>
<h2>Preview</h2>
<div class="box">${topic.article_html}</div>
<h2>Review notes</h2>
<pre>${escapeHtml(topic.review_document_markdown)}</pre>
</body></html>
`;
  saveFile(html, `practice-article-${practiceFileName(topic.topic_title)}.html`, 'text/html;charset=utf-8');
}

function downloadPracticeList(campaignId: string): void {
  const data = practiceArticles.get(campaignId);
  if (!data) return;
  const topics = new Map(data.topics.map((topic) => [topic.topic_id, topic]));
  const header = ['Practice', 'Website', 'Assigned topic', 'Article status', 'WordPress status', 'WordPress link', 'Article title (H1)', 'SEO title', 'Slug', 'Meta description', 'Focus keyphrase', 'Featured image', 'Featured image alt text'];
  const lines = [header.map(csvCell).join(',')];
  for (const site of data.sites) {
    const topic = site.topic_id ? topics.get(site.topic_id) : undefined;
    lines.push([
      site.practice_names.join('; '), site.website_domain ?? '', topic?.topic_title ?? '',
      topic?.generated_at ? 'Ready' : 'Not written yet', practiceSiteStatus(site), site.sent?.published_url ?? '',
      topic?.metadata.h1 ?? '', topic?.metadata.seo_title ?? '',
      topic ? practiceSlug(topic) : '', topic?.metadata.meta_description ?? '', topic?.metadata.focus_keyphrase ?? '',
      topic?.featured_image_source_url ?? '', topic?.featured_image_alt_text ?? '',
    ].map(csvCell).join(','));
  }
  saveFile(`\uFEFF${lines.join('\r\n')}\r\n`, `aac-practice-articles-${campaignId.replace(/[^A-Za-z0-9_-]/g, '_')}.csv`, 'text/csv;charset=utf-8');
}

// Moves the campaign's interview deadline; every unused interview link (invitation, reminder, resent, exported) moves with
// it. Reminders follow the new date. No email is sent about the change.
async function changeCampaignDeadline(button: HTMLButtonElement): Promise<void> {
  const campaignId = button.dataset.changeDeadline ?? '';
  const campaignName = button.dataset.campaignName ?? campaignId;
  const current = button.dataset.currentDeadline ?? '';
  if (!campaignId) return;
  const answer = window.prompt(`New interview deadline for "${campaignName}" (YYYY-MM-DD)${current ? `\nCurrent deadline: ${current}` : '\nThis campaign has no deadline now.'}\n\nEvery interview link that has not been used yet will work until 11:59 PM Central on the new date. Reminders follow the new date. No email is sent about the change.`, current);
  if (answer === null) return;
  const deadline = answer.trim();
  if (!/^\d{4}-\d{2}-\d{2}$/.test(deadline)) {
    setCampaignMessage('Enter the new deadline as YYYY-MM-DD, for example 2026-12-18.');
    return;
  }
  const originalText = button.textContent || 'Change deadline';
  button.disabled = true;
  button.textContent = 'Saving…';
  setCampaignMessage('');
  try {
    const result = await postAdminCommand({ action: 'change_campaign_deadline', campaign_id: campaignId, interview_deadline: deadline });
    const links = Number(result.open_link_count ?? 0);
    setCampaignMessage(`Deadline changed to ${deadline}. ${links} open interview link${links === 1 ? '' : 's'} now work until 11:59 PM Central that day.`);
    await initializeAdmin();
  } catch (error) {
    setCampaignMessage(friendlyCommandError(error));
  } finally {
    button.disabled = false;
    button.textContent = originalText;
  }
}

type ExportedLink = { doctor_id: string; doctor_name: string; credentials: string | null; email: string; practice_name: string | null;
  topic_sort_order: number | string; topic_title: string; interview_url: string };

const csvCell = (value: unknown): string => {
  const text = String(value ?? '');
  return /[",\n\r]/.test(text) ? `"${text.replace(/"/g, '""')}"` : text;
};

// Fresh interview links for the doctors still to interview (no interview yet, practice not covered), one row per doctor
// with every topic's link, for example to paste into Empower tasks. No email is sent; earlier links keep working.
async function exportInterviewLinks(button: HTMLButtonElement): Promise<void> {
  const campaignId = button.dataset.exportLinks ?? '';
  const campaignName = button.dataset.campaignName ?? campaignId;
  if (!campaignId) return;
  const confirmed = window.confirm(`Create fresh interview links for every doctor in "${campaignName}" who has not recorded an interview yet (and whose practice has no article yet)?\n\nNo email is sent, and the links in their invitations keep working. Each link lets whoever has it record an interview as that doctor, so share the spreadsheet only with the doctor it belongs to (for example, in a private Empower task).`);
  if (!confirmed) return;
  const originalText = button.textContent || 'Export interview links';
  button.disabled = true;
  button.textContent = 'Creating links…';
  setCampaignMessage('');
  try {
    const result = await postAdminCommand({ action: 'export_interview_links', campaign_id: campaignId });
    const links = (Array.isArray(result.links) ? result.links : []) as ExportedLink[];
    if (!links.length) {
      setCampaignMessage('Everyone in this campaign has recorded an interview or is covered by a colleague, so there were no links to create.');
      return;
    }
    const doctors = new Map<string, ExportedLink[]>();
    for (const link of links) {
      if (!doctors.has(link.doctor_id)) doctors.set(link.doctor_id, []);
      doctors.get(link.doctor_id)?.push(link);
    }
    const topicCount = Math.max(...[...doctors.values()].map((rows) => rows.length));
    const header = ['Doctor', 'Credentials', 'Email', 'Practice'];
    for (let index = 1; index <= topicCount; index += 1) header.push(`Topic ${index}`, `Link ${index}`);
    const lines = [header.map(csvCell).join(',')];
    for (const rows of doctors.values()) {
      rows.sort((a, b) => Number(a.topic_sort_order) - Number(b.topic_sort_order));
      const first = rows[0];
      const cells: unknown[] = [first.doctor_name, first.credentials ?? '', first.email, first.practice_name ?? ''];
      for (const row of rows) cells.push(row.topic_title, row.interview_url);
      lines.push(cells.map(csvCell).join(','));
    }
    const blob = new Blob([lines.join('\r\n') + '\r\n'], { type: 'text/csv;charset=utf-8' });
    const objectUrl = URL.createObjectURL(blob);
    const anchor = document.createElement('a');
    anchor.href = objectUrl;
    anchor.download = `aac-interview-links-${campaignId.replace(/[^A-Za-z0-9_-]/g, '_')}.csv`;
    document.body.appendChild(anchor);
    anchor.click();
    anchor.remove();
    window.setTimeout(() => URL.revokeObjectURL(objectUrl), 1000);
    setCampaignMessage(`Interview links created for ${doctors.size} doctor${doctors.size === 1 ? '' : 's'} and downloaded. No emails were sent.`);
  } catch (error) {
    setCampaignMessage(friendlyCommandError(error));
  } finally {
    button.disabled = false;
    button.textContent = originalText;
  }
}

async function downloadCampaignStatusCsv(button: HTMLButtonElement): Promise<void> {
  const campaignId = button.dataset.exportCampaign ?? '';
  if (!campaignId) return;
  // "final": one row per practice with the article published for its website this month; otherwise the status roster.
  const final = button.dataset.exportKind === 'final';
  const label = final ? 'Final campaign CSV' : 'Campaign status CSV';
  const originalText = button.textContent || 'Download status CSV';
  button.disabled = true;
  button.textContent = 'Preparing CSV…';
  setCampaignMessage('');
  try {
    const response = await fetch(`/api/admin/campaigns/${encodeURIComponent(campaignId)}/${final ? 'final' : 'status'}.csv`, { headers: { Accept: 'text/csv' } });
    if (!response.ok) {
      const raw = await response.text();
      let message = `The ${label.toLowerCase()} could not be downloaded.`;
      try {
        const body = JSON.parse(raw) as ApiError;
        message = body.message || message;
      } catch {
        if (raw.trim()) message = raw.slice(0, 400);
      }
      throw new Error(message);
    }
    const blob = await response.blob();
    const objectUrl = URL.createObjectURL(blob);
    const link = document.createElement('a');
    link.href = objectUrl;
    link.download = `aac-campaign-${final ? 'final' : 'status'}-${campaignId.replace(/[^A-Za-z0-9_-]/g, '_')}.csv`;
    document.body.appendChild(link);
    link.click();
    link.remove();
    window.setTimeout(() => URL.revokeObjectURL(objectUrl), 1000);
    setCampaignMessage(`${label} downloaded.`);
  } catch (error) {
    setCampaignMessage(error instanceof Error ? error.message : `The ${label.toLowerCase()} could not be downloaded.`);
  } finally {
    button.disabled = false;
    button.textContent = originalText;
  }
}

async function updateCampaignArchive(button: HTMLButtonElement): Promise<void> {
  const campaignId = button.dataset.campaignId ?? '';
  const action = button.dataset.campaignAction;
  if (!campaignId || (action !== 'archive_campaign' && action !== 'restore_campaign')) return;
  const archiving = action === 'archive_campaign';
  const confirmed = window.confirm(archiving
    ? 'Archive this campaign in the dashboard history? This only changes the dashboard view; it does not stop invitations, interviews, reviews, or publishing. You can restore it later.'
    : 'Restore this campaign to the unarchived dashboard history?');
  if (!confirmed) return;
  button.disabled = true;
  setCampaignMessage(archiving ? 'Archiving campaign…' : 'Restoring campaign…');
  try {
    await postAdminCommand({ action, campaign_id: campaignId });
    setCampaignMessage(archiving ? 'Campaign archived. Its workflow and article records are unchanged.' : 'Campaign restored.');
    await initializeAdmin();
  } catch (error) {
    setCampaignMessage(error instanceof Error ? error.message : 'The campaign archive state could not be changed.');
    button.disabled = false;
  }
}

function eventRow(event: WorkflowEvent): string {
  return `
    <li class="admin-event admin-event-${escapeHtml(event.severity)}">
      <span class="admin-event-dot" aria-hidden="true"></span>
      <div>
        <strong>${escapeHtml(titleCase(event.event_type))}</strong>
        <p>${escapeHtml(titleCase(event.entity_type))} · ${escapeHtml(event.entity_id)}</p>
        <small>${escapeHtml(event.source_system || 'Unknown source')} · ${escapeHtml(formatDate(event.event_timestamp, true))}</small>
      </div>
    </li>`;
}

function renderDiagnostics(data: AdminResponse): string {
  const errors = data.overview.recent_events.filter((event) => event.severity === 'error');
  const failures = data.overview.communication_failures;
  return `
    <div class="admin-diagnostic-grid">
      <section class="admin-panel" id="errors">
        <div class="admin-panel-heading">
          <div><span class="admin-kicker">Diagnostics</span><h2>Error surfaces</h2></div>
          <span class="admin-count">${errors.length + failures.length} recent</span>
        </div>
        <div class="admin-error-list">
          ${errors.slice(0, 8).map((event) => `
            <article class="admin-error-card">
              ${statusPill('Workflow failed')}
              <h3>${escapeHtml(titleCase(event.event_type))}</h3>
              <p>${escapeHtml(titleCase(event.entity_type))} · ${escapeHtml(event.entity_id)}</p>
              <time>${escapeHtml(formatDate(event.event_timestamp, true))}</time>
            </article>`).join('')}
          ${failures.slice(0, 8).map((failure) => `
            <article class="admin-error-card">
              ${statusPill('Communication failed')}
              <h3>${escapeHtml(titleCase(failure.communication_type))}</h3>
              <p>${escapeHtml(titleCase(failure.channel))} · ${escapeHtml(failure.recipient || failure.doctor_id)}</p>
              <time>${escapeHtml(formatDate(failure.sent_at, true))}</time>
            </article>`).join('')}
          ${errors.length || failures.length ? '' : '<div class="admin-empty admin-empty-good">No recent workflow or communication errors.</div>'}
        </div>
      </section>
      <section class="admin-panel" id="timeline">
        <div class="admin-panel-heading">
          <div><span class="admin-kicker">Audit trail</span><h2>Workflow timeline</h2></div>
          <span class="admin-count">Latest 150</span>
        </div>
        <ol class="admin-event-list">
          ${data.overview.recent_events.length ? data.overview.recent_events.slice(0, 40).map(eventRow).join('') : '<li class="admin-empty">No workflow events are recorded yet.</li>'}
        </ol>
      </section>
    </div>`;
}

function renderAdminControls(data: AdminResponse): string {
  const enabled = data.capabilities.actionsEnabled;
  return `
    <section class="admin-control-grid" id="controls">
      <article class="admin-control-card admin-control-primary">
        <span class="admin-kicker">New work</span>
        <h2>Start an article campaign</h2>
        <p>Create one monthly campaign with three topics — one shared theme or three unique topics — and a selected doctor list. Launching is handed to n8n and recorded in BigQuery.</p>
        <button class="admin-primary-button" id="open-campaign-builder" type="button" ${enabled ? '' : 'disabled'}>New campaign</button>
        ${enabled ? '' : '<small>The form is ready; activation is waiting for the audited command workflow and an assigned administrator.</small>'}
      </article>
      <article class="admin-control-card" id="admins">
        <span class="admin-kicker">Access</span>
        <h2>Users and permissions</h2>
        <div class="admin-current-user"><span>${escapeHtml(data.viewer.email || 'Workspace user')}</span>${statusPill(data.capabilities.role)}</div>
        <ul class="admin-permission-list">
          <li><strong>Viewer</strong><span>Campaigns, content, timelines, and diagnostics</span></li>
          <li><strong>Administrator</strong><span>Viewer access plus audited approvals and campaign launch</span></li>
        </ul>
        <p class="admin-control-note">Cloudflare controls who may sign in. Administrator privileges are maintained separately so dashboard viewers cannot change workflow state.</p>
        <a class="admin-secondary-link" href="/admin/access">View and manage users</a>
      </article>
    </section>`;
}

function renderAccess(data: AdminResponse): string {
  const canManage = data.capabilities.role === 'administrator';
  const administratorList = data.access.actionAdministrators.length
    ? `<ul class="admin-access-user-list">${data.access.actionAdministrators.map((email) => `<li><span>${escapeHtml(email)}</span>${statusPill('administrator')}</li>`).join('')}</ul>`
    : '<div class="admin-empty">Administrator email details are visible only to an administrator.</div>';
  return `
    <section class="admin-panel admin-access-panel" id="access">
      <div class="admin-panel-heading">
        <div><span class="admin-kicker">Security</span><h2>Access and users</h2></div>
        <span class="admin-count">${escapeHtml(data.access.signInProvider)}</span>
      </div>
      <div class="admin-access-grid">
        <article class="admin-access-card">
          <span class="admin-access-step">1</span>
          <h3>Dashboard sign-in</h3>
          <p>Cloudflare Access policies decide who can open the dashboard. Use the policy tester to check a person before saving a change.</p>
          ${canManage && data.access.signInManagementUrl
            ? `<a class="admin-primary-button admin-link-button" href="${escapeHtml(data.access.signInManagementUrl)}" target="_blank" rel="noreferrer">Manage sign-in access</a>`
            : '<small>Only an administrator can open the access-management console.</small>'}
        </article>
        <article class="admin-access-card">
          <span class="admin-access-step">2</span>
          <h3>Administrator privileges</h3>
          <p>These users can launch campaigns and record audited approvals. Everyone else who passes Cloudflare Access remains a viewer.</p>
          ${administratorList}
          ${canManage && data.access.roleManagementUrl
            ? `<a class="admin-secondary-link" href="${escapeHtml(data.access.roleManagementUrl)}" target="_blank" rel="noreferrer">Edit administrator list</a>`
            : ''}
        </article>
      </div>
      <div class="admin-access-guidance">
        <strong>To add someone</strong>
        <span>First include their Apex account in the Cloudflare Access policy. Then add their email to <code>ADMIN_ACTION_EMAILS</code> only if they should be an administrator. Separate multiple administrator emails with commas and deploy the Worker setting.</span>
      </div>
    </section>`;
}

async function fetchCampaignTemplate(campaignId: string): Promise<CampaignTemplate> {
  const response = await fetch(`/api/admin/campaigns/${encodeURIComponent(campaignId)}/template`, {
    headers: { Accept: 'application/json' },
  });
  const raw = await response.text();
  let body: unknown = {};
  if (raw.trim()) {
    try { body = JSON.parse(raw); }
    catch { body = { message: raw.slice(0, 500) }; }
  }
  if (!response.ok) {
    throw new Error(body && typeof body === 'object' && 'message' in body ? String(body.message) : 'The campaign could not be duplicated.');
  }
  const result = body as CampaignTemplateResponse;
  if (!result.template) throw new Error('The campaign template was empty.');
  return result.template;
}

function setCampaignField(form: HTMLFormElement, name: string, value: string): void {
  const field = form.elements.namedItem(name);
  if (field instanceof HTMLInputElement || field instanceof HTMLTextAreaElement || field instanceof HTMLSelectElement) {
    field.value = value;
  }
}

async function duplicateCampaign(campaignId: string): Promise<void> {
  const dialog = document.querySelector<HTMLDialogElement>('#admin-campaign-dialog');
  const form = document.querySelector<HTMLFormElement>('#admin-campaign-form');
  const message = document.querySelector<HTMLElement>('#campaign-form-message');
  if (!dialog || !form) return;

  if (message) message.textContent = 'Loading campaign…';
  dialog.showModal();

  try {
    const template = await fetchCampaignTemplate(campaignId);
    form.reset();

    setCampaignField(form, 'campaign_name', `${template.campaign_name} Copy`);
    setCampaignField(form, 'campaign_month', template.campaign_month.slice(0, 7));
    setCampaignField(form, 'send_mode', 'now');
    setCampaignField(form, 'scheduled_send_local', '');
    setCampaignField(form, 'interview_deadline', '');
    setCampaignField(form, 'training_resource_url', template.training_resource_url ?? '');
    setCampaignField(form, 'launch_confirmation', '');
    const reminderCheckbox = form.elements.namedItem('send_doctor_review_reminders');
    if (reminderCheckbox instanceof HTMLInputElement) reminderCheckbox.checked = template.send_doctor_review_reminders !== false;
    setCampaignField(form, 'interview_reminders', template.interview_reminders || 'auto');

    const audience = form.elements.namedItem('audience') as HTMLSelectElement | null;
    if (audience) {
      audience.value = template.audience;
      audience.dispatchEvent(new Event('change'));
    }

    const sendMode = form.elements.namedItem('send_mode') as HTMLSelectElement | null;
    sendMode?.dispatchEvent(new Event('change'));

    const topics = [...template.topics].sort((a, b) => Number(a.topic_sort_order) - Number(b.topic_sort_order));
    const sharesTopicOneDetails = (topic: CampaignTemplateTopic | undefined) => Boolean(topic && topics[0]) &&
      CAMPAIGN_TOPIC_SHARED_FIELDS.every((field) => (topic?.[field] ?? '') === (topics[0]?.[field] ?? ''));
    const sharedTheme = sharesTopicOneDetails(topics[1]) && sharesTopicOneDetails(topics[2]);
    setCampaignField(form, 'topic_layout', sharedTheme ? 'shared_theme' : 'unique');
    for (let index = 0; index < 3; index += 1) {
      const number = index + 1;
      const topic = topics[index];
      setCampaignField(form, `topic_${number}`, topic?.topic_title ?? '');
      setCampaignField(form, `topic_${number}_wordpress_slug`, topic?.wordpress_slug ?? '');
      setCampaignField(form, `topic_${number}_featured_image_source_url`, topic?.featured_image_source_url ?? '');
      setCampaignField(form, `topic_${number}_featured_image_alt_text`, topic?.featured_image_alt_text ?? '');
    }

    const recipientIds = new Set(template.recipients.map((recipient) => recipient.doctor_id));
    form.querySelectorAll<HTMLInputElement>('input[name="doctor_ids"]').forEach((checkbox) => {
      checkbox.checked = recipientIds.has(checkbox.value);
    });
    form.querySelector<HTMLInputElement>('#campaign-doctor-search')?.dispatchEvent(new Event('input'));
    syncCampaignTopicImages(form);

    const missingAssetFields = topics.some((topic) =>
      !topic?.featured_image_source_url ||
      !topic?.featured_image_alt_text
    );
    if (message) {
      message.textContent = missingAssetFields
        ? 'Campaign duplicated. This older campaign is missing one or more image fields; complete those before launch.'
        : 'Campaign duplicated. Review the new name, month, recipients, and send timing before launch.';
    }
  } catch (error) {
    if (message) message.textContent = error instanceof Error ? error.message : 'The campaign could not be duplicated.';
  }
}

/** With one monthly theme, Topics 2 and 3 reuse these Topic 1 values. */
const CAMPAIGN_TOPIC_SHARED_FIELDS = [
  'wordpress_slug',
  'featured_image_source_url',
  'featured_image_alt_text',
] as const;

const WORDPRESS_SLUG_PATTERN = /^[a-z0-9]+(?:-[a-z0-9]+)*$/;
const WORDPRESS_SLUG_MAX_LENGTH = 100;

function suggestWordPressSlug(title: string): string {
  return title
    .normalize('NFKD')
    .replace(/[̀-ͯ]/g, '')
    .toLowerCase()
    .replace(/['’]/g, '')
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '')
    .slice(0, WORDPRESS_SLUG_MAX_LENGTH)
    .replace(/-+$/g, '');
}

function renderCampaignTopicFields(number: number): string {
  const canShare = number > 1;
  return `
          <fieldset class="admin-topic-assets" data-campaign-topic="${number}"><legend>Topic ${number}</legend>
            <label>Topic ${number}<input name="topic_${number}" required /></label>
            <div class="admin-topic-image-fields" data-topic-shared-fields="${number}">
            <label>Topic ${number} WordPress URL slug (optional)
              <span class="admin-slug-row">
                <input name="topic_${number}_wordpress_slug" maxlength="${WORDPRESS_SLUG_MAX_LENGTH}" pattern="[a-z0-9]+(-[a-z0-9]+)*" autocomplete="off" spellcheck="false" placeholder="Example: why-brushing-before-bed-matters" />
                <button class="admin-text-button" type="button" data-suggest-slug="${number}">Suggest from topic</button>
              </span>
              <small>Lowercase letters, numbers, and hyphens. Every article written on this topic uses this slug on its practice website. Leave blank to use the slug the article writer recommends.</small>
            </label>
              <label>Topic ${number} featured image central source URL<input name="topic_${number}_featured_image_source_url" type="url" required placeholder="https://apexparent.hostmanpowered.com/wp-content/uploads/..." /></label>
              <label>Topic ${number} featured image alt text<input name="topic_${number}_featured_image_alt_text" required minlength="8" /></label>
            </div>
            ${canShare ? `<p class="admin-muted admin-topic-image-note" data-topic-shared-note="${number}">One monthly theme: this topic uses the WordPress URL slug, featured image, and alt text entered under Topic 1.</p>` : ''}
          </fieldset>`;
}

function campaignUsesSharedTheme(form: HTMLFormElement): boolean {
  const layout = form.elements.namedItem('topic_layout') as HTMLSelectElement | null;
  return (layout?.value ?? 'shared_theme') === 'shared_theme';
}

/** With one monthly theme, hides Topics 2 and 3's slug and image fields because they reuse Topic 1's. */
function syncCampaignTopicImages(form: HTMLFormElement): void {
  const sharedTheme = campaignUsesSharedTheme(form);
  for (const number of [2, 3]) {
    const fields = form.querySelector<HTMLElement>(`[data-topic-shared-fields="${number}"]`);
    const note = form.querySelector<HTMLElement>(`[data-topic-shared-note="${number}"]`);
    if (fields) {
      fields.hidden = sharedTheme;
      fields.querySelectorAll('input, select, button').forEach((field) => { (field as HTMLInputElement | HTMLSelectElement | HTMLButtonElement).disabled = sharedTheme; });
    }
    if (note) note.hidden = !sharedTheme;
  }
}

function bindCampaignTopicFields(form: HTMLFormElement): void {
  const layout = form.querySelector('#campaign-topic-layout') as HTMLSelectElement | null;
  layout?.addEventListener('change', () => syncCampaignTopicImages(form));
  form.querySelectorAll<HTMLButtonElement>('[data-suggest-slug]').forEach((button) => {
    button.addEventListener('click', () => {
      const number = button.dataset.suggestSlug;
      const title = String((form.elements.namedItem(`topic_${number}`) as HTMLInputElement | null)?.value ?? '');
      const slugField = form.elements.namedItem(`topic_${number}_wordpress_slug`) as HTMLInputElement | null;
      if (slugField) slugField.value = suggestWordPressSlug(title);
    });
  });
  // form.reset() restores the default layout before the browser updates field values.
  form.addEventListener('reset', () => window.setTimeout(() => syncCampaignTopicImages(form), 0));
  syncCampaignTopicImages(form);
}

function renderDashboard(data: AdminResponse): void {
  const generated = formatDate(data.overview.generated_at, true);
  app.innerHTML = `
    <div class="admin-shell">
      <aside class="admin-sidebar">
        <img src="/brand/colormark_landscape.svg" alt="Apex Dental Partners" />
        <nav aria-label="Admin navigation">
          <a href="#overview" class="is-active">Overview</a>
          <a href="#controls">Actions</a>
          <a href="#work-queue">Work queue</a>
          <a href="#campaigns">Campaigns</a>
          <a href="/admin/access">Access</a>
          <a href="#errors">Diagnostics</a>
          <a href="#timeline">Timeline</a>
        </nav>
        <div class="admin-readonly-note"><strong>${data.capabilities.actionsEnabled ? 'Administrator' : 'Read-only access'}</strong><span>${data.capabilities.actionsEnabled ? 'Every action is routed through n8n and written to the audit history.' : 'Viewing is live. Workflow changes remain disabled until an administrator is assigned.'}</span></div>
      </aside>
      <main class="admin-main" id="overview">
        <header class="admin-header">
          <div><span class="admin-kicker">Apex content platform</span><h1>Content operations</h1><p>Campaigns, clinicians, articles, and workflow health in one view.</p></div>
          <div class="admin-user-area">
            <span>${escapeHtml(data.viewer.email || 'Workspace user')}</span>
            <button class="admin-refresh" id="refresh-admin" type="button">Refresh data</button>
            <small>Updated ${escapeHtml(generated)}</small>
          </div>
        </header>
        ${renderSummary(data)}
        ${renderAdminControls(data)}
        ${renderAccess(data)}
        ${renderQueue(data)}
        ${renderCampaigns(data)}
        ${renderDiagnostics(data)}
        <footer class="admin-footer"><span></span>BigQuery is the system of record · n8n remains the orchestration layer · ${data.capabilities.actionsEnabled ? 'Actions are audited' : 'Actions await secure workflow activation'}<strong>PRIVATE PRACTICE REIMAGINED®</strong></footer>
      </main>
      <dialog class="admin-detail-dialog" id="admin-detail-dialog"><div id="admin-detail-content"></div><button class="admin-dialog-close" id="admin-dialog-close" type="button" aria-label="Close details">×</button></dialog>
      <dialog class="admin-campaign-dialog" id="admin-campaign-dialog">
        <button class="admin-dialog-close" id="campaign-dialog-close" type="button" aria-label="Close campaign builder">×</button>
        <span class="admin-kicker">New campaign</span><h2>Start an article campaign</h2>
        <p>Select doctors from the linked directory so each article keeps the correct practice and publishing-site relationship. Presentation previews save the transcript but do not create or publish an article.</p>

        <div class="admin-campaign-instructions">
          <strong>Before you start</strong>
          <ol>
            <li>Create or obtain one approved featured image for the month's theme, or one for each topic if the three topics are unrelated.</li>
            <li><a href="https://apexparent.hostmanpowered.com/wp-admin/upload.php?mlo-category=all-files" target="_blank" rel="noreferrer">Upload each image once to the Apex Parent Media Library</a>.</li>
            <li>For each image, copy the <strong>direct file URL</strong>. It must begin with <code>https://apexparent.hostmanpowered.com/wp-content/uploads/</code>. Do not paste the Media Library page URL.</li>
            <li>Have useful alt text ready for each image.</li>
            <li>Optionally, choose the WordPress URL slug for each topic, such as <code>why-brushing-before-bed-matters</code>.</li>
            <li>If you schedule the invitations, choose the local date/time and the timezone where you want the send to occur. The dispatcher checks every minute, so delivery begins shortly after the scheduled time.</li>
          </ol>
        </div>

        <form id="admin-campaign-form" class="admin-campaign-form">
          <label>Audience
            <select name="audience" id="campaign-audience" required>
              <option value="Linked doctors">Linked doctors — full article workflow</option>
              <option value="Presentation preview">Presentation preview — transcript only</option>
            </select>
            <small>The doctor directory is reconciled hourly from the authoritative Doctor Census sheet. Existing campaign history is preserved when roster details change.</small>
          </label>

          <label>Campaign name<input name="campaign_name" required placeholder="October 2026 presentation demo" /></label>
          <label>Campaign month<input name="campaign_month" required type="month" /></label>

          <fieldset class="admin-send-options"><legend>Doctor communications</legend>
            <label>Interview completion deadline (optional)<input name="interview_deadline" type="date" /><small>Topic links expire at 11:59 PM Central on this date. If blank, links do not expire. This deadline applies to completing the interview.</small></label>
            <label>Interview reminders
              <select name="interview_reminders">
                <option value="auto" selected>Recommended: two reminders if doctors have two weeks or more, otherwise one</option>
                <option value="two">Two reminders: 7 days and 2 days before the deadline</option>
                <option value="one">One reminder: 3 days before the deadline</option>
                <option value="none">No interview reminders</option>
              </select>
              <small>Reminders go only to doctors who have not finished an interview, and stop once they or a colleague at their practice finish. None go out within 2 days of the invitation. Without a deadline, one reminder goes out 10 days after the invitation (unless set to none).</small>
            </label>
            <label>Training link or video (optional)<input name="training_resource_url" type="url" placeholder="https://…" /><small>This link is included in the invitation email.</small></label>
            <label class="admin-toggle"><input name="send_doctor_review_reminders" type="checkbox" checked /><span>Send one reminder 48 hours before the doctor review deadline.</span></label>
          </fieldset>

          <fieldset class="admin-send-options"><legend>Invitation timing</legend>
            <label>Send
              <select name="send_mode" id="campaign-send-mode" required>
                <option value="now">As soon as the campaign launches</option>
                <option value="in_10">In about 10 minutes</option>
                <option value="scheduled">Schedule for a specific time</option>
                <option value="none">Don't send invitations: we'll add transcripts</option>
              </select>
              <small id="campaign-no-invitation-note" hidden>No email goes to the doctors. Use this for conversations recorded outside the voice interview: after the campaign is created, open each doctor's row and use “Add a transcript”. One topic is enough; Topics 2 and 3 are optional.</small>
            </label>
            <div id="campaign-schedule-fields" hidden>
              <label>Scheduled local date and time<input name="scheduled_send_local" id="campaign-scheduled-local" type="datetime-local" /></label>
              <label>Timezone
                <select name="scheduled_send_timezone" id="campaign-timezone">
                  <option value="America/Chicago">Central US — America/Chicago</option>
                  <option value="America/Mexico_City">Central Mexico — America/Mexico_City</option>
                  <option value="America/Cancun">Cancún / Quintana Roo — America/Cancun</option>
                  <option value="America/Mazatlan">Mazatlán / Sinaloa — America/Mazatlan</option>
                  <option value="America/Tijuana">Tijuana / Baja California — America/Tijuana</option>
                </select>
              </label>
              <small>Scheduled campaigns stay parked until the selected time. The active dispatcher then releases and sends the invitations.</small>
            </div>
          </fieldset>

          <fieldset class="admin-send-options"><legend>Campaign layout</legend>
            <label>How are this month's three articles organized?
              <select name="topic_layout" id="campaign-topic-layout">
                <option value="shared_theme">One monthly theme — the three articles share one WordPress URL slug and featured image</option>
                <option value="unique">Three unique topics — each article has its own WordPress URL slug and featured image</option>
              </select>
              <small>With a monthly theme, enter the WordPress URL slug and image details once under Topic 1. Topics 2 and 3 use the same ones automatically. Choose “Three unique topics” to give each topic its own. Put the monthly theme in the campaign name.</small>
            </label>
          </fieldset>

          ${[1, 2, 3].map(renderCampaignTopicFields).join('')}

          <fieldset class="admin-recipient-options" id="existing-recipient-section"><legend>Doctors to invite</legend>
            <p class="admin-muted" id="campaign-doctor-guidance">Search the current Doctor Census roster, then select doctors individually. Each selection retains its own primary-practice and website mapping.</p>
            <label class="admin-doctor-search"><span>Search doctors</span><input id="campaign-doctor-search" type="search" placeholder="Search by doctor or practice…" autocomplete="off" /></label>
            <div class="admin-doctor-tools">
              <label class="admin-campaign-sort">Arrange doctors
                <select id="campaign-doctor-sort">
                  <option value="last_name">Last name, A–Z</option>
                  <option value="practice">Practice, then last name</option>
                  <option value="first_name">First name, A–Z</option>
                </select>
              </label>
              <div class="admin-doctor-bulk-actions">
                <button class="admin-text-button" id="select-visible-doctors" type="button">Select all shown</button>
                <button class="admin-text-button" id="clear-doctors" type="button">Deselect all</button>
              </div>
            </div>
            <div class="admin-doctor-selection-summary"><strong id="campaign-doctor-selected-count">0 selected</strong><span id="campaign-doctor-visible-count">${data.overview.campaign_launch_options.doctors.length} shown</span></div>
            <p class="admin-campaign-message" id="campaign-doctor-selection-message" role="status"></p>
            <div id="campaign-doctor-options" class="admin-doctor-scroll-list">
              ${data.overview.campaign_launch_options.doctors.length
                ? data.overview.campaign_launch_options.doctors.map((doctor) => `
                    <label class="admin-recipient-option" data-doctor-search="${escapeHtml(`${doctor.doctor_name} ${doctor.practice_name} ${doctor.email || ''}`.toLowerCase())}" data-doctor-name="${escapeHtml(doctor.doctor_name)}" data-doctor-practice="${escapeHtml(doctor.practice_name)}" data-publishing-ready="${doctor.publishing_ready ? 'true' : 'false'}">
                      <input type="checkbox" name="doctor_ids" value="${escapeHtml(doctor.doctor_id)}" />
                      <span><strong>${escapeHtml([doctor.doctor_name, doctor.credentials].filter(Boolean).join(', '))}</strong><small>${escapeHtml(doctor.practice_name)} · ${escapeHtml(doctor.email || doctor.doctor_id)}</small>${doctor.publishing_ready ? '' : '<em>Presentation preview only until this site is verified</em>'}</span>
                    </label>`).join('')
                : '<div class="admin-empty">No doctors are available yet. Run the Doctor Census sync and refresh the dashboard.</div>'}
            </div>
          </fieldset>

          <label>Type <strong id="campaign-confirm-phrase">SEND INVITATIONS</strong> to confirm
            <input name="launch_confirmation" required autocomplete="off" placeholder="SEND INVITATIONS" />
          </label>

          <div class="admin-form-actions"><button type="button" id="cancel-campaign">Cancel</button><button class="admin-primary-button" type="submit">Launch campaign</button></div>
          <p class="admin-form-message" id="campaign-form-message" role="status"></p>
        </form>
      </dialog>
    </div>`;

  document.querySelector<HTMLButtonElement>('#refresh-admin')?.addEventListener('click', () => void initializeAdmin());
  document.querySelector<HTMLButtonElement>('#admin-dialog-close')?.addEventListener('click', () => {
    document.querySelector<HTMLDialogElement>('#admin-detail-dialog')?.close();
  });
  const campaignDialog = document.querySelector<HTMLDialogElement>('#admin-campaign-dialog');
  document.querySelector<HTMLButtonElement>('#open-campaign-builder')?.addEventListener('click', () => campaignDialog?.showModal());
  document.querySelector<HTMLButtonElement>('#campaign-dialog-close')?.addEventListener('click', () => campaignDialog?.close());
  document.querySelector<HTMLButtonElement>('#cancel-campaign')?.addEventListener('click', () => campaignDialog?.close());

  const campaignAudience = document.querySelector('#campaign-audience') as HTMLSelectElement | null;
  const campaignDoctorSearch = document.querySelector<HTMLInputElement>('#campaign-doctor-search');
  const selectedDoctorCount = document.querySelector<HTMLElement>('#campaign-doctor-selected-count');
  const visibleDoctorCount = document.querySelector<HTMLElement>('#campaign-doctor-visible-count');
  const campaignDoctorGuidance = document.querySelector<HTMLElement>('#campaign-doctor-guidance');
  const campaignSendMode = document.querySelector('#campaign-send-mode') as HTMLSelectElement | null;
  const scheduleFields = document.querySelector<HTMLElement>('#campaign-schedule-fields');
  const scheduledLocal = document.querySelector<HTMLInputElement>('#campaign-scheduled-local');
  const campaignTimezone = document.querySelector('#campaign-timezone') as HTMLSelectElement | null;
  const campaignDoctorSort = document.querySelector('#campaign-doctor-sort') as HTMLSelectElement | null;
  const doctorOptionList = document.querySelector<HTMLElement>('#campaign-doctor-options');
  const doctorSelectionMessage = document.querySelector<HTMLElement>('#campaign-doctor-selection-message');

  const lastNameKey = (name: string): string => {
    if (name.includes(',')) return name.split(',', 1)[0].trim().toLowerCase();
    const parts = name.trim().split(/\s+/).filter(Boolean);
    const last = (parts.pop() ?? '').toLowerCase();
    if (['jr', 'jr.', 'sr', 'sr.', 'ii', 'iii', 'iv'].includes(last) && parts.length) return (parts.pop() ?? '').toLowerCase();
    return last;
  };
  const firstNameKey = (name: string): string => name.includes(',')
    ? (name.split(',').slice(1).join(',').trim().split(/\s+/)[0] ?? '').toLowerCase()
    : (name.trim().split(/\s+/)[0] ?? '').toLowerCase();
  const sortDoctorOptions = (): void => {
    if (!doctorOptionList || !campaignDoctorSort) return;
    const options = Array.from(doctorOptionList.querySelectorAll<HTMLElement>('[data-doctor-search]'));
    options.sort((a, b) => {
      const nameA = a.dataset.doctorName ?? '';
      const nameB = b.dataset.doctorName ?? '';
      const practiceA = a.dataset.doctorPractice ?? '';
      const practiceB = b.dataset.doctorPractice ?? '';
      if (campaignDoctorSort.value === 'practice') {
        const practiceOrder = practiceA.localeCompare(practiceB, undefined, { sensitivity: 'base' });
        if (practiceOrder) return practiceOrder;
      }
      if (campaignDoctorSort.value === 'first_name') {
        const firstNameOrder = firstNameKey(nameA).localeCompare(firstNameKey(nameB), undefined, { sensitivity: 'base' });
        return firstNameOrder || nameA.localeCompare(nameB, undefined, { sensitivity: 'base' });
      }
      const lastNameOrder = lastNameKey(nameA).localeCompare(lastNameKey(nameB), undefined, { sensitivity: 'base' });
      return lastNameOrder || nameA.localeCompare(nameB, undefined, { sensitivity: 'base' });
    });
    options.forEach((option) => doctorOptionList.appendChild(option));
  };

  const syncCampaignRecipients = (): void => {
    const needle = campaignDoctorSearch?.value.trim().toLowerCase() ?? '';
    const fullWorkflow = campaignAudience?.value === 'Linked doctors';
    let visibleCount = 0;
    let selectedCount = 0;
    let unavailableCount = 0;
    document.querySelectorAll<HTMLElement>('[data-doctor-search]').forEach((option) => {
      const checkbox = option.querySelector<HTMLInputElement>('input[type="checkbox"]');
      const eligible = !fullWorkflow || option.dataset.publishingReady === 'true';
      const matches = !needle || (option.dataset.doctorSearch ?? '').includes(needle);
      option.hidden = !matches;
      option.classList.toggle('is-unavailable', !eligible);
      if (checkbox) {
        checkbox.disabled = !eligible;
        if (!eligible) checkbox.checked = false;
      }
      if (matches) {
        visibleCount += 1;
        if (!eligible) unavailableCount += 1;
      }
      if (checkbox?.checked) selectedCount += 1;
    });
    if (visibleDoctorCount) {
      visibleDoctorCount.textContent = fullWorkflow && unavailableCount
        ? `${visibleCount} shown · ${unavailableCount} require setup`
        : `${visibleCount} shown`;
    }
    if (selectedDoctorCount) selectedDoctorCount.textContent = `${selectedCount} selected`;
    if (campaignDoctorGuidance) {
      campaignDoctorGuidance.textContent = fullWorkflow
        ? 'All current Doctor Census records are shown. Doctors whose practice publishing setup has not been verified remain visible but cannot be selected for the full article workflow yet.'
        : 'Search the current Doctor Census roster, then select doctors individually. Presentation previews capture the interview transcript but do not create or publish an article.';
    }
  };

  const syncSendMode = (): void => {
    const scheduled = campaignSendMode?.value === 'scheduled';
    const noInvitations = campaignSendMode?.value === 'none';
    if (scheduleFields) scheduleFields.hidden = !scheduled;
    // Without invitations (transcripts added by the team), one topic is enough: Topics 2 and 3 become optional.
    const noInvitationNote = document.querySelector<HTMLElement>('#campaign-no-invitation-note');
    if (noInvitationNote) noInvitationNote.hidden = !noInvitations;
    document.querySelectorAll<HTMLElement>('[data-campaign-topic="2"], [data-campaign-topic="3"]').forEach((fieldset) => {
      fieldset.querySelectorAll<HTMLInputElement>('input').forEach((input) => {
        if (input.dataset.requiredByDefault === undefined) input.dataset.requiredByDefault = input.required ? 'true' : 'false';
        input.required = !noInvitations && input.dataset.requiredByDefault === 'true';
      });
    });
    const phrase = noInvitations ? 'CREATE CAMPAIGN' : 'SEND INVITATIONS';
    const confirmPhrase = document.querySelector<HTMLElement>('#campaign-confirm-phrase');
    if (confirmPhrase) confirmPhrase.textContent = phrase;
    const confirmInput = document.querySelector<HTMLInputElement>('input[name="launch_confirmation"]');
    if (confirmInput) confirmInput.placeholder = phrase;
    if (scheduledLocal) scheduledLocal.required = scheduled;
    if (campaignTimezone) campaignTimezone.required = scheduled;
  };

  const browserZone = Intl.DateTimeFormat().resolvedOptions().timeZone;
  if (campaignTimezone && browserZone && !Array.from(campaignTimezone.options).some((option) => option.value === browserZone)) {
    campaignTimezone.add(new Option(`Current browser timezone — ${browserZone}`, browserZone, true, true));
  } else if (campaignTimezone && browserZone) {
    campaignTimezone.value = browserZone;
  }

  campaignAudience?.addEventListener('change', syncCampaignRecipients);
  campaignDoctorSearch?.addEventListener('input', syncCampaignRecipients);
  document.querySelector('#campaign-doctor-options')?.addEventListener('change', syncCampaignRecipients);
  campaignDoctorSort?.addEventListener('change', () => {
    sortDoctorOptions();
    syncCampaignRecipients();
  });
  document.querySelector<HTMLButtonElement>('#select-visible-doctors')?.addEventListener('click', () => {
    const visibleOptions = Array.from(document.querySelectorAll<HTMLElement>('[data-doctor-search]')).filter((option) => !option.hidden && !option.querySelector<HTMLInputElement>('input[type="checkbox"]')?.disabled);
    const selectedCount = document.querySelectorAll<HTMLInputElement>('#campaign-doctor-options input[name="doctor_ids"]:checked').length;
    const newSelectionCount = visibleOptions.filter((option) => !option.querySelector<HTMLInputElement>('input[type="checkbox"]')?.checked).length;
    if (selectedCount + newSelectionCount > 200) {
      if (doctorSelectionMessage) doctorSelectionMessage.textContent = 'Campaigns are limited to 200 doctors. Refine the search or deselect doctors first.';
      return;
    }
    if (doctorSelectionMessage) doctorSelectionMessage.textContent = '';
    visibleOptions.forEach((option) => {
      const checkbox = option.querySelector<HTMLInputElement>('input[type="checkbox"]');
      if (checkbox) checkbox.checked = true;
    });
    syncCampaignRecipients();
  });
  document.querySelector<HTMLButtonElement>('#clear-doctors')?.addEventListener('click', () => {
    document.querySelectorAll<HTMLInputElement>('#campaign-doctor-options input[name="doctor_ids"]:checked').forEach((checkbox) => { checkbox.checked = false; });
    if (doctorSelectionMessage) doctorSelectionMessage.textContent = '';
    syncCampaignRecipients();
  });
  campaignSendMode?.addEventListener('change', syncSendMode);
  sortDoctorOptions();
  syncCampaignRecipients();
  syncSendMode();

  document.querySelectorAll<HTMLButtonElement>('[data-campaign-filter]').forEach((button) => {
    button.classList.toggle('is-active', button.dataset.campaignFilter === campaignArchiveFilter);
    button.addEventListener('click', () => {
      campaignArchiveFilter = button.dataset.campaignFilter === 'archived' ? 'archived' : 'active';
      document.querySelectorAll('[data-campaign-filter]').forEach((candidate) => candidate.classList.toggle('is-active', (candidate as HTMLButtonElement).dataset.campaignFilter === campaignArchiveFilter));
      renderCampaignCards();
    });
  });
  const campaignSortSelect = document.querySelector('#admin-campaign-sort') as HTMLSelectElement | null;
  if (campaignSortSelect) campaignSortSelect.value = campaignSort;
  campaignSortSelect?.addEventListener('change', () => {
    campaignSort = campaignSortSelect.value as typeof campaignSort;
    renderCampaignCards();
  });
  renderCampaignCards();

  const campaignForm = document.querySelector<HTMLFormElement>('#admin-campaign-form');
  campaignForm?.addEventListener('submit', (event) => void submitCampaign(event));
  if (campaignForm) bindCampaignTopicFields(campaignForm);
  document.getElementById('admin-queue-campaign')?.addEventListener('change', (event) => {
    queueCampaign = (event.currentTarget as unknown as { value: string }).value;
    queuePage = 0;
    renderQueueRows();
  });
  document.querySelector<HTMLFormElement>('#admin-bulk-step')?.addEventListener('submit', (event) => void submitBulkStep(event));
  document.querySelector<HTMLInputElement>('#admin-queue-search')?.addEventListener('input', (event) => {
    queueSearch = (event.currentTarget as HTMLInputElement).value;
    queuePage = 0;
    renderQueueRows();
  });
  renderQueueRows();
  if (window.location.pathname === '/admin/access') {
    document.querySelector('#access')?.scrollIntoView({ block: 'start' });
  }
}

function parseArticlePackage(value: string | null): { articleHtml: string | null; reviewDocument: string | null } {
  if (!value) return { articleHtml: null, reviewDocument: null };
  try {
    const parsed = JSON.parse(value) as { article_html?: unknown; review_document_markdown?: unknown };
    return {
      articleHtml: typeof parsed.article_html === 'string' ? parsed.article_html : null,
      reviewDocument: typeof parsed.review_document_markdown === 'string' ? parsed.review_document_markdown : null,
    };
  } catch {
    return { articleHtml: null, reviewDocument: value };
  }
}

// Milestones that move an article forward. Used by the stage tracker and the "Push to the next step" panel.
function articleMilestones(detail: WorkItemDetail) {
  const item = detail.item;
  const articleStatus = String(item.article_status ?? '').toUpperCase();
  const interviewStatus = String(item.interview_status ?? '').toUpperCase();

  // Use the current article plus explicit milestone timestamps as the source of
  // truth. campaign_doctors can legitimately lag or retain a later historical
  // state in test data, so it must not mark downstream article stages complete.
  const invitationSent = Boolean(item.invited_at || detail.communications.some((entry) => entry.status === 'SENT' || entry.delivered_at));
  const interviewCompleted = Boolean(
    item.completed_at ||
    item.article_id ||
    /INTERVIEW_COMPLETED|ARTICLE_DRAFTED/.test(interviewStatus),
  );
  const articleDrafted = Boolean(item.article_id && item.current_version);
  const doctorApproved = Boolean(
    item.doctor_approved_at ||
    /^(DOCTOR_APPROVED|DOCTOR_AUTO_APPROVED|MARKETING_REVIEW|MARKETING_APPROVED|PUBLISHING|PUBLISHED)$/.test(articleStatus),
  );
  const marketingApproved = item.require_marketing_approval
    ? Boolean(
        item.marketing_approved_at ||
        /^(MARKETING_APPROVED|PUBLISHING|PUBLISHED)$/.test(articleStatus),
      )
    : doctorApproved;
  const onWordPress = Boolean(
    item.published_at ||
    item.published_url ||
    articleStatus === 'PUBLISHED',
  );
  // A re-send to WordPress updates the editing site, so the article must be pushed live again: only a
  // "marked live" record made after the latest re-send counts.
  const eventTime = (event: WorkflowEvent) => Date.parse(String(event.event_timestamp).replace(' UTC', 'Z').replace(' ', 'T')) || 0;
  const latestResend = Math.max(0, ...detail.events.filter((event) => event.event_type === 'article.resent_to_wordpress').map(eventTime));
  const liveEvent = detail.events
    .filter((event) => event.event_type === 'article.marked_live' && eventTime(event) > latestResend)
    .sort((a, b) => eventTime(b) - eventTime(a))[0];
  // Approved automatically because nobody responded in time; flagged for extra attention.
  const doctorAutoApproved = articleStatus === 'DOCTOR_AUTO_APPROVED'
    || detail.approvals.some((approval) => approval.approval_type === 'DOCTOR_REVIEW' && approval.status === 'AUTO_APPROVED')
    || detail.events.some((event) => event.event_type === 'doctor.auto_approved');
  const marketingAutoApproved = detail.approvals.some((approval) => approval.approval_type === 'MARKETING_REVIEW' && approval.status === 'AUTO_APPROVED')
    || detail.events.some((event) => event.event_type === 'marketing.auto_approved');
  return { articleStatus, invitationSent, interviewCompleted, articleDrafted, doctorApproved, marketingApproved, onWordPress, liveEvent, liveOnWebsite: Boolean(liveEvent), doctorAutoApproved, marketingAutoApproved };
}

function stageVisual(detail: WorkItemDetail): string {
  const m = articleMilestones(detail);
  // Apex process: campaign created → invitation emailed → interview completed → doctor review →
  // marketing review → on WordPress → ready to push → published by the team through Headless Hostman.
  const steps: Array<[string, boolean, string, string?]> = [
    ['Campaign created', true, ''],
    ['Invitation emailed', m.invitationSent, 'Waiting to send'],
    ['Interview completed', m.interviewCompleted, 'Waiting for the doctor'],
    ['Doctor review', m.doctorApproved, m.articleDrafted ? 'Waiting for the doctor' : 'Article being drafted', m.doctorAutoApproved ? 'Auto-approved' : ''],
    [detail.item.require_marketing_approval ? 'Marketing review' : 'Marketing review (not required)', m.marketingApproved,
      /CHANGES_REQUESTED/.test(m.articleStatus) ? 'Changes being written' : 'Waiting for marketing (auto-approves after 24 hours)', m.marketingAutoApproved ? 'Auto-approved' : ''],
    ['On WordPress', m.onWordPress, 'Sending to WordPress'],
    ['Ready to Push', m.liveOnWebsite, 'Push live in Headless Hostman'],
    ['Published', m.liveOnWebsite, ''],
  ];
  const activeIndex = steps.findIndex(([, complete]) => !complete);
  return `<ol class="admin-stage-track">${steps.map(([label, complete, waiting, flag], index) => `
    <li class="${complete ? 'is-complete' : index === activeIndex ? 'is-current' : ''}${complete && flag ? ' is-flagged' : ''}">
      <span>${complete ? '✓' : index + 1}</span><strong>${escapeHtml(label)}</strong>${!complete && index === activeIndex && waiting ? `<small>${escapeHtml(waiting)}</small>` : ''}${complete && flag ? `<small class="admin-stage-flag">${escapeHtml(flag)}</small>` : ''}
    </li>`).join('')}</ol>`;
}

type NextStepAction = {
  action: 'generate_article' | 'approve_for_doctor' | 'approve_for_marketing' | 'mark_live_on_website';
  // A saved interview on a topic the practice already has: it needs its own slug and hero image before drafting.
  needsOwnSlugAndImage?: boolean;
  // Another article for the same website is in the campaign: explained above the form, and sending needs an extra
  // confirmation that this one is not a duplicate.
  duplicateWarning?: string;
  reasonRequired?: boolean;
  title: string;
  description: string;
  reasonLabel: string;
  reasonPlaceholder: string;
  confirmation: string;
  button: string;
  pending: string;
  success: string;
};

// Picks the one manual step that applies to the article's current stage, if any.
function nextStepAction(detail: WorkItemDetail, enabledActions: string[]): { action: NextStepAction | null; message: string } {
  const item = detail.item;
  const m = articleMilestones(detail);
  const readOnly = !enabledActions.length;
  const offer = (action: NextStepAction) => readOnly || !enabledActions.includes(action.action)
    ? { action: null, message: 'Your account has read-only access. An assigned administrator can move this article to its next step.' }
    : { action, message: '' };
  if (m.liveOnWebsite) {
    const when = m.liveEvent?.event_timestamp ? formatDate(m.liveEvent.event_timestamp, true) : '';
    return { action: null, message: `This article is published on the website${when ? ` (marked ${when})` : ''}. There are no further steps.` };
  }
  if (m.onWordPress) {
    return offer({
      action: 'mark_live_on_website',
      title: 'Mark as published',
      description: 'The article is on WordPress and ready to push. After your team pushes it live through Headless Hostman, record it here so the tracker shows it as published. To mark several at once, use the “Ready to push” filter in the work queue.',
      reasonLabel: 'Note (optional)',
      reasonPlaceholder: 'Pushed live in Headless Hostman on…',
      confirmation: 'I confirm this article has been pushed live through Headless Hostman.',
      button: 'Mark as published',
      pending: 'Recording…',
      success: 'Marked as published.',
    });
  }
  const queued = (adminData?.overview.work_queue ?? []).find((entry) => entry.article_id && entry.article_id === item.article_id);
  const duplicateWarning = queued && isPossibleDuplicate(queued) ? duplicateNotice(queued) : '';
  // Approved, but it never reached WordPress: held back as a possible duplicate, or the send did not finish.
  const approvedAt = Date.parse(String(item.marketing_approved_at ?? '').replace(' UTC', 'Z').replace(' ', 'T')) || 0;
  if (item.article_id && item.require_marketing_approval && !m.onWordPress && m.articleStatus === 'MARKETING_APPROVED'
    && (duplicateWarning || (approvedAt && Date.now() - approvedAt > 30 * 60_000))) {
    return offer({
      action: 'approve_for_marketing',
      duplicateWarning,
      title: 'Send to WordPress',
      description: duplicateWarning
        ? 'Marketing approved this article, but it was held back from WordPress because another article for the same website is in this campaign.'
        : 'Marketing approved this article, but it has not reached WordPress. Send it again. Your name, reason, and the time are recorded.',
      reasonLabel: 'Why should this article go to WordPress now?',
      reasonPlaceholder: 'Chosen over the other article for this website because…',
      confirmation: 'I confirm this exact article version is approved to go to WordPress.',
      button: 'Send to WordPress',
      pending: 'Sending to WordPress…',
      success: 'Sent to WordPress.',
    });
  }
  if (item.article_id && m.doctorApproved && !m.marketingApproved && item.require_marketing_approval
    && /^(DOCTOR_APPROVED|DOCTOR_AUTO_APPROVED|MARKETING_REVIEW)$/.test(m.articleStatus)) {
    return offer({
      action: 'approve_for_marketing',
      duplicateWarning,
      title: 'Approve for marketing and send to WordPress',
      description: 'Sends this exact article version to WordPress now instead of waiting for the marketing review link. If nobody responds, it is approved automatically 24 hours after the review was requested. Your name, reason, and the time are recorded.',
      reasonLabel: 'Why is this article approved without the marketing review link?',
      reasonPlaceholder: 'Marketing reviewed this version in the dashboard and approved it to fast-track…',
      confirmation: 'I confirm this exact article version is approved to go to WordPress.',
      button: 'Approve and send to WordPress',
      pending: 'Approving and sending to WordPress…',
      success: 'Approved. The article was sent to WordPress.',
    });
  }
  if (item.article_id && m.articleStatus === 'DOCTOR_REVIEW_PENDING') {
    return offer({
      action: 'approve_for_doctor',
      title: 'Approve on the doctor’s behalf',
      description: 'Use this when the doctor approved outside the review portal, or when your team has decided this article can skip doctor review. Your name, reason, and the time are recorded, and the article moves to marketing review.',
      reasonLabel: 'How did the doctor approve, or why is doctor review being skipped?',
      reasonPlaceholder: 'Dr. Allen confirmed approval by email on… / Fast-tracking because…',
      confirmation: 'I confirm this exact article version can move forward without further doctor review.',
      button: 'Approve and continue to marketing review',
      pending: 'Recording approval…',
      success: 'Approval recorded. The article is moving to marketing review.',
    });
  }
  if (detailTooShort(detail)) {
    return { action: null, message: `This interview is only ${item.transcript_words ?? 0} words, which is too short to write an article (about ${MIN_INTERVIEW_WORDS} are needed). It may have been cut off. Use “Resend interview link” below to ask the doctor to try again; the message to the doctor is filled in for you.` };
  }
  if (item.interview_status === 'ON_HOLD_PRACTICE_COVERED' && !m.articleDrafted && item.interview_id) {
    return offer({
      action: 'generate_article',
      needsOwnSlugAndImage: true,
      title: 'Write the draft anyway',
      description: 'Another doctor at this practice already recorded this campaign\u2019s article, which uses the topic\u2019s slug and hero image. This interview was saved for an upcoming month and the doctor was thanked. To use it, give it its own WordPress slug and hero image (so it does not repeat the first article), then write the draft. It goes to the doctor for review as usual.',
      reasonLabel: 'Note (optional)',
      reasonPlaceholder: 'Using this one for the mid-month article…',
      confirmation: 'I confirm this held interview should be written up as an article.',
      button: 'Write the draft anyway',
      pending: 'Starting the draft…',
      success: 'Draft started. It usually takes a few minutes; refresh the dashboard to see it.',
    });
  }
  if (m.interviewCompleted && !m.articleDrafted && item.interview_id) {
    return offer({
      action: 'generate_article',
      title: 'Write the article draft now',
      description: 'The draft is normally written automatically within a few minutes of the interview. If that attempt failed, nothing retries it, so use this to start it again. It checks first that a draft can be written (transcript long enough, practice set up for WordPress, doctor profile complete with credentials and a short bio) and tells you if not. Writing the draft takes several minutes; refresh the dashboard afterward.',
      reasonLabel: 'Note (optional)',
      reasonPlaceholder: 'Retrying the draft for this interview…',
      confirmation: 'I confirm the article draft should be written for this interview.',
      button: 'Write the draft now',
      pending: 'Checking and starting the draft…',
      success: 'Draft started. It usually takes a few minutes; refresh the dashboard to see it.',
    });
  }
  if (!m.interviewCompleted) {
    return { action: null, message: 'Waiting for the doctor to complete the interview. There is nothing to approve yet.' };
  }
  if (/REVISION|CHANGES_REQUESTED/.test(m.articleStatus)) {
    return { action: null, message: 'A revision is being written. When the new version is ready, it will come back for review here.' };
  }
  return { action: null, message: 'There is no manual step for this article’s current stage.' };
}

function autoApprovalNotice(detail: WorkItemDetail): string {
  const m = articleMilestones(detail);
  if (m.liveOnWebsite || !(m.marketingAutoApproved || m.doctorAutoApproved)) return '';
  const who = [m.doctorAutoApproved ? 'the doctor' : '', m.marketingAutoApproved ? 'marketing' : ''].filter(Boolean).join(' and ');
  return `<div class="admin-auto-approval-notice" role="note"><strong>Auto-approved: check carefully</strong><p>Nobody from ${escapeHtml(who)} responded in time, so this article was approved automatically. Give it extra attention (wording, links, practice details) before it is pushed live.</p></div>`;
}

// While an article waits for marketing, a reviewer can describe small changes; the AI writes a new version,
// which comes back to marketing review (no doctor re-approval), like the marketing review page's "Request Changes".
function changeRequestForm(detail: WorkItemDetail, enabledActions: string[]): string {
  const item = detail.item;
  const m = articleMilestones(detail);
  if (!enabledActions.includes('request_marketing_changes') || !item.article_id || !item.require_marketing_approval
    || !/^(DOCTOR_APPROVED|DOCTOR_AUTO_APPROVED|MARKETING_REVIEW)$/.test(m.articleStatus)) return '';
  return `
    <form id="admin-change-form" class="admin-change-form">
      <strong>Or request changes</strong>
      <p>Describe what should change, for example “Reword the last paragraph to say…” or “Remove the link to…”. The AI writes a new version that keeps everything else, and it comes back here for marketing review. The doctor does not need to re-approve.</p>
      <label>What should change?<textarea name="reason" required minlength="12" maxlength="4000" rows="4" placeholder="In the last paragraph, change the wording to… / Remove the link to… because…"></textarea></label>
      <button class="admin-secondary-button" type="submit">Send change request</button>
      <p class="admin-form-message" id="change-form-message" role="status"></p>
    </form>`;
}

// For an article already on WordPress: send it again to update the same WordPress post in place (same web address,
// no duplicate), for example after a layout, color, or doctor profile change. The re-sent article returns to
// "Ready to Push" so the team pushes the updated page live again.
function resendPanel(detail: WorkItemDetail, enabledActions: string[]): string {
  const item = detail.item;
  const m = articleMilestones(detail);
  if (!enabledActions.includes('republish_to_wordpress') || !item.article_id || !m.onWordPress || m.articleStatus !== 'PUBLISHED') return '';
  return `
    <form id="admin-resend-form" class="admin-archive-panel">
      <strong>Re-send to WordPress</strong>
      <p>Updates the existing WordPress post for this article with the current page layout, site colors, and doctor profile (photo, bio, and links). It keeps the same post and web address, so no duplicate is created, and it sends the same approved article text. ${m.liveOnWebsite ? 'Because this article was already published, it moves back to “Ready to Push” so your team can push the updated page live again in Headless Hostman.' : 'It stays at “Ready to Push”.'}</p>
      <label>Note (optional)<textarea name="reason" rows="2" maxlength="2000" placeholder="Re-sending after the doctor photo was updated…"></textarea></label>
      <label class="admin-confirm-check"><input name="confirmation" type="checkbox" required /> I confirm the existing WordPress post for this article should be updated.</label>
      <button class="admin-secondary-button" type="submit">Re-send to WordPress</button>
      <p class="admin-form-message" id="resend-form-message" role="status"></p>
    </form>`;
}

async function submitResend(event: SubmitEvent, detail: WorkItemDetail): Promise<void> {
  event.preventDefault();
  const item = detail.item;
  const form = event.currentTarget as HTMLFormElement;
  const message = form.querySelector<HTMLElement>('#resend-form-message');
  const submit = form.querySelector<HTMLButtonElement>('button[type="submit"]');
  const reason = String(new FormData(form).get('reason') ?? '').trim();
  if (submit) submit.disabled = true;
  if (message) message.textContent = 'Starting the re-send…';
  try {
    await postAdminCommand({ action: 'republish_to_wordpress', article_id: item.article_id, campaign_id: item.campaign_id, doctor_id: item.doctor_id,
      expected_status: 'PUBLISHED', reason });
    if (message) message.textContent = 'Re-send started. The WordPress post is usually updated within a minute; refresh the page on WordPress to check it.';
    await initializeAdmin();
  } catch (error) {
    if (message) message.textContent = friendlyCommandError(error);
    if (submit) submit.disabled = false;
  }
}

const CUT_OFF_NOTE = 'It looks like your interview got cut off before we had enough to write your article. Could you give it another try? It only takes about 10 minutes.';

function detailTooShort(detail: WorkItemDetail): boolean {
  const item = detail.item;
  return isTooShort({ article_id: item.article_id, interview_id: item.interview_id, transcript_words: item.transcript_words, status: item.interview_status });
}

// Email the doctor interview links again (for example, they lost the invitation): every topic, or one topic. Earlier
// links keep working and nothing already written changes. If the doctor records a topic again, the new interview
// replaces that topic's earlier draft, unless the doctor already approved it (approved topics are not offered).
function resendLinksPanel(detail: WorkItemDetail, enabledActions: string[]): string {
  const item = detail.item;
  const topics = detail.topics ?? [];
  if (!enabledActions.includes('resend_interview_links') || workItemArchiveState(detail).archived || !topics.length) return '';
  const open = topics.filter((topic) => !topic.approved);
  if (!open.length) return '';
  const current = open.find((topic) => topic.topic_id === item.topic_id);
  const lastSent = detail.events
    .filter((event) => event.event_type === 'interview.links_resent')
    .sort((a, b) => String(b.event_timestamp).localeCompare(String(a.event_timestamp)))[0];
  const options = [
    `<option value="" ${current ? '' : 'selected'}>All ${open.length === topics.length ? `${topics.length} topics` : 'open topics'} (like the original invitation)</option>`,
    ...topics.map((topic) => `<option value="${escapeHtml(topic.topic_id)}" ${topic.approved ? 'disabled' : ''} ${current?.topic_id === topic.topic_id ? 'selected' : ''}>${escapeHtml(topic.topic_title)}${topic.approved ? ' (already approved)' : ''}</option>`),
  ].join('');
  return `
    <form id="admin-resend-links-form" class="admin-archive-panel">
      <strong>Resend interview link</strong>
      <p>${lastSent ? `Links were last resent on ${escapeHtml(formatDate(lastSent.event_timestamp, true))}. ` : ''}Emails the doctor a fresh interview link, for example if they lost the invitation or want to record the interview again. Earlier links keep working, and nothing already written changes. If the doctor records a topic again, the new interview replaces that topic's earlier draft, unless they already approved it. Links follow the campaign's interview deadline; for a campaign without a deadline, they do not expire.</p>
      <label>Topic<select name="topic_id">${options}</select></label>
      <label>Message to the doctor (optional, shown at the top of the email)<textarea name="doctor_note" rows="3" maxlength="800" placeholder="For example: It looks like your interview got cut off…">${detailTooShort(detail) ? escapeHtml(CUT_OFF_NOTE) : ''}</textarea></label>
      <label>Internal note (optional, not sent)<textarea name="reason" rows="2" maxlength="2000" placeholder="Dr. Carlile asked for the link again by email…"></textarea></label>
      <button class="admin-secondary-button" type="submit">Email the link</button>
      <p class="admin-form-message" id="resend-links-form-message" role="status"></p>
    </form>`;
}

const MIN_TRANSCRIPT_WORDS = 300;
const countWords = (text: string): number => (text.trim() ? text.trim().split(/\s+/).length : 0);

// An interview the doctor talked through (saved every 15 seconds) but never submitted with End Interview. With 300+
// words it can be added as the doctor's interview through "Add a transcript" (filled in with one click).
function savedProgressPanel(detail: WorkItemDetail): string {
  const saved = detail.saved_progress;
  if (!saved || detail.item.interview_id || !saved.transcript) return '';
  const words = Number(saved.words ?? countWords(saved.transcript));
  const topic = (detail.topics ?? []).find((entry) => entry.topic_id === saved.topic_id)?.topic_title;
  const longEnough = words >= MIN_TRANSCRIPT_WORDS;
  return `
    <section class="admin-archive-panel admin-saved-progress">
      <strong>Interview saved but not submitted</strong>
      <p>The doctor talked with the interviewer${topic ? ` about “${escapeHtml(topic)}”` : ''} and it was saved as they went (${escapeHtml(words.toLocaleString())} words, last saved ${escapeHtml(formatDate(saved.saved_at, true))}), but they never clicked End Interview, so no article was written.
      ${longEnough ? 'Read it below. If it looks complete, add it as their interview: the draft is written and sent to the doctor for review as usual.' : `It is under ${MIN_TRANSCRIPT_WORDS} words, which is too short for an article; resend the interview link instead.`}</p>
      <details><summary>Read the saved interview</summary><pre class="admin-saved-transcript">${escapeHtml(saved.transcript)}</pre></details>
      ${longEnough ? '<button class="admin-secondary-button" type="button" id="admin-use-saved-interview">Use this saved interview</button><p class="admin-form-message" id="admin-use-saved-message" role="status"></p>' : ''}
    </section>`;
}

// Fills "Add a transcript" with the saved interview and its topic, for the team to check and submit.
function useSavedInterview(detail: WorkItemDetail, content: HTMLElement): void {
  const saved = detail.saved_progress;
  const form = content.querySelector<HTMLFormElement>('#admin-add-transcript-form');
  const message = content.querySelector<HTMLElement>('#admin-use-saved-message');
  if (!saved?.transcript || !form) {
    if (message) message.textContent = 'This interview can’t be added from here: the topic may already have an approved article, or your account can’t add transcripts.';
    return;
  }
  const select = form.elements.namedItem('topic_id') as HTMLSelectElement | null;
  if (select && saved.topic_id && Array.from(select.options).some((option) => option.value === saved.topic_id)) select.value = saved.topic_id;
  const textarea = form.querySelector<HTMLTextAreaElement>('textarea[name="transcript"]');
  if (textarea) {
    textarea.value = saved.transcript;
    textarea.dispatchEvent(new Event('input'));
  }
  const note = form.querySelector<HTMLTextAreaElement>('textarea[name="reason"]');
  if (note && !note.value) note.value = 'Interview saved as the doctor went; they closed the page before clicking End Interview.';
  form.scrollIntoView({ behavior: 'smooth', block: 'start' });
  if (message) message.textContent = 'Filled in below. Check the topic, then click “Add transcript and write the draft”.';
}

// Add a conversation recorded outside the voice interview (for example, a call with the doctor). It is saved as a
// completed interview for one campaign topic and then drafted, sent to the doctor for review, and published like any
// other interview. Offered on a doctor's row that has no interview yet.
function addTranscriptPanel(detail: WorkItemDetail, enabledActions: string[]): string {
  const item = detail.item;
  const topics = (detail.topics ?? []).filter((topic) => !topic.approved);
  if (!enabledActions.includes('import_transcript') || workItemArchiveState(detail).archived || item.interview_id || !topics.length) return '';
  const options = topics.map((topic) => `<option value="${escapeHtml(topic.topic_id)}">${escapeHtml(topic.topic_title)}</option>`).join('');
  return `
    <form id="admin-add-transcript-form" class="admin-archive-panel">
      <strong>Add a transcript</strong>
      <p>Paste a conversation with this doctor that was recorded outside the voice interview, for example a phone or video call. It is saved as this doctor's interview for the topic you choose, then the article is drafted and sent to the doctor for review, and continues to marketing review and WordPress as usual. About ${MIN_TRANSCRIPT_WORDS} words or more are needed. Remove any patient-identifying information first.</p>
      <label>Topic<select name="topic_id" required>${options}</select></label>
      <label>Transcript<textarea name="transcript" rows="12" required placeholder="Interviewer: …&#10;Doctor: …"></textarea></label>
      <p class="admin-muted" id="add-transcript-word-count">0 words</p>
      <label>Internal note (optional, not sent)<textarea name="reason" rows="2" maxlength="2000" placeholder="Phone conversation with the doctor on…"></textarea></label>
      <button class="admin-secondary-button" type="submit">Add transcript and write the draft</button>
      <p class="admin-form-message" id="add-transcript-form-message" role="status"></p>
    </form>`;
}

async function submitAddTranscript(event: SubmitEvent, detail: WorkItemDetail): Promise<void> {
  event.preventDefault();
  const item = detail.item;
  const form = event.currentTarget as HTMLFormElement;
  const message = form.querySelector<HTMLElement>('#add-transcript-form-message');
  const submit = form.querySelector<HTMLButtonElement>('button[type="submit"]');
  const data = new FormData(form);
  const transcript = String(data.get('transcript') ?? '').trim();
  const words = countWords(transcript);
  if (words < MIN_TRANSCRIPT_WORDS) {
    if (message) message.textContent = `The transcript is ${words} words. About ${MIN_TRANSCRIPT_WORDS} or more are needed to write an article.`;
    return;
  }
  if (submit) submit.disabled = true;
  if (message) message.textContent = 'Saving…';
  try {
    await postAdminCommand({ action: 'import_transcript', campaign_id: item.campaign_id, doctor_id: item.doctor_id,
      topic_id: String(data.get('topic_id') ?? ''), transcript, reason: String(data.get('reason') ?? '').trim() });
    if (message) message.textContent = 'Saved. The draft is being written (a few minutes), then it goes to the doctor for review.';
    await initializeAdmin();
  } catch (error) {
    if (message) message.textContent = friendlyCommandError(error);
    if (submit) submit.disabled = false;
  }
}

async function submitResendLinks(event: SubmitEvent, detail: WorkItemDetail): Promise<void> {
  event.preventDefault();
  const item = detail.item;
  const form = event.currentTarget as HTMLFormElement;
  const message = form.querySelector<HTMLElement>('#resend-links-form-message');
  const submit = form.querySelector<HTMLButtonElement>('button[type="submit"]');
  const data = new FormData(form);
  if (submit) submit.disabled = true;
  if (message) message.textContent = 'Sending…';
  try {
    await postAdminCommand({ action: 'resend_interview_links', campaign_id: item.campaign_id, doctor_id: item.doctor_id,
      topic_id: String(data.get('topic_id') ?? ''), reason: String(data.get('reason') ?? '').trim(),
      doctor_note: String(data.get('doctor_note') ?? '').trim() });
    if (message) message.textContent = 'Sent. The doctor will get an email with the link.';
    await initializeAdmin();
  } catch (error) {
    if (message) message.textContent = friendlyCommandError(error);
    if (submit) submit.disabled = false;
  }
}

// Latest archive/restore decision for this work item: this interview's own decision, or one made for the whole
// doctor row in this campaign (before work items were split per interview), whichever is newer.
function workItemArchiveState(detail: WorkItemDetail): { archived: boolean; doNotUse: boolean; reason: string } {
  const doctorRow = `${detail.item.campaign_id}:${detail.item.doctor_id}`;
  const entities = new Set([doctorRow, detail.item.interview_id ? `${doctorRow}:${detail.item.interview_id}` : doctorRow]);
  const latest = detail.events
    .filter((event) => event.entity_type === 'work_item' && entities.has(String(event.entity_id))
      && (event.event_type === 'work_item.archived' || event.event_type === 'work_item.restored'))
    .sort((a, b) => String(b.event_timestamp).localeCompare(String(a.event_timestamp)))[0];
  if (!latest || latest.event_type !== 'work_item.archived') return { archived: false, doNotUse: false, reason: '' };
  let payload: { do_not_use?: string; reason?: string } = {};
  try { payload = JSON.parse(String((latest as WorkflowEvent & { payload?: string }).payload ?? '{}')); } catch { payload = {}; }
  return { archived: true, doNotUse: payload.do_not_use === 'true', reason: String(payload.reason ?? '') };
}

function archivePanel(detail: WorkItemDetail, enabledActions: string[]): string {
  const state = workItemArchiveState(detail);
  const canArchive = enabledActions.includes('archive_work_item');
  const canRestore = enabledActions.includes('restore_work_item');
  if (state.archived) {
    return `
      <form id="admin-archive-form" class="admin-archive-panel">
        <strong>${state.doNotUse ? 'Marked “Do not use”' : 'Archived'}</strong>
        <p>${state.reason ? `Reason: ${escapeHtml(state.reason)}. ` : ''}${state.doNotUse ? 'All automatic steps are stopped for this article.' : 'Hidden from active views; automation continues.'}</p>
        ${canRestore ? `<button class="admin-secondary-button" type="submit" data-archive-action="restore">Restore${state.doNotUse ? ' and return the article to its previous status' : ''}</button>` : ''}
        <p class="admin-form-message" id="archive-form-message" role="status"></p>
      </form>`;
  }
  if (!canArchive) return '';
  return `
    <form id="admin-archive-form" class="admin-archive-panel">
      <strong>Archive or stop this article</strong>
      <p><b>Archive</b> only hides it from active views (for example, a test). <b>Do not use</b> also stops every automatic step, so it is never auto-approved or sent to WordPress. Both can be undone with Restore.</p>
      <label>Reason (required for “Do not use”)<textarea name="reason" rows="2" maxlength="2000" placeholder="Test article / Doctor asked not to publish / Doctor wants to redo the interview…"></textarea></label>
      <div class="admin-bulk-actions">
        <button class="admin-secondary-button" type="submit" data-archive-action="archive">Archive</button>
        <button class="admin-secondary-button" type="submit" data-archive-action="do_not_use">Do not use</button>
      </div>
      <p class="admin-form-message" id="archive-form-message" role="status"></p>
    </form>`;
}

// Latest "hold for a future month" decision for this interview's work item.
function workItemHoldState(detail: WorkItemDetail): { held: boolean; note: string; since: string } {
  if (!detail.item.interview_id) return { held: false, note: '', since: '' };
  const entity = `${detail.item.campaign_id}:${detail.item.doctor_id}:${detail.item.interview_id}`;
  const latest = detail.events
    .filter((event) => event.entity_type === 'work_item' && String(event.entity_id) === entity
      && (event.event_type === 'work_item.held' || event.event_type === 'work_item.released'))
    .sort((a, b) => String(b.event_timestamp).localeCompare(String(a.event_timestamp)))[0];
  if (!latest || latest.event_type !== 'work_item.held') return { held: false, note: '', since: '' };
  let payload: { reason?: string } = {};
  try { payload = JSON.parse(String((latest as WorkflowEvent & { payload?: string }).payload ?? '{}')); } catch { payload = {}; }
  return { held: true, note: String(payload.reason ?? ''), since: latest.event_timestamp };
}

function holdPanel(detail: WorkItemDetail, enabledActions: string[]): string {
  if (!detail.item.interview_id || workItemArchiveState(detail).archived) return '';
  const state = workItemHoldState(detail);
  if (state.held) {
    return `
      <form id="admin-hold-form" class="admin-archive-panel" data-hold-action="release">
        <strong>On hold for a future month</strong>
        <p>Held since ${escapeHtml(formatDate(state.since))}${state.note ? `. Note: ${escapeHtml(state.note)}` : ''}. Reviews can still be finished; don’t push it live until the hold is released.</p>
        ${enabledActions.includes('release_work_item') ? '<button class="admin-secondary-button" type="submit">Release hold</button>' : ''}
        <p class="admin-form-message" id="hold-form-message" role="status"></p>
      </form>`;
  }
  if (!enabledActions.includes('hold_work_item')) return '';
  return `
    <form id="admin-hold-form" class="admin-archive-panel" data-hold-action="hold">
      <strong>Hold for a future month</strong>
      <p>For example, when another doctor at this practice already has this month’s article. It moves to <b>On hold</b>, where held articles are listed by practice. Reviews continue; nothing is published or emailed.</p>
      <label>Note (optional)<textarea name="reason" rows="2" maxlength="2000" placeholder="Publish in February / Second article at this practice…"></textarea></label>
      <button class="admin-secondary-button" type="submit">Hold for a future month</button>
      <p class="admin-form-message" id="hold-form-message" role="status"></p>
    </form>`;
}

async function submitHold(event: SubmitEvent, detail: WorkItemDetail): Promise<void> {
  event.preventDefault();
  const form = event.currentTarget as HTMLFormElement;
  const hold = form.dataset.holdAction === 'hold';
  const message = form.querySelector<HTMLElement>('#hold-form-message');
  const button = form.querySelector<HTMLButtonElement>('button[type="submit"]');
  if (button) button.disabled = true;
  if (message) message.textContent = 'Saving…';
  try {
    await postAdminCommand({ action: hold ? 'hold_work_item' : 'release_work_item', interview_id: detail.item.interview_id || '',
      campaign_id: detail.item.campaign_id, doctor_id: detail.item.doctor_id,
      reason: String(new FormData(form).get('reason') ?? '').trim() });
    if (message) message.textContent = hold ? 'On hold.' : 'Hold released.';
    await initializeAdmin();
  } catch (error) {
    if (message) message.textContent = friendlyCommandError(error);
    if (button) button.disabled = false;
  }
}

async function submitArchive(event: SubmitEvent, detail: WorkItemDetail): Promise<void> {
  event.preventDefault();
  const form = event.currentTarget as HTMLFormElement;
  const choice = (event.submitter as HTMLButtonElement | null)?.dataset.archiveAction ?? 'archive';
  const message = form.querySelector<HTMLElement>('#archive-form-message');
  const reason = String(new FormData(form).get('reason') ?? '').trim();
  if (choice === 'do_not_use' && reason.length < 4) { if (message) message.textContent = 'Add a short reason for “Do not use”.'; return; }
  const buttons = [...form.querySelectorAll<HTMLButtonElement>('button')];
  buttons.forEach((button) => { button.disabled = true; });
  if (message) message.textContent = 'Saving…';
  try {
    await postAdminCommand({ action: choice === 'restore' ? 'restore_work_item' : 'archive_work_item', do_not_use: choice === 'do_not_use',
      interview_id: detail.item.interview_id || '',
      campaign_id: detail.item.campaign_id, doctor_id: detail.item.doctor_id, reason });
    if (message) message.textContent = choice === 'restore' ? 'Restored.' : 'Saved.';
    await initializeAdmin();
  } catch (error) {
    if (message) message.textContent = friendlyCommandError(error);
    buttons.forEach((button) => { button.disabled = false; });
  }
}

function nextStepPanel(detail: WorkItemDetail, enabledActions: string[]): string {
  const { action, message } = nextStepAction(detail, enabledActions);
  if (!action) {
    return `${autoApprovalNotice(detail)}<section class="admin-action-hook"><strong>Push to the next step</strong><p>${escapeHtml(message)}</p></section>`;
  }
  return `${autoApprovalNotice(detail)}
    <section class="admin-action-hook is-enabled">
      <strong>Push to the next step: ${escapeHtml(action.title)}</strong>
      <p>${escapeHtml(action.description)}</p>
      ${action.duplicateWarning ? `<div class="admin-duplicate-notice" role="note">${action.duplicateWarning}</div>` : ''}
      <form id="admin-next-step-form" data-action="${escapeHtml(action.action)}">
        ${action.needsOwnSlugAndImage ? `
        <label>New WordPress URL slug<input name="wordpress_slug" required maxlength="${WORDPRESS_SLUG_MAX_LENGTH}" pattern="[a-z0-9]+(-[a-z0-9]+)*" autocomplete="off" spellcheck="false" placeholder="Example: oral-health-routine-habits" /><small>Lowercase letters, numbers, and hyphens. Must differ from the topic\u2019s slug.</small></label>
        <label>New hero image (Apex Parent Media Library file URL)<input name="featured_image_source_url" type="url" required placeholder="https://apexparent.hostmanpowered.com/wp-content/uploads/..." /></label>
        <label>Hero image alt text<input name="featured_image_alt_text" required minlength="8" /></label>` : ''}
        <label>${escapeHtml(action.reasonLabel)}<textarea name="reason" ${/^approve_for_/.test(action.action) ? 'required minlength="12"' : ''} rows="3" placeholder="${escapeHtml(action.reasonPlaceholder)}"></textarea></label>
        <label class="admin-confirm-check"><input name="confirmation" type="checkbox" required /> ${escapeHtml(action.confirmation)}</label>
        ${action.duplicateWarning ? '<label class="admin-confirm-check"><input name="allow_duplicate" type="checkbox" required /> This is not a duplicate: send it to WordPress even though another article for this website is in the campaign.</label>' : ''}
        <button class="admin-primary-button" type="submit">${escapeHtml(action.button)}</button>
        <p class="admin-form-message" id="next-step-form-message" role="status"></p>
      </form>
      ${changeRequestForm(detail, enabledActions)}
    </section>`;
}

// Interview link opened and interview started: named in plain words, with the topic, instead of the raw record.
function detailEventRow(event: WorkflowEvent, topics: WorkItemDetail['topics'] = []): string {
  const severity = event.severity || (/(failed|error)/i.test(event.event_type) ? 'error' : /(approved|published|completed)/i.test(event.event_type) ? 'success' : 'info');
  const label = ({ 'interview.link_validated': 'Interview link opened', 'interview.started': 'Interview started' } as Record<string, string>)[event.event_type];
  if (!label) return eventRow({ ...event, severity });
  let topicId = '';
  try { topicId = String(JSON.parse(event.payload || '{}')?.topic_id ?? ''); } catch { topicId = ''; }
  const topic = (topics ?? []).find((entry) => entry.topic_id === topicId)?.topic_title;
  return `
    <li class="admin-event admin-event-info">
      <span class="admin-event-dot" aria-hidden="true"></span>
      <div>
        <strong>${escapeHtml(label)}</strong>
        <p>${escapeHtml(topic ? `Topic: ${topic}` : 'Interview link')}</p>
        <small>${escapeHtml(event.source_system || 'Unknown source')} · ${escapeHtml(formatDate(event.event_timestamp, true))}</small>
      </div>
    </li>`;
}

function detailCommunicationRow(communication: WorkItemDetail['communications'][number]): string {
  const tone = statusTone(communication.status);
  const severity = tone === 'danger' ? 'error' : tone === 'success' ? 'success' : 'info';
  const sentAt = communication.sent_at ? formatDate(communication.sent_at, true) : 'No send time recorded';
  const deliveredAt = communication.delivered_at ? ` · delivered ${formatDate(communication.delivered_at, true)}` : '';
  return `
    <li class="admin-event admin-event-${severity}">
      <span class="admin-event-dot" aria-hidden="true"></span>
      <div>
        <strong>${escapeHtml(titleCase(communication.communication_type))}</strong>
        <p>${escapeHtml(communication.recipient || 'Recipient not recorded')} · ${escapeHtml(titleCase(communication.channel))} · ${statusPill(communication.status)}</p>
        <small>Sent ${escapeHtml(sentAt)}${escapeHtml(deliveredAt)}</small>
      </div>
    </li>`;
}

async function fetchWorkItemDetail(item: WorkItem): Promise<WorkItemDetailResponse> {
  // A doctor can have several interviews in one campaign; each is its own work item.
  const interview = item.interview_id ? `?interview_id=${encodeURIComponent(item.interview_id)}` : '';
  const response = await fetch(`/api/admin/work-items/${encodeURIComponent(item.campaign_id)}/${encodeURIComponent(item.doctor_id)}${interview}`, { headers: { Accept: 'application/json' } });
  const body: unknown = await response.json();
  if (!response.ok) throw new Error(body && typeof body === 'object' && 'message' in body ? String(body.message) : 'The work item could not be loaded.');
  return body as WorkItemDetailResponse;
}

function renderWorkItemDetail(response: WorkItemDetailResponse): void {
  const detail = response.detail;
  const item = detail.item;
  const content = document.querySelector<HTMLDivElement>('#admin-detail-content');
  if (!content || !item) return;
  const article = parseArticlePackage(detail.article_content);
  const milestones = articleMilestones(detail);
  const marketingApproval = detail.approvals.find((approval) => approval.approval_type === 'MARKETING_REVIEW');
  const marketingApprovalSummary = !item.require_marketing_approval
    ? 'Not required for this campaign'
    : milestones.marketingAutoApproved
      ? 'Automatically approved after 24 hours without a response. Check carefully before pushing live.'
      : marketingApproval?.status === 'APPROVED' || milestones.marketingApproved
          ? 'Approved'
          : marketingApproval?.status === 'CHANGES_REQUESTED'
            ? 'Changes requested; a new version is being written'
            : marketingApproval?.status === 'PENDING'
              ? 'Waiting for marketing (auto-approves after 24 hours)'
              : 'Not recorded';
  const doctorApproval = detail.approvals.find((approval) => approval.approval_type === 'DOCTOR_REVIEW');
  const doctorApprovalEvent = detail.events.find((event) => ['doctor.approved', 'doctor.auto_approved', 'doctor.approved_by_admin'].includes(event.event_type));
  const doctorApprovalSummary = doctorApproval?.status === 'AUTO_APPROVED' || item.article_status === 'DOCTOR_AUTO_APPROVED'
    ? 'Automatically approved after the doctor review deadline expired'
    : doctorApprovalEvent?.event_type === 'doctor.approved'
      ? 'Doctor approved through the review portal'
      : doctorApprovalEvent?.event_type === 'doctor.approved_by_admin'
        ? 'Approved by an administrator in the dashboard'
        : doctorApproval?.status === 'APPROVED'
          ? 'Approval recorded; source not available'
          : doctorApproval?.status === 'PENDING'
            ? 'Waiting for the doctor'
            : 'Not recorded';
  content.innerHTML = `
    <span class="admin-kicker">${escapeHtml(item.campaign_name)}</span>
    <h2>${escapeHtml([item.doctor_name, item.credentials].filter(Boolean).join(', '))}</h2>
    <p class="admin-detail-topic">${escapeHtml(item.topic_title || 'Topic not selected')}</p>
    ${stageVisual(detail)}
    <dl class="admin-detail-list">
      <div><dt>Current status</dt><dd>${milestones.liveOnWebsite ? statusPill('PUBLISHED') : milestones.onWordPress ? statusPill('READY_TO_PUSH') : statusPill(item.article_status || item.interview_status || item.campaign_doctor_status)}</dd></div>
      ${milestones.liveOnWebsite && item.live_url ? `<div><dt>Live article</dt><dd><a href="${escapeHtml(item.live_url)}" target="_blank" rel="noreferrer">${escapeHtml(item.live_url)}</a></dd></div>` : ''}
      <div><dt>Intended website</dt><dd>${item.website_domain ? `<a href="${escapeHtml(item.website_domain)}" target="_blank" rel="noreferrer">${escapeHtml(item.website_domain)}</a>` : 'Not configured'}</dd></div>
      <div><dt>Practice</dt><dd>${escapeHtml(item.practice_name || 'Not assigned')}</dd></div>
      <div><dt>Publishing route</dt><dd>${escapeHtml(item.publisher_type || 'Not configured')}</dd></div>
      <div><dt>Doctor review deadline</dt><dd>${escapeHtml(formatDate(item.doctor_review_deadline, true))}</dd></div>
      <div><dt>Doctor approval</dt><dd>${escapeHtml(doctorApprovalSummary)}</dd></div>
      <div><dt>Marketing approval</dt><dd>${escapeHtml(marketingApprovalSummary)}</dd></div>
      <div><dt>Article version</dt><dd>${item.current_version ? `Version ${item.current_version} · ${escapeHtml(titleCase(item.version_type || ''))}` : 'No draft yet'}</dd></div>
    </dl>
    <div class="admin-content-tabs" role="tablist">
      <button class="is-active" type="button" data-detail-tab="transcript">Transcript</button>
      <button type="button" data-detail-tab="article">Article</button>
      <button type="button" data-detail-tab="history">History</button>
    </div>
    <section class="admin-content-panel is-active" data-detail-panel="transcript">
      <h3>Interview transcript</h3>
      ${detail.transcript ? `<pre class="admin-transcript">${escapeHtml(detail.transcript)}</pre>` : '<div class="admin-empty">No transcript has been recorded yet.</div>'}
    </section>
    <section class="admin-content-panel" data-detail-panel="article">
      <h3>Current article</h3>
      ${article.articleHtml ? '<iframe class="admin-article-preview" title="Article preview" sandbox=""></iframe>' : article.reviewDocument ? `<pre class="admin-transcript">${escapeHtml(article.reviewDocument)}</pre>` : '<div class="admin-empty">No article draft has been recorded yet.</div>'}
      ${detail.versions.length ? `<p class="admin-version-note">${detail.versions.length} saved version${detail.versions.length === 1 ? '' : 's'} · no prior version is overwritten</p>` : ''}
    </section>
    <section class="admin-content-panel" data-detail-panel="history">
      <h3>Workflow history</h3>
      <ol class="admin-event-list admin-event-list-compact">${detail.events.length ? detail.events.map((event) => detailEventRow(event, detail.topics)).join('') : '<li class="admin-empty">No linked workflow events are recorded.</li>'}</ol>
      <h3>Message activity</h3>
      <p class="admin-version-note">A sent status records the workflow’s send step; it does not confirm inbox placement.</p>
      <ol class="admin-event-list admin-event-list-compact">${detail.communications.length ? detail.communications.map(detailCommunicationRow).join('') : '<li class="admin-empty">No communication records are available for this work item.</li>'}</ol>
    </section>
    ${nextStepPanel(detail, response.capabilities.enabledActions)}
    ${resendPanel(detail, response.capabilities.enabledActions)}
    ${savedProgressPanel(detail)}
    ${addTranscriptPanel(detail, response.capabilities.enabledActions)}
    ${resendLinksPanel(detail, response.capabilities.enabledActions)}
    ${holdPanel(detail, response.capabilities.enabledActions)}
    ${archivePanel(detail, response.capabilities.enabledActions)}`;

  const iframe = content.querySelector<HTMLIFrameElement>('.admin-article-preview');
  // Website fields show as readable labels in the preview, as on the review pages.
  if (iframe && article.articleHtml) iframe.srcdoc = labelShortcodesInHtml(article.articleHtml);
  for (const tab of content.querySelectorAll<HTMLButtonElement>('[data-detail-tab]')) {
    tab.addEventListener('click', () => {
      content.querySelectorAll('[data-detail-tab]').forEach((candidate) => candidate.classList.toggle('is-active', candidate === tab));
      content.querySelectorAll('[data-detail-panel]').forEach((panel) => panel.classList.toggle('is-active', panel.getAttribute('data-detail-panel') === tab.dataset.detailTab));
    });
  }
  content.querySelector<HTMLFormElement>('#admin-next-step-form')?.addEventListener('submit', (event) => void submitNextStep(event, detail, response.capabilities.enabledActions));
  content.querySelector<HTMLFormElement>('#admin-change-form')?.addEventListener('submit', (event) => void submitChangeRequest(event, detail));
  content.querySelector<HTMLFormElement>('#admin-resend-form')?.addEventListener('submit', (event) => void submitResend(event, detail));
  content.querySelector<HTMLFormElement>('#admin-resend-links-form')?.addEventListener('submit', (event) => void submitResendLinks(event, detail));
  content.querySelector<HTMLButtonElement>('#admin-use-saved-interview')?.addEventListener('click', () => useSavedInterview(detail, content));
  const addTranscriptForm = content.querySelector<HTMLFormElement>('#admin-add-transcript-form');
  addTranscriptForm?.addEventListener('submit', (event) => void submitAddTranscript(event, detail));
  addTranscriptForm?.querySelector<HTMLTextAreaElement>('textarea[name="transcript"]')?.addEventListener('input', (event) => {
    const words = countWords((event.currentTarget as HTMLTextAreaElement).value);
    const counter = addTranscriptForm.querySelector<HTMLElement>('#add-transcript-word-count');
    if (counter) counter.textContent = `${words} word${words === 1 ? '' : 's'}${words < MIN_TRANSCRIPT_WORDS ? ` (about ${MIN_TRANSCRIPT_WORDS} needed)` : ''}`;
  });
  content.querySelector<HTMLFormElement>('#admin-hold-form')?.addEventListener('submit', (event) => void submitHold(event, detail));
  content.querySelector<HTMLFormElement>('#admin-archive-form')?.addEventListener('submit', (event) => void submitArchive(event, detail));
}

async function openWorkItem(id: string): Promise<void> {
  const item = adminData?.overview.work_queue.find((candidate) => candidate.work_item_id === id);
  const dialog = document.querySelector<HTMLDialogElement>('#admin-detail-dialog');
  const content = document.querySelector<HTMLDivElement>('#admin-detail-content');
  if (!item || !dialog || !content) return;
  content.innerHTML = `
    <span class="admin-kicker">Work item</span>
    <h2>${escapeHtml([item.doctor_name, item.credentials].filter(Boolean).join(', '))}</h2>
    <p class="admin-detail-topic">${escapeHtml(item.topic_title)}</p>
    <div class="admin-detail-loading"><span class="admin-spinner"></span><p>Loading transcript, article, and workflow history…</p></div>`;
  dialog.showModal();
  try {
    renderWorkItemDetail(await fetchWorkItemDetail(item));
  } catch (error) {
    content.innerHTML = `<span class="admin-kicker">Work item</span><h2>Details unavailable</h2><p>${escapeHtml(error instanceof Error ? error.message : 'Please try again.')}</p>`;
  }
}

async function postAdminCommand(body: Record<string, unknown>): Promise<Record<string, unknown>> {
  const response = await fetch('/api/admin/commands', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json', 'Idempotency-Key': crypto.randomUUID() },
    body: JSON.stringify(body),
  });
  const raw = await response.text();
  let result: unknown = {};
  if (raw.trim()) {
    try {
      result = JSON.parse(raw);
    } catch {
      result = { message: raw.slice(0, 500) };
    }
  }
  if (!response.ok) {
    throw new Error(result && typeof result === 'object' && 'message' in result
      ? String(result.message)
      : `The action could not be completed (HTTP ${response.status}).`);
  }
  return result && typeof result === 'object' ? result as Record<string, unknown> : {};
}

function friendlyCommandError(error: unknown): string {
  const text = error instanceof Error ? error.message : 'The step could not be recorded.';
  return /unsupported administrative action/i.test(text)
    ? 'This step is not switched on in n8n yet. Jake needs to load the updated admin command workflow (24).'
    : text;
}

async function submitChangeRequest(event: SubmitEvent, detail: WorkItemDetail): Promise<void> {
  event.preventDefault();
  const item = detail.item;
  const form = event.currentTarget as HTMLFormElement;
  const message = form.querySelector<HTMLElement>('#change-form-message');
  const submit = form.querySelector<HTMLButtonElement>('button[type="submit"]');
  const reason = String(new FormData(form).get('reason') ?? '').trim();
  if (submit) submit.disabled = true;
  if (message) message.textContent = 'Sending change request…';
  try {
    await postAdminCommand({ action: 'request_marketing_changes', article_id: item.article_id, campaign_id: item.campaign_id, doctor_id: item.doctor_id,
      expected_status: item.article_status, expected_version: item.current_version, reason });
    if (message) message.textContent = 'Change request sent. The new version usually takes a few minutes, then it comes back for marketing review.';
    await initializeAdmin();
  } catch (error) {
    if (message) message.textContent = friendlyCommandError(error);
    if (submit) submit.disabled = false;
  }
}

async function submitNextStep(event: SubmitEvent, detail: WorkItemDetail, enabledActions: string[]): Promise<void> {
  event.preventDefault();
  const item = detail.item;
  const { action } = nextStepAction(detail, enabledActions);
  const form = event.currentTarget as HTMLFormElement;
  const message = form.querySelector<HTMLElement>('#next-step-form-message');
  const submit = form.querySelector<HTMLButtonElement>('button[type="submit"]');
  if (!action) return;
  const data = new FormData(form);
  if (submit) submit.disabled = true;
  if (message) message.textContent = action.pending;
  try {
    const ownSlugAndImage = action.needsOwnSlugAndImage
      ? { wordpress_slug: String(data.get('wordpress_slug') ?? '').trim().toLowerCase(),
        featured_image_source_url: String(data.get('featured_image_source_url') ?? '').trim(),
        featured_image_alt_text: String(data.get('featured_image_alt_text') ?? '').trim() }
      : {};
    await postAdminCommand(action.action === 'generate_article'
      ? { action: action.action, interview_id: item.interview_id, campaign_id: item.campaign_id, doctor_id: item.doctor_id, reason: String(data.get('reason') ?? '').trim(), ...ownSlugAndImage }
      : { action: action.action, article_id: item.article_id, campaign_id: item.campaign_id, doctor_id: item.doctor_id,
        expected_status: item.article_status, expected_version: item.current_version, reason: String(data.get('reason') ?? '').trim(),
        ...(action.duplicateWarning && data.get('allow_duplicate') ? { allow_duplicate: true } : {}) });
    if (message) message.textContent = action.success;
    await initializeAdmin();
  } catch (error) {
    if (message) message.textContent = friendlyCommandError(error);
    if (submit) submit.disabled = false;
  }
}

async function submitCampaign(event: SubmitEvent): Promise<void> {
  event.preventDefault();
  const form = event.currentTarget as HTMLFormElement;
  const data = new FormData(form);
  const message = form.querySelector<HTMLElement>('#campaign-form-message');
  const submit = form.querySelector<HTMLButtonElement>('button[type="submit"]');
  if (submit) submit.disabled = true;
  if (message) message.textContent = 'Validating campaign…';

  try {
    const audience = String(data.get('audience') ?? '').trim();
    if (!['Linked doctors', 'Presentation preview'].includes(audience)) {
      throw new Error('Choose a supported campaign audience.');
    }

    const sendMode = String(data.get('send_mode') ?? '').trim();
    if (!['now', 'in_10', 'scheduled', 'none'].includes(sendMode)) throw new Error('Choose when the invitations should send.');
    const noInvitations = sendMode === 'none';
    const confirmPhrase = noInvitations ? 'CREATE CAMPAIGN' : 'SEND INVITATIONS';
    const confirmation = String(data.get('launch_confirmation') ?? '').trim();
    if (confirmation !== confirmPhrase) throw new Error(`Type ${confirmPhrase} exactly to ${noInvitations ? 'create the campaign' : 'launch'}.`);
    const scheduledSendLocal = String(data.get('scheduled_send_local') ?? '').trim();
    const scheduledSendTimezone = String(data.get('scheduled_send_timezone') ?? '').trim();
    const interviewDeadline = String(data.get('interview_deadline') ?? '').trim();
    const trainingResourceUrl = String(data.get('training_resource_url') ?? '').trim();
    if (sendMode === 'scheduled' && (!scheduledSendLocal || !scheduledSendTimezone)) {
      throw new Error('Choose the scheduled date, time, and timezone.');
    }
    if (interviewDeadline) {
      const deadlineDate = new Date(`${interviewDeadline}T00:00:00Z`);
      if (!/^\d{4}-\d{2}-\d{2}$/.test(interviewDeadline) || !Number.isFinite(deadlineDate.getTime()) || deadlineDate.toISOString().slice(0, 10) !== interviewDeadline) {
        throw new Error('Choose a valid interview completion deadline.');
      }
    }
    if (trainingResourceUrl) {
      let parsed: URL;
      try { parsed = new URL(trainingResourceUrl); }
      catch { throw new Error('Enter a valid training link.'); }
      if (parsed.protocol !== 'https:') throw new Error('Training links must use HTTPS.');
    }

    const doctorIds = data.getAll('doctor_ids').map((value) => String(value).trim()).filter(Boolean);
    if (!doctorIds.length) throw new Error('Select at least one linked doctor.');
    if (doctorIds.length > 200) throw new Error('Campaigns are limited to 200 doctors.');

    const sharedTheme = String(data.get('topic_layout') ?? 'shared_theme') === 'shared_theme';
    const detailsTopic = (number: number) => (sharedTheme ? 1 : number);
    const topicImage = (number: number) => {
      const value = (field: string) => String(data.get(`topic_${detailsTopic(number)}_${field}`) ?? '').trim();
      return {
        featured_image_source_url: value('featured_image_source_url'),
        featured_image_alt_text: value('featured_image_alt_text'),
      };
    };
    // Without invitations, only the topics that have a title are used (Topic 1 is required).
    const topicNumbers = [1, 2, 3].filter((number) => !noInvitations || number === 1 || String(data.get(`topic_${number}`) ?? '').trim());
    const topics = topicNumbers.map((number) => {
      const image = topicImage(number);
      if (!image.featured_image_source_url.startsWith('https://apexparent.hostmanpowered.com/wp-content/uploads/')) {
        throw new Error(`Topic ${number} featured image must use the direct Apex Parent Media Library file URL.`);
      }
      if (image.featured_image_alt_text.length < 8) throw new Error(`Topic ${number} needs useful featured image alt text.`);
      const wordpressSlug = String(data.get(`topic_${detailsTopic(number)}_wordpress_slug`) ?? '').trim().toLowerCase();
      if (wordpressSlug && (wordpressSlug.length > WORDPRESS_SLUG_MAX_LENGTH || !WORDPRESS_SLUG_PATTERN.test(wordpressSlug))) {
        throw new Error(`Topic ${number} WordPress URL slug can use only lowercase letters, numbers, and single hyphens between words.`);
      }
      return {
        title: String(data.get(`topic_${number}`) ?? '').trim(),
        ...image,
        wordpress_slug: wordpressSlug,
      };
    });
    const chosenSlugs = topics.map((topic) => topic.wordpress_slug).filter(Boolean);
    if (!sharedTheme && new Set(chosenSlugs).size !== chosenSlugs.length) throw new Error('Each topic needs a different WordPress URL slug.');

    // Pre-launch checks: image links open as images, and slugs are not already in use (earlier campaigns, published
    // articles, or a live page on a selected practice's site). Warnings need a second click to launch anyway.
    const checksKey = JSON.stringify({ topics: topics.map((topic) => [topic.featured_image_source_url, topic.wordpress_slug]), doctorIds });
    if (form.dataset.checkedLaunch !== checksKey) {
      if (message) message.textContent = 'Checking image links and slugs (this can take up to a minute)…';
      let warnings: string[] = [];
      try {
        const response = await fetch('/api/admin/campaign-checks', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ topics, doctor_ids: doctorIds }) });
        const result = await response.json() as { warnings?: string[]; message?: string };
        warnings = response.ok ? (result.warnings ?? []) : [`The pre-launch checks could not run (${result.message ?? response.status}).`];
      } catch {
        warnings = ['The pre-launch checks could not run.'];
      }
      if (warnings.length) {
        form.dataset.checkedLaunch = checksKey;
        if (message) message.innerHTML = `<strong>Please review before launching:</strong><ul>${warnings.map((warning) => `<li>${escapeHtml(warning)}</li>`).join('')}</ul>Fix these and launch again, or click the launch button once more to launch anyway.`;
        if (submit) submit.disabled = false;
        return;
      }
    }

    const result = await postAdminCommand({
      action: 'launch_campaign',
      audience,
      campaign_name: String(data.get('campaign_name') ?? ''),
      campaign_month: String(data.get('campaign_month') ?? ''),
      send_mode: sendMode,
      scheduled_send_local: scheduledSendLocal,
      scheduled_send_timezone: scheduledSendTimezone,
      interview_deadline: interviewDeadline,
      training_resource_url: trainingResourceUrl,
      send_doctor_review_reminders: data.has('send_doctor_review_reminders'),
      interview_reminders: String(data.get('interview_reminders') ?? 'auto'),
      topics,
      doctor_ids: doctorIds,
    });

    const resultStatus = String(result.status ?? '').toUpperCase();
    if (message) message.textContent = resultStatus === 'CREATED'
      ? 'Campaign created without invitations. Open a doctor\'s row (Awaiting interview filter) and use “Add a transcript”.'
      : resultStatus === 'SCHEDULED'
      ? 'Campaign scheduled. Invitations will be released at the selected local time and sent by the active dispatcher.'
      : 'Campaign launched. Invitations are queued for the active dispatcher.';
    form.reset();
    await initializeAdmin();
  } catch (error) {
    if (message) message.textContent = error instanceof Error ? error.message : 'The campaign could not be launched.';
    if (submit) submit.disabled = false;
  }
}

async function loadAdminData(): Promise<AdminResponse> {
  const response = await fetch('/api/admin/overview', { headers: { Accept: 'application/json' } });
  const body: unknown = await response.json();
  if (!response.ok) {
    const apiError = body && typeof body === 'object' ? body as ApiError : {};
    const error = new Error(apiError.message ?? `Request failed with status ${response.status}`);
    Object.assign(error, { apiError, status: response.status });
    throw error;
  }
  return body as AdminResponse;
}

export async function initializeAdmin(): Promise<void> {
  renderLoading();
  try {
    adminData = await loadAdminData();
    renderDashboard(adminData);
  } catch (error) {
    const structured = error as Error & { apiError?: ApiError; status?: number };
    if (structured.apiError?.error === 'ADMIN_CONFIGURATION_REQUIRED') {
      renderConfiguration(structured.apiError);
      return;
    }
    console.error(error);
    renderFailure(structured.apiError ?? { message: structured.message }, structured.status ?? 500);
  }
}
