# Prompts and version history

This directory is the human-readable, Git-versioned home for the AI prompts:

| File | Used for | Runtime copy |
| --- | --- | --- |
| `voice-interviewer.md` | Live clinician voice interview | Imported by `src/voicePrompt.ts` into the browser app |
| `article-generation-master-prompt.md` | First article draft | Embedded in `n8n/06-generate-article.json` |
| `article-revision-master-prompt.md` | Doctor-requested revisions | Embedded in `n8n/10-revise-article-from-doctor-feedback.json` |
| `local-seo-review-prompt.md` | Automated local SEO review of each first draft, before doctor review (Brenna's "AEO/SEO Page Updates" GPT rules) | Embedded in `n8n/06-generate-article.json` by `node scripts/add-local-seo-review.mjs` |
| `practice-article-prompt.md` | Practice articles for practices whose doctors did not interview: added after the article master prompt, it switches to the practice's voice with no byline or bio and synthesizes the doctors' articles on the topic | Embedded in `n8n/27-create-practice-articles.json` by `node scripts/build-practice-articles.mjs` |
| `marketing-revision-master-prompt.md` | Marketing-requested revisions, returning to marketing without doctor reapproval | Embedded in `n8n/20-revise-article-from-marketing-feedback.json` |

To review a prompt, open its file on GitHub in the `jakedold/apex-content-interviewer` repository. Use GitHub's **History** button on that file to see earlier versions and who changed them. Propose edits through a pull request so the wording and reason can be reviewed before merging to `main`.

For the voice interviewer, edit `voice-interviewer.md`, preserve the `{{PLACEHOLDER}}` names, run `npm run build`, and deploy the app. `src/voicePrompt.ts` supplies the doctor, practice, topic, and guidance at runtime. The prompt file is used directly; there is no separate n8n copy of it.

For article generation or doctor-requested revision, changing the Markdown file alone does **not** change the running n8n workflow. Run `node scripts/sync-n8n-prompts.mjs` to refresh the version-controlled workflow JSON. Practice articles use the article master prompt too, so after changing either `article-generation-master-prompt.md` or `practice-article-prompt.md`, also run `node scripts/build-practice-articles.mjs`. For marketing-requested revision, run `node scripts/build-marketing-revision-workflow.mjs` instead. Then update and test the corresponding live n8n workflow. Keep the Markdown, exported JSON, and live n8n copy synchronized. The confirmed WordPress fields and their limits are documented in [`docs/SHORTCODER.md`](../docs/SHORTCODER.md). Do not include credentials, secure links, patient information, or interview transcripts in Git.
