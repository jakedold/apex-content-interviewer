import './style.css';
import { renderVoicePrompt } from './voicePrompt';
import { labelShortcodesInDom, SHORTCODE_NOTE } from './shortcodes';
import {
  RealtimeAgent,
  RealtimeSession,
  type RealtimeItem,
} from '@openai/agents/realtime';

type InterviewContext = {
  valid: boolean | string;
  validation_status: string;
  link_id: string | null;
  campaign_id: string | null;
  campaign_name: string | null;
  doctor_id: string | null;
  doctor_name: string | null;
  credentials: string | null;
  practice_id: string | null;
  practice_name: string | null;
  topic_id: string | null;
  topic_title: string | null;
  topic_description: string | null;
  interview_guidance: string | null;
  expires_at: string | null;
  // Set when a colleague at the same practice already recorded this campaign's article (one article per practice per month).
  practice_covered_by?: string | null;
};

type StartSessionResponse = { value?: string; error?: string; };
type CompletionResponse = {
  valid: boolean | string;
  status?: string;
  interview_id?: string | null;
  error?: string;
};

type ReviewContext = {
  valid: boolean | string;
  validation_status: string;
  review_link_id: string | null;
  article_id: string | null;
  doctor_name: string | null;
  credentials: string | null;
  practice_name: string | null;
  article_title: string | null;
  article_html: string | null;
  doctor_review_deadline: string | null;
  review_status: string | null;
  current_version: number | string | null;
};

type ReviewResponse = {
  valid: boolean | string;
  status?: string;
  article_id?: string | null;
  error?: string;
};

type ReviewKind = 'doctor' | 'marketing';

const appElement = document.querySelector<HTMLDivElement>('#app');
if (!appElement) throw new Error('App container not found.');
const app: HTMLDivElement = appElement;

function renderBrand(): string {
  return '<div class="brand"><img src="/brand/color_landscape.svg" alt="Apex Dental Partners" /></div>';
}

let liveSession: RealtimeSession | null = null;
let connected = false;
let paused = false;
let openingGuardActive = false;
let interviewStartedAt: string | null = null;

// Saving as the doctor goes: the interview so far is sent every 15 seconds while it runs (only when the transcript has
// changed), and once more if the page is closed or hidden, so closing the page without clicking End Interview does not
// lose it. Nothing is submitted this way; the interview is only submitted (and the article written) when the doctor
// clicks End Interview. A saved but unsubmitted interview shows in the dashboard for the team.
const AUTOSAVE_INTERVAL_MS = 15_000;
let autosaveTimer: number | undefined;
let autosaveToken = '';
let lastSavedTranscript = '';
// The finished interview, kept if submitting it fails, so "Try Saving Again" retries the same interview.
let pendingCompletion: { token: string; transcript: string; history_json: string; started_at: string; completed_at: string } | null = null;

function interviewSoFar(): string {
  if (pendingCompletion) return pendingCompletion.transcript;
  return liveSession ? historyToTranscript(liveSession.history) : '';
}

async function saveProgress(): Promise<boolean> {
  const text = interviewSoFar();
  if (!autosaveToken || !text.trim() || text === lastSavedTranscript) return false;
  try {
    await postJson('/api/progress', { token: autosaveToken, transcript: text, started_at: interviewStartedAt });
    lastSavedTranscript = text;
    return true;
  } catch (error) {
    console.warn('Interview progress was not saved; trying again shortly.', error);
    return false;
  }
}

// When the page is closed or hidden: a request the browser finishes even after the page is gone.
function saveProgressOnLeave(): void {
  const text = interviewSoFar();
  if (!autosaveToken || !text.trim() || text === lastSavedTranscript) return;
  const body = JSON.stringify({ token: autosaveToken, transcript: text, started_at: interviewStartedAt });
  const sent = typeof navigator.sendBeacon === 'function'
    && navigator.sendBeacon('/api/progress', new Blob([body], { type: 'application/json' }));
  if (!sent) {
    void fetch('/api/progress', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body, keepalive: true }).catch(() => undefined);
  }
  lastSavedTranscript = text;
}

function startAutosave(token: string, note: HTMLElement): void {
  stopAutosave();
  autosaveToken = token;
  lastSavedTranscript = '';
  note.hidden = false;
  note.textContent = 'Your answers are saved automatically as you go. When you’re finished, click End Interview to submit.';
  autosaveTimer = window.setInterval(() => {
    void saveProgress().then((saved) => {
      if (saved) {
        const time = new Date().toLocaleTimeString([], { hour: 'numeric', minute: '2-digit' });
        note.textContent = `Your answers are saved automatically as you go (last saved ${time}). When you’re finished, click End Interview to submit.`;
      }
    });
  }, AUTOSAVE_INTERVAL_MS);
}

function stopAutosave(): void {
  if (autosaveTimer !== undefined) window.clearInterval(autosaveTimer);
  autosaveTimer = undefined;
}

window.addEventListener('pagehide', saveProgressOnLeave);
document.addEventListener('visibilitychange', () => {
  if (document.visibilityState === 'hidden') saveProgressOnLeave();
});
// Asks "Leave site?" while an interview is running or not yet submitted.
window.addEventListener('beforeunload', (event) => {
  if (connected || pendingCompletion) {
    event.preventDefault();
    event.returnValue = '';
  }
});

function getPathToken(route: 'interview' | 'review' | 'marketing-review'): string {
  const match = window.location.pathname.match(new RegExp(`^/${route}/([^/]+)/?$`));
  if (match?.[1]) return decodeURIComponent(match[1]);
  return new URLSearchParams(window.location.search).get('token') ?? '';
}

function escapeHtml(value: string | null | undefined): string {
  return (value ?? '')
    .replaceAll('&', '&amp;')
    .replaceAll('<', '&lt;')
    .replaceAll('>', '&gt;')
    .replaceAll('"', '&quot;')
    .replaceAll("'", '&#039;');
}

async function postJson<T>(url: string, body: Record<string, unknown>): Promise<T> {
  const response = await fetch(url, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(body),
  });
  // An empty or non-JSON reply means a step behind the page failed; say so plainly instead of a parsing error.
  const text = await response.text();
  let data: unknown = null;
  try {
    data = text ? JSON.parse(text) : null;
  } catch {
    data = null;
  }
  if (data === null) {
    throw new Error('Something went wrong on our end. Please try again in a few minutes, or reply to your invitation email and we\'ll help.');
  }
  if (!response.ok) {
    const errorData = data && typeof data === 'object'
      ? data as { error?: string; message?: string }
      : {};
    throw new Error(errorData.error || errorData.message || `Request failed with status ${response.status}`);
  }
  return data as T;
}

function renderLoading(label = 'interview', description = 'One moment while we load your topic.'): void {
  app.innerHTML = `
    <main class="page"><section class="card">
      ${renderBrand()}
      <div class="activity activity-large" aria-hidden="true"><span class="spinner"></span></div>
      <h1>Preparing your ${escapeHtml(label)}</h1>
      <p class="description">${escapeHtml(description)}</p>
    </section></main>`;
}

function renderInvalid(message: string, label = 'interview'): void {
  app.innerHTML = `
    <main class="page"><section class="card">
      ${renderBrand()}
      <div class="eyebrow">Content ${escapeHtml(label)}</div>
      <h1>This ${escapeHtml(label)} link isn't available.</h1>
      <p class="description">${escapeHtml(message)}</p>
    </section></main>`;
}

function sanitizeArticleHtml(html: string): string {
  const allowedTags = new Set([
    'A', 'BLOCKQUOTE', 'BR', 'EM', 'H1', 'H2', 'H3', 'LI', 'OL', 'P', 'STRONG', 'UL',
  ]);
  const document = new DOMParser().parseFromString(html, 'text/html');

  for (const element of Array.from(document.body.querySelectorAll('*'))) {
    if (element.tagName === 'SECTION') {
      // Keep the FAQ block's questions and answers readable; only the wrapper is removed.
      element.replaceWith(...Array.from(element.childNodes));
      continue;
    }
    if (!allowedTags.has(element.tagName)) {
      element.replaceWith(document.createTextNode(element.textContent ?? ''));
      continue;
    }

    for (const attribute of Array.from(element.attributes)) {
      if (element.tagName !== 'A' || attribute.name !== 'href') {
        element.removeAttribute(attribute.name);
      }
    }

    if (element.tagName === 'A') {
      const href = element.getAttribute('href');
      if (!href) continue;
      try {
        const link = new URL(href, window.location.origin);
        if (link.protocol !== 'https:') element.removeAttribute('href');
      } catch {
        element.removeAttribute('href');
      }
      if (element.hasAttribute('href')) element.setAttribute('rel', 'noopener noreferrer');
    }
  }

  const walker = document.createTreeWalker(document.body, NodeFilter.SHOW_COMMENT);
  const comments: Comment[] = [];
  while (walker.nextNode()) comments.push(walker.currentNode as Comment);
  for (const comment of comments) comment.remove();

  // Show website fields such as [sc name="practice_name"][/sc] as readable labels.
  labelShortcodesInDom(document.body, document);

  return document.body.innerHTML;
}

function formatDeadline(value: string | null): string {
  if (!value) return 'the review deadline';
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) return value;
  return new Intl.DateTimeFormat('en-US', {
    month: 'long', day: 'numeric', year: 'numeric', timeZoneName: 'short',
  }).format(date);
}

function renderReviewComplete(context: ReviewContext, requestedChanges: boolean, kind: ReviewKind): void {
  const message = requestedChanges
    ? 'Your requested changes have been recorded. We’ll prepare a revised version and send a new review link.'
    : kind === 'marketing'
      ? 'Marketing approval has been recorded, and WordPress publishing has started. The live static site is not changed by this step.'
      : 'Your approval has been recorded. The article will now move to the next review step.';
  const heading = kind === 'marketing'
    ? 'Thank you.'
    : `Thank you, ${escapeHtml(context.doctor_name)}.`;
  app.innerHTML = `
    <main class="page"><section class="card completion-card">
      ${renderBrand()}
      <div class="completion-check" aria-hidden="true">✓</div>
      <div class="eyebrow">Article review complete</div>
      <h1>${heading}</h1>
      <p class="description">${escapeHtml(message)}</p>
    </section></main>`;
}

function renderReview(context: ReviewContext, token: string, kind: ReviewKind): void {
  const priorStatus = context.review_status ?? '';
  const marketingAlreadyApproved = kind === 'marketing' && priorStatus === 'APPROVED';
  if (!marketingAlreadyApproved && (priorStatus === 'APPROVED' || priorStatus === 'CHANGES_REQUESTED')) {
    renderReviewComplete(context, priorStatus === 'CHANGES_REQUESTED', kind);
    return;
  }

  const doctorDisplay = [context.doctor_name, context.credentials].filter(Boolean).join(', ');
  const articleHtml = sanitizeArticleHtml(context.article_html ?? '');
  app.innerHTML = `
    <main class="review-page">
      <header class="review-header">
        ${renderBrand()}
        <div class="eyebrow">${kind === 'marketing' ? 'Marketing Review' : 'Article Review'}</div>
        <h1>${escapeHtml(context.article_title || 'Your article draft')}</h1>
        <p class="review-byline">${kind === 'marketing'
          ? `Final quality-control review for ${escapeHtml(doctorDisplay)} at ${escapeHtml(context.practice_name)}`
          : `Prepared for ${escapeHtml(doctorDisplay)} at ${escapeHtml(context.practice_name)}`}</p>
        ${kind === 'marketing'
          ? `<p class="review-deadline">${marketingAlreadyApproved
            ? 'Already approved. No further action is needed, but you can still preview the article below.'
            : 'Confirm that the final article is ready to publish, or request the specific changes needed before publication.'}</p>`
          : `<p class="review-deadline">Please respond by <strong>${escapeHtml(formatDeadline(context.doctor_review_deadline))}</strong>. If we do not hear from you, the article will automatically move forward as approved.</p>`}
      </header>
      <article class="article-preview">${articleHtml.includes('class="shortcode-field"') ? `<p class="shortcode-note">${escapeHtml(SHORTCODE_NOTE)}</p>` : ''}${articleHtml}</article>
      <section class="review-actions" aria-labelledby="review-actions-heading">
        ${marketingAlreadyApproved ? `
        <div>
          <div class="eyebrow">Review complete</div>
          <h2 id="review-actions-heading">Already approved</h2>
          <p>This article has already been approved. You can still read it above; no further action is needed.</p>
        </div>` : `
        <div>
          <div class="eyebrow">Your decision</div>
          <h2 id="review-actions-heading">Is this article ready to move forward?</h2>
          <p>Approve it as written, or tell us what you would like changed.</p>
        </div>
        <div class="review-buttons">
          <button id="approve-button" class="primary-button" type="button">${kind === 'marketing' ? 'Approve and Publish' : 'Approve Article'}</button>
          <button id="changes-button" class="secondary-button" type="button">Request Changes</button>
        </div>
        <form id="changes-form" class="changes-form" hidden>
          <label for="feedback">Tell us what you’d like changed.</label>
          <textarea id="feedback" name="feedback" rows="6" maxlength="4000" required></textarea>
          <div class="form-buttons">
            <button class="primary-button" type="submit">Submit Changes</button>
            <button id="cancel-changes" class="secondary-button" type="button">Cancel</button>
          </div>
        </form>
        <div id="review-status" class="status" aria-live="polite"></div>`}
      </section>
    </main>`;

  if (marketingAlreadyApproved) return;

  const approveButton = document.querySelector<HTMLButtonElement>('#approve-button');
  const changesButton = document.querySelector<HTMLButtonElement>('#changes-button');
  const changesForm = document.querySelector<HTMLFormElement>('#changes-form');
  const feedback = document.querySelector<HTMLTextAreaElement>('#feedback');
  const cancelChanges = document.querySelector<HTMLButtonElement>('#cancel-changes');
  const status = document.querySelector<HTMLDivElement>('#review-status');
  if (!approveButton || !changesButton || !changesForm || !feedback || !cancelChanges || !status) {
    throw new Error('Article review controls not found.');
  }

  const setSubmitting = (submitting: boolean): void => {
    approveButton.disabled = submitting;
    changesButton.disabled = submitting;
    feedback.disabled = submitting;
    cancelChanges.disabled = submitting;
  };

  const submitDecision = async (action: 'approve' | 'request_changes', response = ''): Promise<void> => {
    setSubmitting(true);
    status.innerHTML = `<span class="spinner spinner-small" aria-hidden="true"></span> Saving your response...`;
    try {
      const endpoint = kind === 'marketing' ? '/api/marketing-review/respond' : '/api/review/respond';
      const result = await postJson<ReviewResponse>(endpoint, { token, action, response });
      const saved = result.valid === true || result.valid === 'true';
      if (!saved) throw new Error(result.error || 'Your response could not be saved.');
      renderReviewComplete(context, action === 'request_changes', kind);
    } catch (error) {
      console.error(error);
      status.textContent = error instanceof Error ? error.message : 'Unable to save your response.';
      setSubmitting(false);
    }
  };

  approveButton.addEventListener('click', () => void submitDecision('approve'));
  changesButton.addEventListener('click', () => {
    changesForm.hidden = false;
    changesButton.hidden = true;
    feedback.focus();
  });
  cancelChanges.addEventListener('click', () => {
    changesForm.hidden = true;
    changesButton.hidden = false;
    feedback.value = '';
  });
  changesForm.addEventListener('submit', (event) => {
    event.preventDefault();
    const response = feedback.value.trim();
    if (!response) {
      status.textContent = 'Please describe the change you would like us to make.';
      return;
    }
    void submitDecision('request_changes', response);
  });
}

function renderComplete(context: InterviewContext): void {
  app.innerHTML = `
    <main class="page"><section class="card completion-card">
      ${renderBrand()}
      <div class="completion-check" aria-hidden="true">✓</div>
      <div class="eyebrow">Interview complete</div>
      <h1>Thank you, ${escapeHtml(context.doctor_name)}.</h1>
      <p class="description">
        Your conversation about ${escapeHtml(context.topic_title)} has been saved.
        We'll use it to prepare your article draft.
      </p>
    </section></main>`;
}

function contentText(content: unknown): string {
  if (!content || typeof content !== 'object') return '';
  const c = content as { type?: string; text?: string; transcript?: string | null; };
  if (c.type === 'input_text' || c.type === 'output_text') return c.text ?? '';
  if (c.type === 'input_audio' || c.type === 'output_audio') return c.transcript ?? '';
  return '';
}

type TranscriptEntry = { role: 'user' | 'assistant'; text: string };

function historyToTranscriptEntries(history: RealtimeItem[]): TranscriptEntry[] {
  const entries: TranscriptEntry[] = [];
  for (const item of history) {
    if (!item || item.type !== 'message') continue;
    if (item.role !== 'user' && item.role !== 'assistant') continue;
    const parts = Array.isArray(item.content) ? item.content.map(contentText).filter(Boolean) : [];
    const text = parts.join(' ').trim();
    if (text) entries.push({ role: item.role, text });
  }
  return entries;
}

function historyToTranscript(history: RealtimeItem[]): string {
  return historyToTranscriptEntries(history)
    .map((entry) => `${entry.role === 'user' ? 'Doctor' : 'Interviewer'}: ${entry.text}`)
    .join('\n\n');
}

function renderLiveTranscript(
  history: RealtimeItem[],
  panel: HTMLElement,
  transcript: HTMLElement,
): void {
  const entries = historyToTranscriptEntries(history);
  panel.hidden = false;
  transcript.innerHTML = entries.length
    ? entries.map((entry) => `
        <div class="transcript-entry transcript-entry-${entry.role}">
          <strong>${entry.role === 'user' ? 'You' : 'Interviewer'}</strong>
          <p>${escapeHtml(entry.text)}</p>
        </div>`).join('')
    : '<p class="transcript-empty">Your conversation will appear here as each person finishes speaking.</p>';
  transcript.scrollTop = transcript.scrollHeight;
}

async function waitForTranscriptSettle(session: RealtimeSession, maxWaitMs = 2500): Promise<RealtimeItem[]> {
  const start = Date.now();
  let lastSnapshot = JSON.stringify(session.history);
  let stableSince = Date.now();

  while (Date.now() - start < maxWaitMs) {
    await new Promise((resolve) => setTimeout(resolve, 250));
    const current = JSON.stringify(session.history);
    if (current === lastSnapshot) {
      if (Date.now() - stableSince >= 750) break;
    } else {
      lastSnapshot = current;
      stableSince = Date.now();
    }
  }
  return session.history;
}

// A colleague at the practice already recorded this month's article. The doctor is still welcome to record theirs: it is
// saved and planned for an upcoming month.
function renderPracticeCoveredNotice(context: InterviewContext, token: string): void {
  const doctorDisplay = [context.doctor_name, context.credentials].filter(Boolean).join(', ');
  const practice = context.practice_name?.trim() || 'your practice';
  app.innerHTML = `
    <main class="page"><section class="card">
      ${renderBrand()}
      <div class="eyebrow">AI Content Interview</div>
      <h1>Hi, ${escapeHtml(doctorDisplay)}</h1>
      <div class="topic-card">
        <h2>Good news: ${escapeHtml(context.practice_covered_by ?? 'a colleague')} has already recorded this month's article for ${escapeHtml(practice)}.</h2>
        <p>You're still welcome to record your interview today. We'll save it and plan your article for an upcoming month, so your patients hear from you too.</p>
      </div>
      <div class="interview-controls">
        <button id="covered-continue" class="primary-button" type="button">Record my interview</button>
        <button id="covered-later" class="secondary-button" type="button">Maybe later</button>
      </div>
      <div id="covered-status" class="status" aria-live="polite"></div>
    </section></main>`;
  document.querySelector<HTMLButtonElement>('#covered-continue')?.addEventListener('click', () => renderInterview(context, token));
  document.querySelector<HTMLButtonElement>('#covered-later')?.addEventListener('click', () => {
    const status = document.querySelector<HTMLElement>('#covered-status');
    if (status) status.textContent = 'No problem. You can close this page and come back to this link later if you change your mind.';
  });
}

function renderInterview(context: InterviewContext, token: string): void {
  const doctorDisplay = [context.doctor_name, context.credentials].filter(Boolean).join(', ');
  const title = context.topic_title?.trim() ?? '';
  const description = context.topic_description?.trim() ?? '';
  const showDescription = description && description.toLocaleLowerCase() !== title.toLocaleLowerCase();

  app.innerHTML = `
    <main class="page"><section class="card">
      ${renderBrand()}
      <div class="eyebrow">AI Content Interview</div>
      <h1>Hi, ${escapeHtml(doctorDisplay)}</h1>
      <p class="intro">We'll have a short conversation about:</p>
      <div class="topic-card">
        <span class="topic-label">Today's topic</span>
        <h2>${escapeHtml(title)}</h2>
        ${showDescription ? `<p>${escapeHtml(description)}</p>` : ''}
      </div>
      <div class="expectation">
        <strong>What to expect</strong>
        <p>This is a conversational voice interview. Speak naturally, just as you would if someone were interviewing you in person.</p>
        <p>Choose a quiet place before you begin. Background conversations and other noise can interrupt the voice interviewer. Headphones with a microphone may help.</p>
      </div>
      <div class="interview-controls">
        <button id="interview-button" class="primary-button" type="button">Start Interview</button>
        <button id="pause-button" class="secondary-button" type="button" hidden>Pause Interview</button>
      </div>
      <div id="status" class="status" aria-live="polite">Your microphone will be requested when you begin.</div>
      <p id="autosave-note" class="autosave-note" hidden></p>
      <section id="live-transcript-panel" class="live-transcript" hidden>
        <div class="live-transcript-heading">
          <strong>Live transcript</strong>
          <span>Updates after each person speaks</span>
        </div>
        <div id="live-transcript" class="live-transcript-log" role="log" aria-live="polite" aria-relevant="additions text"></div>
      </section>
    </section></main>`;

  const button = document.querySelector<HTMLButtonElement>('#interview-button');
  const pauseButton = document.querySelector<HTMLButtonElement>('#pause-button');
  const status = document.querySelector<HTMLDivElement>('#status');
  const transcriptPanel = document.querySelector<HTMLElement>('#live-transcript-panel');
  const transcript = document.querySelector<HTMLElement>('#live-transcript');
  const autosaveNote = document.querySelector<HTMLElement>('#autosave-note');
  if (!button || !pauseButton || !status || !transcriptPanel || !transcript || !autosaveNote) {
    throw new Error('Interview controls not found.');
  }

  pauseButton.addEventListener('click', () => {
    if (!connected || !liveSession) return;

    if (paused) {
      liveSession.mute(false);
      paused = false;
      pauseButton.textContent = 'Pause Interview';
      status.innerHTML = `<span class="live-dot"></span> Connected. Your interviewer is listening.`;
    } else {
      liveSession.interrupt();
      liveSession.mute(true);
      paused = true;
      pauseButton.textContent = 'Resume Interview';
      status.innerHTML = `<strong>Interview paused.</strong> Your microphone is muted. Resume when you're ready.`;
    }
  });

  button.addEventListener('click', async () => {
    // End Interview, or "Try Saving Again" after a failed submit (which retries the same finished interview).
    if ((connected && liveSession) || pendingCompletion) {
      button.disabled = true;
      pauseButton.disabled = true;
      button.textContent = 'Saving Interview';
      status.innerHTML = `<span class="spinner spinner-small" aria-hidden="true"></span> Finishing the transcript and saving your interview...`;

      try {
        if (!pendingCompletion && liveSession) {
          const finalHistory = await waitForTranscriptSettle(liveSession);
          const completedAt = new Date().toISOString();
          pendingCompletion = {
            token,
            transcript: historyToTranscript(finalHistory),
            history_json: JSON.stringify(finalHistory),
            started_at: interviewStartedAt ?? completedAt,
            completed_at: completedAt,
          };
          liveSession.close();
          connected = false;
          paused = false;
          openingGuardActive = false;
        }
        stopAutosave();

        const completion = await postJson<CompletionResponse>('/api/complete', { ...pendingCompletion });

        const saved = completion.valid === true || completion.valid === 'true';
        if (!saved) throw new Error(completion.error || 'The interview could not be saved.');

        pendingCompletion = null;
        autosaveToken = '';
        liveSession = null;
        renderComplete(context);
      } catch (error) {
        console.error(error);
        // Keep a saved copy of the finished interview in case the doctor closes the page instead of retrying.
        void saveProgress();
        status.textContent = error instanceof Error ? error.message : 'Unable to save the interview.';
        button.disabled = false;
        pauseButton.hidden = true;
        button.textContent = 'Try Saving Again';
      }
      return;
    }

    button.disabled = true;
    status.innerHTML = `<span class="spinner spinner-small" aria-hidden="true"></span> Connecting to your interviewer...`;

    try {
      const startResponse = await postJson<StartSessionResponse>('/api/start', { token });
      if (!startResponse.value) {
        throw new Error('The voice session did not return a temporary credential.');
      }

      const agent = new RealtimeAgent({
        name: 'Apex Content Interviewer',
        instructions: renderVoicePrompt({
          doctorName: doctorDisplay,
          practiceName: context.practice_name,
          topicTitle: context.topic_title,
          topicDescription: context.topic_description,
          interviewGuidance: context.interview_guidance,
        }),
      });

      liveSession = new RealtimeSession(agent, {
        model: 'gpt-realtime-2.1',
        config: {
          audio: {
            input: { transcription: { model: 'gpt-4o-mini-transcribe', language: 'en' } },
          },
        },
      });

      liveSession.on('history_updated', (history) => {
        renderLiveTranscript(history, transcriptPanel, transcript);
      });

      liveSession.on('agent_start', () => {
        if (!paused) {
          status.innerHTML = `<span class="spinner spinner-small" aria-hidden="true"></span> Thinking...`;
        }
      });

      liveSession.on('audio_start', () => {
        if (!paused) {
          status.innerHTML = `<span class="speaking-bars" aria-hidden="true"><i></i><i></i><i></i></span> Interviewer speaking...`;
        }
      });

      liveSession.on('audio_stopped', () => {
        if (openingGuardActive && liveSession) {
          liveSession.mute(false);
          openingGuardActive = false;
          pauseButton.disabled = false;
        }
        if (!paused) {
          status.innerHTML = `<span class="live-dot"></span> Connected. Your interviewer is listening.`;
        }
      });

      await liveSession.connect({ apiKey: startResponse.value });

      interviewStartedAt = new Date().toISOString();
      connected = true;
      paused = false;
      openingGuardActive = true;
      liveSession.mute(true);
      button.disabled = false;
      button.textContent = 'End Interview';
      startAutosave(token, autosaveNote);
      pauseButton.hidden = false;
      pauseButton.disabled = true;
      pauseButton.textContent = 'Pause Interview';
      status.innerHTML = `<span class="speaking-bars" aria-hidden="true"><i></i><i></i><i></i></span> Your interviewer is introducing the topic. Your microphone will turn on automatically when the question is finished.`;
      renderLiveTranscript(liveSession.history, transcriptPanel, transcript);

      liveSession.transport.sendEvent({
        type: 'response.create',
      });
    } catch (error) {
      console.error(error);
      status.textContent = error instanceof Error ? error.message : 'Unable to start the interview.';
      button.disabled = false;
      button.textContent = 'Try Again';
      stopAutosave();
      liveSession?.close();
      liveSession = null;
      connected = false;
      paused = false;
      openingGuardActive = false;
      interviewStartedAt = null;
    }
  });
}

async function initializeInterview(): Promise<void> {
  const token = getPathToken('interview');
  if (!token) {
    renderInvalid('No interview token was found in this link.');
    return;
  }

  renderLoading();

  try {
    const context = await postJson<InterviewContext>('/api/validate', { token });
    const isValid = context.valid === true || context.valid === 'true';
    if (!isValid) {
      renderInvalid('This link may have expired or is no longer available.');
      return;
    }
    if (context.practice_covered_by) renderPracticeCoveredNotice(context, token);
    else renderInterview(context, token);
  } catch (error) {
    console.error(error);
    renderInvalid(error instanceof Error ? error.message : 'We were unable to load this interview.');
  }
}

async function initializeReview(): Promise<void> {
  const token = getPathToken('review');
  if (!token) {
    renderInvalid('No review token was found in this link.', 'review');
    return;
  }

  document.title = 'Review Your Article | Apex Dental Partners';
  renderLoading('article review', 'One moment while we load your draft.');
  try {
    const context = await postJson<ReviewContext>('/api/review/validate', { token });
    const isValid = context.valid === true || context.valid === 'true';
    if (!isValid) {
      renderInvalid('This link may have expired or is no longer available.', 'review');
      return;
    }
    renderReview(context, token, 'doctor');
  } catch (error) {
    console.error(error);
    renderInvalid(error instanceof Error ? error.message : 'We were unable to load this article.', 'review');
  }
}

async function initializeMarketingReview(): Promise<void> {
  const token = getPathToken('marketing-review');
  if (!token) {
    renderInvalid('No marketing review token was found in this link.', 'review');
    return;
  }

  document.title = 'Marketing Review | Apex Dental Partners';
  renderLoading('marketing review', 'One moment while we load the final article.');
  try {
    const context = await postJson<ReviewContext>('/api/marketing-review/validate', { token });
    const isValid = context.valid === true || context.valid === 'true';
    if (!isValid) {
      renderInvalid('This link may have expired or is no longer available.', 'review');
      return;
    }
    renderReview(context, token, 'marketing');
  } catch (error) {
    console.error(error);
    renderInvalid(error instanceof Error ? error.message : 'We were unable to load this article.', 'review');
  }
}

if (/^\/admin(?:\/|$)/.test(window.location.pathname)) {
  void import('./admin').then(({ initializeAdmin }) => initializeAdmin());
} else if (/^\/marketing-review\//.test(window.location.pathname)) {
  void initializeMarketingReview();
} else if (/^\/review\//.test(window.location.pathname)) {
  void initializeReview();
} else {
  void initializeInterview();
}
