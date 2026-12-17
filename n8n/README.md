# n8n workflow exports

This directory stores version-controlled exports of the discrete n8n workflows used by the Automated Article Creation system.

The deployed n8n instance remains the runtime source for credentials and environment-specific configuration. Exports must never contain credentials or secrets.

Version-controlled workflow exports:

- `01-launch-campaign.json` — private administrator form for one campaign, three topics, and a list of doctors
- `01-roster-selection-preview.json` — active, selection-only form that reads five privacy-limited ranges across four tabs of the shared workbook, separates test users from dentists, and returns a preview without creating a campaign or sending messages
- `01-test-entries-preview.json` — separate inactive form for temporary test practices and email recipients; it validates and previews entries without saving them or sending anything
- `02-dispatch-campaign-invitations.json` — scheduled invitation delivery through the private message router
- `02-create-topic-interview-links.json`
- `03-validate-interview-link.json`
- `04-start-voice-interview.json` — also records `interview.started` (shown as "Interview started" in the dashboard's History tab)
- `05-interview-completed.json`
- `06-generate-article.json`
- `07-create-doctor-review-link.json`
- `08-validate-article-review-link.json`
- `09-record-doctor-review-response.json`
- `10-revise-article-from-doctor-feedback.json`
- `11-auto-approve-expired-doctor-reviews.json`
- `12-route-to-marketing-review.json`
- `13-validate-marketing-review-link.json`
- `14-record-marketing-review-response.json`
- `15-publish-approved-article-to-wordpress.json`
- `24-admin-command-router.json` also handles `import_transcript` (Add a transcript): it saves a pasted conversation as a completed interview and starts workflow 06. A campaign launched with `send_mode` `none` sends no invitations (doctors are `NO_INVITATION`).
- `24-admin-command-router.json` also handles `hold_work_item` and `release_work_item` (Hold for a future month): its **Hold or Release Work Item** step records `work_item.held` or `work_item.released` for one interview's work item. No article status changes. After importing, connect BigQuery on that step.
- `16-send-doctor-message.json` — sends every doctor email. When the sender passes `email_json` (greeting, intro, buttons, closing lines), its **Build Doctor Email** step renders the branded Apex design: logo at the top, simple letter wording, one button per link, and the mission line at the bottom. Without `email_json`, it sends the plain-text wording as simple HTML (the Gmail step always sends HTML; n8n does not accept a formula there). Senders: 02 (invitations), 07 (review requests and revised drafts), 17 (review reminders), and 24 (resent interview links).
- `26-interview-reminders.json` — hourly interview reminders, following each campaign's **Interview reminders** setting:
  - auto: two reminders if doctors have two weeks or more, otherwise one;
  - two: 7 and 2 days before the deadline;
  - one: 3 days before the deadline;
  - none: no reminders;
  - without a deadline: one reminder 10 days after the invitation.

  Each reminder goes out once, never within 2 days of the invitation, and only to doctors who have not finished an interview. Reminders stop when a colleague at the same practice finishes one or the doctor's row is archived. Built by `scripts/build-interview-reminders.mjs`. Inactive in the export: connect Google BigQuery, test manually, then activate.
- `27-create-practice-articles.json` — started by the dashboard's **Practice articles** panel through workflow 24 (`create_practice_articles`). For each active campaign topic it writes one practice-voice article (no byline or doctor bio) from the doctors' articles on that topic, using the article master prompt plus `prompts/practice-article-prompt.md`, checks it (H1, SEO comments, 4-item FAQ, allowed website fields only, no byline, bio, or source doctor names), and saves the result or the failure reason as a `practice_article.generated` or `practice_article.failed` workflow event. Nothing is published or emailed. Built by `scripts/build-practice-articles.mjs`. After importing, connect BigQuery on both database steps and OpenAI on **Write Practice Article**, then choose this workflow in workflow 24's **Start Practice Articles** step.
- `28-publish-practice-article-to-wordpress.json` — started by workflow 24 (`send_practice_article`) once per website after a practice article is approved in the dashboard's **Practice articles** panel. Built from workflow 15 by `scripts/build-practice-wordpress.mjs` (rerun it after changing workflow 15), so it uses the same featured image, layout, Yoast, blog category and scheduling pop-up steps, without a doctor bio. Sending again updates the same post. It records `practice_article.published`; the team marks it published in the panel after pushing it live (`mark_practice_article_live`). After importing, connect BigQuery on **Load Approved Practice Article** and **Record Practice Article Publication**, select the same WordPress credential as workflow 15 on its WordPress steps, then choose this workflow in workflow 24's **Start Practice Article Publishing** step.
- `29-save-interview-progress.json` — the interview page sends the interview so far every 15 seconds and when the page is closed (`/api/progress`). Each save is an `interview.progress_saved` event under the interview's ID (the same ID workflow 05 uses). Nothing is submitted here: the doctor still clicks **End Interview** (workflow 05). An interview that was saved but never submitted is flagged in the dashboard, which offers to add it as the doctor's interview (`import_transcript`). Successful runs are not kept in the execution list (failed ones are). After importing, connect BigQuery on **Save Interview Progress** and activate it.
- Locations that share a website count as one practice for the one-article-per-practice rule (workflows 02, 03, 06, 24 link export, and 26): practices are matched by website domain, ignoring `https://`, `www.` and any path.
- Possible duplicates (another article for the same practice website in the same campaign that is not archived, "Do not use", rejected, failed or held): workflow 21 does not auto-approve them, workflow 15 refuses to send them to WordPress, and workflow 24 approves one only after the team confirms in the dashboard that it is not a duplicate (`allow_duplicate`, recorded as `article.duplicate_cleared`). Workflow 24's `approve_for_marketing` also resends a marketing-approved article that never reached WordPress. Re-sends of an article already on WordPress are not affected.
- `17-doctor-review-reminders.json`
- `18-send-marketing-review-invitation.json`
- `19-prestonwood-wordpress-draft-pilot.json` — isolated manual credential/subsite check; creates only a fixed internal draft at Prestonwood and is not part of the article pipeline
- `21-auto-approve-expired-marketing-reviews.json` — hourly; approves a marketing review nobody answered within 24 hours (requests from the last 7 days, 25 per run), records `marketing.auto_approved`, and sends the article to WordPress for the team to check before pushing live
- `20-revise-article-from-marketing-feedback.json` — marketing-requested revision; new immutable version and fresh marketing review without doctor reapproval
- `24-admin-command-router.json` — authenticated admin boundary for audited approvals and dashboard campaign creation from selected linked doctors
- `25-sync-doctor-census.json` — hourly, privacy-limited reconciliation of eligible Doctor Census rows and location mappings into BigQuery; preserves history and never enables publishing

On 2026-10-29, the tracked exports for AAC-02, AAC-15, AAC-16, AAC-17, and
AAC-24 were refreshed from the current n8n workflows. Top-level instance
workflow IDs, version metadata, credential bindings, and webhook IDs are
omitted. AAC-17
calls AAC-16 as a private sub-workflow; after importing into another n8n
instance, reconnect credentials and select the corresponding AAC-16 workflow.
The `active` field records the observed runtime state and does not replace the
normal review and activation process.

On September 23, 2026, the [inactive Prestonwood draft pilot](https://n8n.apexdentalautomation.com/workflow/x8P9o3fLDyDMxJ4s)
ran manually using the existing `Wordpress account` credential. Its
authenticated lookup found no earlier post with the fixed pilot slug. The
workflow then created and verified WordPress post `9987` as a **draft** on
`/dfw-03/`; the WordPress editor independently showed the same title, slug,
draft status, and `jdold` author. This internal integration text is not a
clinical article. The workflow has no email, BigQuery write, publication, or
Headless Hostman step and remains inactive. It does not remove the TEST001-only
guard from the production publisher or enable DFW-03 campaigns.

On September 23, 2026, the protected [test-only campaign launcher](https://n8n.apexdentalautomation.com/workflow/KvuBYWElqsvKx8lf)
was activated. Its [form](https://n8n.apexdentalautomation.com/form/aac-test-campaign-launch)
reads the shared workbook, offers only `Test User` entries at `TEST-1`, shows
the exact recipients before launch, and requires `SEND TEST INVITATIONS`.
The BigQuery write guards the test practice, WordPress editing URL, recipient
count, and existing doctor identities. The September pilot for
`jdold@apexdp.com` succeeded and its invitation reached `INVITED`.
The older free-entry launcher remains inactive. The live test-only launcher
still needs a credential-free JSON export checked in here; n8n is currently
its runtime source.

Campaign launch is a separate step from publishing. The administrator enters a
campaign name and month, defines three distinct topics, and searches the linked
doctor directory to select doctors individually, including across practices.
Free-form `Name,email` campaign recipients are not created by the admin
dashboard. Presentation previews may use any active synced doctor and save only
the transcript. Full article campaigns remain limited to doctors whose linked
practice is active and has a separately verified publishing mapping and
credential. The command validates every selected doctor and mapping, rejects a
duplicate campaign name/month, and never silently reassigns a doctor. The form
records the campaign and its doctors in BigQuery. The
invitation dispatcher checks for READY doctors every minute and sends
one email containing three secure interview links to each doctor. Each link
expires after 30 days. Failed deliveries can be retried, while successful
deliveries are not repeated. The older `02-create-topic-interview-links.json`
is a legacy test workflow and should remain inactive.

The AAC-24 export validates and saves each topic's image URL, alt text, and
optional WordPress slug. All three topics may share one slug (one monthly
theme); otherwise each chosen slug must be different. Updating the GitHub repository does not update the active n8n
workflow; install the reviewed export in n8n and verify the active workflow
separately. Campaigns created before that workflow update will not have a saved slug, so
enter it again when duplicating an older campaign.

The older free-entry launch form remains inactive. Its first version accepted
only a practice profile ID. The revised export includes explicit location and
website fields plus mapping validation; it is not yet installed in live n8n.
The next launch-form revision must read the four tabs of the
[Authoritative Blog Article Distribution workbook](https://docs.google.com/spreadsheets/d/1M0arM4jnZzalySGUKq60Hp1yhTDz2RQTXqMeOWfaOUA/edit)
instead of `apex-empower.empower.role`, which currently has no usable rows:

- `Locations`: location code/name/type are columns A–C (header row 1);
  public website is column N. Include only `GD` practices
  with a public website; exclude `-E`, `-O`, `-P`, test locations, support
  offices, and the not-yet-launched `DFW-24` and `DFW-25` locations.
- `Doctor Census`: name, primary location, department, and
  employment type are columns A–D (header row 2); work email is column I.
  Include only `General Dentist` employees marked `Full-Time` or `Part-Time`.
  Exclude contractors, vendors, DFW-Test, and any doctor whose primary location
  is unavailable. Join by the location code in parentheses, not by email
  domain or website, because several locations share a domain.
- `Wordpress Sites`: location code/name/editing-site URL are columns A–C
  (header row 1). Join by code, reject duplicate or mismatched mappings,
  and normalize a scheme-less URL to HTTPS. Never substitute the public URL.
- `Test User`: email/name/location/WordPress URL are columns A–D (header row 1).
  This is a separate test-only audience; it must not be mixed with dentists.

The exact columns and privacy-safe validation rules are documented here and in
`../scripts/campaign-roster.mjs`. Do not commit a roster
snapshot containing dentist names or email addresses. `DFW-24` and `DFW-25`
remain excluded until their sites launch, even if URLs are populated. On
2026-09-22, the existing `Google Sheets account` connection successfully read
bounded ranges from the former files in the inactive
`AAC - Roster Sheet Access Check (Inactive)` workflow. The check showed n8n's
`row_number` is relative to the selected A1 range. The revised preview reads
all required columns together in each tab and joins by code, not row order. The existing
older free-entry launch form is still inactive. The sheet-driven selection preview is
installed in n8n as an active, non-sending workflow. Leaving exclusion boxes
unchecked includes all eligible locations or dentists; checking boxes omits
only those selections.

The staging preview export intentionally has no credential bindings or write
nodes. The active [Campaign Roster Selection (Preview Only)](https://n8n.apexdentalautomation.com/workflow/49aNWb8s90rbD0nA)
has the existing `Google Sheets account` connection on five read nodes. It
reads only Doctor Census columns A–D and I, not birthdays or personal email
addresses. Earlier imported drafts were archived.
The separate test-only launcher has dedicated Basic Auth and was exercised
end-to-end. This selection preview reads bounded ranges and never commits its
selection to BigQuery.
Keep the original campaign launcher inactive. The invitation dispatcher was
active in n8n on 2026-09-23, so creating READY campaign doctors could send
emails; the preview intentionally performs no BigQuery write.
The older [two-sheet preview](https://n8n.apexdentalautomation.com/workflow/dcenQwsnrc7ljMoR)
is superseded and remains inactive.

The `Test User` tab now owns persistent test-only entries. The former test-entry
preview and n8n Data Tables (`AAC Test Practices`, `AAC Test Emails`) are
superseded, inactive/disconnected references; do not add new test entries
there. Neither selection preview contains a mail, campaign-write, WordPress,
or static-release action. The unified preview has the new tab mapping and
dedicated Basic Auth. Its form execution still needs end-to-end confirmation
from an authenticated browser session before treating the UI as fully verified.

Do not reactivate it for real campaigns until authoritative location/website
and doctor assignments are entered in BigQuery, the revised export is installed
and tested, and any doctors who work across multiple websites have an explicit
publishing-site choice. Keep the dedicated Basic Auth
credential attached to its Form Trigger; do not put that credential or the form
URL in this repository. The form starts campaigns; it does not publish articles
or trigger the Headless Hostman static-site release.

The test-only article stages now hand off when the preceding stage finishes:
interview completion → first draft → doctor review invitation; doctor approval
→ marketing invitation; doctor change request → revised draft → new doctor
review invitation; marketing change request → revised draft → fresh marketing
review invitation; marketing approval → WordPress publication. The review
portal responds before the next stage runs. Invalid or expired decisions do
not launch another stage. Each sub-workflow selects the exact article or
interview ID and guards `practice_test_001` before doing work.
The old hourly stage-polling nodes in workflows 06, 07, 10, 12, and 18 are
deactivated. These sub-workflows show **Inactive** in n8n because their entry
point is a parent workflow call, not a webhook or schedule. Manual test
triggers remain for diagnosis. The generation and revision prompts remain
versioned in `../prompts/` and use the Shortcoder guidance in
`../docs/SHORTCODER.md`.

The doctor-review deadline workflow runs hourly, finds pending reviews whose
configured deadline has expired, marks the approval as automatic, expires the
active review link, advances the article to `DOCTOR_AUTO_APPROVED`, and records
an auditable `doctor.auto_approved` event. Its output identifies whether
marketing review or publishing is the next stage. It now calls the marketing
router for each auto-approved article; the router's TEST-1 guard prevents an
unmapped practice from continuing. This deadline check is intentionally
time-based; it is distinct from polling for completed stages.

The marketing-review workflows route each doctor-approved article according
to its campaign setting. Required reviews receive a separate hashed one-time
link, and the marketing portal can either grant final approval or record a
written change request that blocks publishing. For the TEST-1 route, workflow
20 revises the current package, records a new article version, and sends a new
marketing review invitation. It does not ask the doctor to approve again.
The event-driven test route
currently sends only articles requiring marketing approval. The
no-marketing-review route still needs a separate publishing handoff before it
can be used without manual follow-up.

The WordPress publishing workflow is the first publishing adapter. It only
loads approved articles for practices with an explicit WordPress publisher,
a real non-example domain, and a configured credential reference. It resolves
the approved package's publishing tokens, performs an idempotent slug-based
create or update, and records the external post ID, final URL, lifecycle state,
and audit event in BigQuery. The TEST001 practice has been configured for a
proof-of-concept WordPress post at `https://apexparent.hostmanpowered.com/test001/`.
The live adapter derives its API URL from the explicit
`publisher_config_reference.wordpress_base_url`, not the public-site field.
Both HTTP nodes use the existing `Wordpress account` credential. Marketing
approval now calls the publisher for the exact article ID; the publisher's
query and preparation step independently restrict it to `practice_test_001`
and the TEST001 WordPress editing base. A successful manual test-site publish
was recorded on September 23, but the new automatic handoff has not yet been
verified with a fresh approval. The Headless
Hostman static-site build and live release are separate, deferred steps.
The master-sheet URLs are the public static websites, not WordPress API
origins. They may identify the intended public location and supply public
links, but they must never be used to construct `/wp-json/wp/v2` endpoints.
Each practice needs a separate, explicitly verified WordPress multisite
subsite base URL and credential mapping before its publishing adapter is
enabled. For example, the TEST001 editing base is
`https://apexparent.hostmanpowered.com/test001/`; its static site release is a
different operation. No production location should be auto-published from a
public URL inferred from the master sheet.

The shared workbook's `Wordpress Sites` tab is the collection point for
production editing-site URLs, keyed by `Locations.Code`. Do not place
credentials there. A dentist's primary-location code joins to that same code.
On 2026-09-23, 58 eligible general-dentist locations were staged in BigQuery
`practices` with their public and WordPress URLs. These profiles are all
`active = FALSE`, have no `publisher_type` or credential, and carry
`mapping_status = UNVERIFIED`. They cannot launch campaigns or publish. The
publisher adapter remains restricted to TEST001. See
[`docs/PRACTICE_SITE_MAPPING.md`](../docs/PRACTICE_SITE_MAPPING.md) for the
initial sync, shared subsites, and verification gates. The active
`AAC - 25 - Sync Doctor Census` workflow now reconciles these bounded workbook
ranges hourly. It updates eligible doctor names, work emails, and
primary-practice links, creates deterministic staged practice profiles when
needed, and soft-deactivates removed or newly ineligible census doctors without
deleting campaign history. It never activates a practice, marks a mapping
verified, or adds publishing credentials.

The Phase 1K communication workflows centralize doctor-message routing and
deadline reminders. Email is the V1 delivery adapter, with preference-aware
fallback behavior and durable communication logging. SMS and Empower remain
explicit adapter slots for a later phase. The reminder workflow creates a
fresh hashed one-time review link for a single 48-hour reminder and delegates
delivery to the centralized router through a private n8n sub-workflow call;
there is no public message-sending webhook.

The review-link workflow sends initial and revised draft invitations through
that same private router. It checks for a successful invitation for the current
article version before creating another link, so a failed send can be retried
without repeating a successful one. A valid doctor approval now calls marketing
routing immediately; a valid change request calls revision immediately. The
marketing invitation workflow rotates a one-time link, sends it to
`ndorsey@apexdp.com`, copies `ballen@apexdp.com` and `jdold@apexdp.com`, and
records successful delivery so failures can be retried. All three recipients
share the link; the first response controls the review. After approval, the
link remains a read-only article preview until it expires.
The static-site publishing step remains manual and deferred.

Current browser endpoints:

- `POST /webhook/aac/interview/validate`
- `POST /webhook/aac/interview/start`
- `POST /webhook/aac/interview/complete`
- `POST /webhook/aac/review/validate`
- `POST /webhook/aac/review/respond`
- `POST /webhook/aac/marketing-review/validate`
- `POST /webhook/aac/marketing-review/respond`

The live workflows use credentials configured inside n8n. These exports intentionally omit credential bindings and secret values; reconnect the appropriate BigQuery and OpenAI credentials after importing them into another n8n instance.
