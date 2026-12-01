import assert from 'node:assert/strict';
import fs from 'node:fs';
import { test } from 'node:test';

const workflow = JSON.parse(fs.readFileSync(new URL('../n8n/15-publish-approved-article-to-wordpress.json', import.meta.url), 'utf8'));
const source = workflow.nodes.find((node) => node.name === 'Prepare WordPress Publication').parameters.jsCode;
const prepare = new Function('$json', source);
const row = (config) => ({
  article_id: 'article_test',
  practice_id: 'practice_test_001',
  publisher_type: 'WORDPRESS',
  publisher_config_reference: JSON.stringify(config),
  website_domain: 'https://public-dental.test',
  featured_image_source_url: 'https://apexparent.hostmanpowered.com/wp-content/uploads/test-featured.jpg',
  featured_image_alt_text: 'A dental team discussing care',
  doctor_name: 'Dr. Test',
  practice_name: 'Test Dental',
  publication_package_json: JSON.stringify({
    metadata: { h1: 'Test article', slug: 'test-article', meta_description: 'Test summary' },
    article_html: '<h1>Test article</h1><p>Schedule at {{APPOINTMENT_URL}}</p>',
  }),
});

test('WordPress API uses explicit editing-site URL, while links use the public site', () => {
  const result = prepare(row({ credential_name: 'Wordpress account', wordpress_base_url: 'https://apexparent.hostmanpowered.com/test001/' }))[0].json;
  assert.equal(result.wordpress_api_url, 'https://apexparent.hostmanpowered.com/test001/wp-json/wp/v2');
  assert.match(result.content, /https:\/\/public-dental\.test/);
  assert.doesNotMatch(result.wordpress_api_url, /public-dental/);
});

test('automatic publication rejects an unverified practice even with a WordPress URL', () => {
  const candidate = row({ credential_name: 'Wordpress account', wordpress_base_url: 'https://apexparent.hostmanpowered.com/test001/' });
  candidate.practice_id = 'practice_other';
  assert.throws(() => prepare(candidate), /VERIFIED practice-to-WordPress mapping/);
});

test('publication fails closed without a separate WordPress subsite URL', () => {
  assert.throws(() => prepare(row({ credential_name: 'Wordpress account' })), /WordPress multisite subsite base URL/);
});

const verifiedConfig = { credential_name: 'Wordpress account', wordpress_base_url: 'https://apexparent.hostmanpowered.com/test001/' };

test('a campaign topic WordPress slug overrides the writer-recommended slug', () => {
  const candidate = { ...row(verifiedConfig), topic_wordpress_slug: 'why-brushing-before-bed-matters' };
  const result = prepare(candidate)[0].json;
  assert.equal(result.slug, 'why-brushing-before-bed-matters');
  assert.equal(result.wordpress_body.slug, 'why-brushing-before-bed-matters');
  assert.equal(result.article_slug_base, 'why-brushing-before-bed-matters');
  assert.match(result.article_slug_collision, /^why-brushing-before-bed-matters-article-/);
});

test('without a topic slug the writer-recommended slug is still used', () => {
  const result = prepare(row(verifiedConfig))[0].json;
  assert.equal(result.slug, 'test-article');
});

test('an invalid topic slug fails closed instead of publishing an unexpected URL', () => {
  assert.throws(() => prepare({ ...row(verifiedConfig), topic_wordpress_slug: 'Bad Slug!' }), /WordPress URL slug/);
});

test('the publisher loads the topic slug from the campaign topic', () => {
  const query = workflow.nodes.find((node) => node.name === 'Load Approved WordPress Article').parameters.query
    ?? workflow.nodes.find((node) => node.name === 'Load Approved WordPress Article').parameters.sqlQuery;
  assert.match(query, /COALESCE\(NULLIF\(own\.wordpress_slug, ''\), JSON_VALUE\(TO_JSON_STRING\(t\), '\$\.wordpress_slug'\)\) AS topic_wordpress_slug/);
  // A saved interview drafted later uses its own slug and hero image, set in the dashboard.
  assert.match(query, /event_type = 'interview\.publishing_override_set'/);
  assert.match(query, /COALESCE\(NULLIF\(own\.featured_image_source_url, ''\), t\.featured_image_source_url\) AS featured_image_source_url/);
});

test('the doctor bio sits in the left sidebar directly under the FAQ, not below the article', () => {
  const layoutSource = workflow.nodes.find((node) => node.name === 'Set Featured Image and Prepare Post').parameters.jsCode;
  const candidate = row(verifiedConfig);
  candidate.photo_source_url = 'https://public-dental.test/doctor.jpg';
  candidate.profile_url = 'https://public-dental.test/about';
  candidate.publication_package_json = JSON.stringify({
    metadata: { h1: 'Test article', slug: 'test-article', meta_description: 'Test summary' },
    author_bio: 'Dr. Test is a placeholder dentist used only in this automated layout test.',
    article_html: '<h1>Test article</h1><p>Body</p><section class="aac-article-faq"><h2>FAQ</h2><p>Answer</p></section><p>Schedule at {{APPOINTMENT_URL}}</p>',
  });
  const prepared = prepare(candidate)[0].json;
  const $ = () => ({ first: () => ({ json: prepared }) });
  const content = new Function('$json', '$', layoutSource)({ id: 7, source_url: 'https://apexparent.hostmanpowered.com/wp-content/uploads/test.jpg' }, $)[0].json.content;
  const sidebar = content.match(/<aside class="aac-article-sidebar"[\s\S]*<\/aside>/)?.[0] || '';
  assert.ok(sidebar.indexOf('aac-article-faq') > -1 && sidebar.indexOf('aac-author-bio-card') > sidebar.indexOf('aac-article-faq'));
  assert.equal(content.match(/About Dr\. Test/g).length, 1);
  assert.ok(content.trim().endsWith('</aside></div>'));
  assert.match(sidebar, /View full bio/);
  assert.match(sidebar, /href="https:\/\/public-dental\.test\/contact-us\/" target="_blank" rel="noopener">Book appointment/);
  assert.match(content, /\.aac-article-sidebar\{grid-column:1!important/);
});

const layoutSource = workflow.nodes.find((node) => node.name === 'Set Featured Image and Prepare Post').parameters.jsCode;
const chooseSource = workflow.nodes.find((node) => node.name === 'Choose WordPress Create or Update').parameters.jsCode;
const faqList = [
  ['Why do my gums bleed when I brush?', 'Plaque buildup is the most common cause.'],
  ['How do I stop bleeding gums?', 'Brush gently twice a day.'],
  ['Is bleeding normal?', 'It is common but not normal.'],
  ['Can [sc name="practice_name"][/sc] help?', 'Yes, our team can check your gums.'],
];
const publishLayout = (faqHtml, extra = {}) => {
  const candidate = { ...row(verifiedConfig), photo_source_url: 'https://public-dental.test/doctor.jpg', wordpress_publish_date: '2026-10-16', ...extra };
  candidate.publication_package_json = JSON.stringify({
    metadata: { h1: 'Why Do My Gums Bleed When I Brush My Teeth?', slug: 'test-article', meta_description: 'Test summary' },
    author_bio: 'Dr. Test is a placeholder dentist used only in this automated layout test.',
    article_html: '<h1>Why Do My Gums Bleed When I Brush My Teeth?</h1>\n<p><strong>By Dr. Test, DDS</strong></p>\n<h2>Why Do Gums Bleed?</h2><p>See the <a href="https://www.ada.org/">ADA</a>.</p>' + faqHtml + '<p>Closing call to action at {{APPOINTMENT_URL}}</p>',
  });
  const prepared = prepare(candidate)[0].json;
  const chosen = new Function('$input', '$', chooseSource)({ all: () => [] }, () => ({ first: () => ({ json: prepared }) }))[0].json;
  return new Function('$json', '$', layoutSource)({ id: 7, source_url: 'https://apexparent.hostmanpowered.com/wp-content/uploads/test.jpg' }, () => ({ first: () => ({ json: chosen }) }))[0].json.content;
};
const faqMarkup = (items) => items.map(([question, answer]) => '<h3>' + question + '</h3><p>' + answer + '</p>').join('');

test('the dark title banner shows the title, byline, and date with a round featured image', () => {
  const content = publishLayout('<section class="aac-article-faq"><h2>Frequently Asked Questions</h2>' + faqMarkup(faqList) + '</section>');
  const hero = content.match(/<div class="aac-article-hero"[\s\S]*?<\/div><\/div><\/div>/)?.[0] || '';
  assert.match(hero, /background-color:var\(--e-global-color-secondary, #231f20\)/);
  assert.match(hero, /<h1 class="aac-article-title"[^>]*>Why Do My Gums Bleed When I Brush My Teeth\?<\/h1>/);
  assert.match(hero, /class="aac-article-byline"[^>]*>By Dr\. Test, DDS</);
  assert.match(hero, /class="aac-article-date"[^>]*>October 16, 2026</);
  assert.match(hero, /border-radius:50%/);
  assert.equal(content.match(/By Dr\. Test, DDS/g).length, 1);
  assert.match(content, /h1\.entry-title:not\(\.aac-article-title\)[^{]*\{display:none!important\}/);
});

test('FAQ 1 becomes the answer box and FAQs 2 to 4 become collapsible sidebar questions', () => {
  const content = publishLayout('<section class="aac-article-faq"><h2>Frequently Asked Questions</h2>' + faqMarkup(faqList) + '</section>');
  const main = content.match(/<div class="aac-article-main"[\s\S]*?(?=<aside)/)?.[0] || '';
  const sidebar = content.match(/<aside class="aac-article-sidebar"[\s\S]*<\/aside>/)?.[0] || '';
  assert.match(main, /^<div class="aac-article-main"[^>]*><section class="aac-featured-answer"[^>]*><h2[^>]*>Why do my gums bleed when I brush\?<\/h2>/);
  assert.equal((sidebar.match(/<details class="aac-faq-item"/g) || []).length, 3);
  assert.ok(sidebar.indexOf('aac-article-faq-box') < sidebar.indexOf('aac-author-bio-card'));
  assert.match(sidebar, /<summary[^>]*>Can \[hh_short name="practice_name"\] help\?<\/summary>/);
  assert.doesNotMatch(main, /Frequently Asked Questions/);
});

test('every article link opens in a new tab', () => {
  const content = publishLayout('');
  assert.match(content, /<a href="https:\/\/www\.ada\.org\/" target="_blank" rel="noopener">ADA<\/a>/);
  const links = content.match(/<a\b[^>]*\bhref=[^>]*>/g) || [];
  assert.ok(links.length >= 2);
  for (const link of links) assert.match(link, /target="_blank"/);
});

test('an older article with an FAQ heading but no FAQ wrapper is still formatted, and its closing text stays in the article', () => {
  const content = publishLayout('<h2>Frequently Asked Questions</h2>' + faqMarkup(faqList));
  const main = content.match(/<div class="aac-article-main"[\s\S]*?(?=<aside)/)?.[0] || '';
  assert.match(main, /aac-featured-answer/);
  assert.match(main, /Closing call to action at https:\/\/public-dental\.test/);
  assert.equal((content.match(/<details class="aac-faq-item"/g) || []).length, 3);
});

test('updating an existing post keeps its original date in the banner', () => {
  const content = publishLayout('', { wordpress_publish_date: '' });
  assert.match(content, /class="aac-article-date"/);
  const chosen = new Function('$input', '$', chooseSource)(
    { all: () => [{ json: { id: 55, slug: 'test-article-article-article-test', date: '2026-09-01T12:00:00' } }] },
    () => ({ first: () => ({ json: { ...prepare(row(verifiedConfig))[0].json } }) }),
  )[0].json;
  assert.equal(chosen.existing_post_date, '2026-09-01T12:00:00');
});

test('the article writers are told to produce the 4-item FAQ block the publisher formats', () => {
  const generation = JSON.parse(fs.readFileSync(new URL('../n8n/06-generate-article.json', import.meta.url), 'utf8'))
    .nodes.find((node) => node.name === 'Prepare Article Generation Request').parameters.jsCode;
  assert.match(generation, /EXACTLY 4 items/);
  assert.match(generation, /<section class=\\"aac-article-faq\\">/);
  for (const file of ['10-revise-article-from-doctor-feedback.json', '20-revise-article-from-marketing-feedback.json']) {
    const source = fs.readFileSync(new URL('../n8n/' + file, import.meta.url), 'utf8');
    assert.match(source, /exactly 4/);
  }
});

test('a re-send updates the article\'s existing WordPress post, never a new one, even if its slug changed in WordPress', () => {
  const context = { ...prepare(row(verifiedConfig))[0].json, prior_wordpress_post_id: '55', prior_wordpress_url: 'https://apexparent.hostmanpowered.com/test001/blog/test-article/' };
  const choose = (posts) => new Function('$input', '$', chooseSource)({ all: () => posts.map((json) => ({ json })) }, () => ({ first: () => ({ json: context }) }))[0].json;
  const found = choose([{ id: 55, slug: 'test-article', date: '2026-09-01T12:00:00' }]);
  assert.equal(found.existing_post_id, '55');
  assert.match(found.wordpress_publish_url, /\/posts\/55$/);
  assert.equal(found.wordpress_body.slug, 'test-article');
  const renamed = choose([]);
  assert.equal(renamed.existing_post_id, '55');
  assert.match(renamed.wordpress_publish_url, /\/posts\/55$/);
  assert.equal('slug' in renamed.wordpress_body, false, 'keeps whatever web address the post has in WordPress');
});

test('the blog uses the practice site\'s own Elementor global colors, with the standard colors only as a fallback', () => {
  const content = publishLayout('<section class="aac-article-faq"><h2>Frequently Asked Questions</h2>' + faqMarkup(faqList) + '</section>', {
    photo_source_url: 'https://public-dental.test/doctor.jpg', profile_url: 'https://public-dental.test/about' });
  assert.match(content, /class="aac-featured-answer"[^>]*border-top:3px solid var\(--e-global-color-primary, #ad0052\)/);
  assert.match(content, /aac-author-bio-book"[^>]*background-color:var\(--e-global-color-primary, #ad0052\)/);
  assert.match(content, /aac-author-bio-profile"[^>]*background-color:var\(--e-global-color-text, #231f20\)/);
  assert.doesNotMatch(content.replace(/var\(--e-global-color-[a-z]+, #[0-9a-f]{6}\)/gi, ''), /#ad0052|#231f20/i, 'no fixed practice colors outside a fallback');
});

test('an older article whose FAQ uses collapsible <details> items still gets the answer box and sidebar questions', () => {
  const details = faqList.map(([question, answer]) => '<details><summary><strong>' + question + '</strong></summary><p>' + answer + '</p></details>').join('');
  const content = publishLayout('<h2>Frequently Asked Questions</h2>' + details);
  const main = content.match(/<div class="aac-article-main"[\s\S]*?(?=<aside)/)?.[0] || '';
  assert.match(main, /^<div class="aac-article-main"[^>]*><section class="aac-featured-answer"[^>]*><h2[^>]*>Why do my gums bleed when I brush\?<\/h2>/);
  assert.equal((content.match(/<details class="aac-faq-item"/g) || []).length, 3);
  assert.match(main, /Closing call to action at https:\/\/public-dental\.test/, 'the closing call to action after the FAQ stays in the article');
  assert.doesNotMatch(main, /Frequently Asked Questions/);
});

test('"Book appointment" opens the site\'s NexHealth scheduling pop-up when the site has one', () => {
  const candidate = { ...row(verifiedConfig), photo_source_url: 'https://public-dental.test/doctor.jpg', wordpress_publish_date: '2026-10-16' };
  candidate.publication_package_json = JSON.stringify({
    metadata: { h1: 'Test article', slug: 'test-article', meta_description: 'Test summary' },
    author_bio: 'Dr. Test is a placeholder dentist used only in this automated layout test.',
    article_html: '<h1>Test article</h1><p>Body</p><p>Schedule at {{APPOINTMENT_URL}}</p>',
  });
  const prepared = prepare(candidate)[0].json;
  const chosen = new Function('$input', '$', chooseSource)({ all: () => [] }, () => ({ first: () => ({ json: prepared }) }))[0].json;
  // btoa and Buffer are passed as undefined because n8n Code steps do not provide them ("btoa is not defined").
  const run = (popups) => new Function('$json', '$', 'btoa', 'Buffer', layoutSource)(
    { id: 7, source_url: 'https://apexparent.hostmanpowered.com/wp-content/uploads/test.jpg' },
    (name) => name === 'Find Scheduling Popup'
      ? { all: () => popups.map((json) => ({ json })) }
      : { first: () => ({ json: chosen }) },
    undefined,
    undefined,
  )[0].json.content;
  const withPopup = run([{ id: 9100, title: { rendered: 'Other popup' }, status: 'publish' }, { id: 7500, title: { rendered: 'NexHealth' }, status: 'publish' }]);
  const book = withPopup.match(/<a class="aac-author-bio-button aac-author-bio-book"[^>]*>/)[0];
  const settings = decodeURIComponent(book.match(/settings%3D([^"]+)"/)[1]);
  assert.deepEqual(JSON.parse(Buffer.from(settings, 'base64').toString()), { id: '7500', toggle: false });
  for (const id of [7, 75, 7500, 123456]) {
    const other = run([{ id, title: { rendered: 'NexHealth' }, status: 'publish' }]).match(/<a class="aac-author-bio-button aac-author-bio-book"[^>]*>/)[0];
    assert.equal(decodeURIComponent(other.match(/settings%3D([^"]+)"/)[1]), Buffer.from(JSON.stringify({ id: String(id), toggle: false })).toString('base64'));
  }
  assert.match(book, /href="#elementor-action%3Aaction%3Dpopup%3Aopen%26settings%3D/);
  assert.doesNotMatch(book, /target="_blank"/, 'the pop-up opens on the page');
  // No NexHealth popup, or the lookup failed: the button goes to the practice's Contact Us page.
  for (const popups of [[], [{ error: 'rest_no_route' }]]) {
    assert.match(run(popups), /<a class="aac-author-bio-button aac-author-bio-book"[^>]*href="https:\/\/public-dental\.test\/contact-us\/" target="_blank"/);
  }
  // The article's own closing call to action keeps the practice website link.
  assert.match(withPopup, /Schedule at https:\/\/public-dental\.test</);
  const lookup = workflow.nodes.find((node) => node.name === 'Find Scheduling Popup');
  assert.equal(lookup.onError, 'continueRegularOutput');
  assert.match(lookup.parameters.url, /\/elementor_library\?search=NexHealth/);
  assert.equal(workflow.connections['Choose WordPress Create or Update'].main[0][0].node, 'Find Scheduling Popup');
  assert.equal(workflow.connections['Find Scheduling Popup'].main[0][0].node, 'Find Blog Category');
  assert.equal(workflow.connections['Find Blog Category'].main[0][0].node, 'Download Featured Image');
});

test('the article writers follow the FAQ rules: on-topic, plain search terms, brief answers that show the value of a dentist', () => {
  const generation = JSON.parse(fs.readFileSync(new URL('../n8n/06-generate-article.json', import.meta.url), 'utf8'))
    .nodes.find((node) => node.name === 'Prepare Article Generation Request').parameters.jsCode;
  assert.match(generation, /Every question must be about this article's topic/);
  assert.match(generation, /plain, everyday words and common search terms/);
  assert.match(generation, /Can my dentist tell if I have sleep apnea\?/);
  assert.match(generation, /show the value of seeing a dentist/);
  for (const file of ['10-revise-article-from-doctor-feedback.json', '20-revise-article-from-marketing-feedback.json']) {
    const source = fs.readFileSync(new URL('../n8n/' + file, import.meta.url), 'utf8');
    assert.match(source, /plain, everyday words patients would search for/, file);
    assert.match(source, /show the value of seeing a dentist/, file);
  }
  const review = JSON.parse(fs.readFileSync(new URL('../n8n/06-generate-article.json', import.meta.url), 'utf8'))
    .nodes.find((node) => node.name === 'Prepare Local SEO Review').parameters.jsCode;
  assert.match(review, /plain, everyday words and common search terms/);
});

test('no n8n Code step uses btoa, atob, or Buffer, which n8n does not provide', () => {
  for (const file of fs.readdirSync(new URL('../n8n/', import.meta.url)).filter((name) => name.endsWith('.json'))) {
    const exported = JSON.parse(fs.readFileSync(new URL(`../n8n/${file}`, import.meta.url), 'utf8'));
    for (const step of exported.nodes || []) {
      if (step.type !== 'n8n-nodes-base.code') continue;
      assert.doesNotMatch(step.parameters.jsCode || '', /\b(btoa|atob|Buffer)\s*[.(]/, `${file}: ${step.name}`);
    }
  }
});

test('n8n Code steps in use do not depend on the URL class, which n8n does not provide', () => {
  // The 01-* exports are inactive earlier launchers, replaced by workflow 24.
  for (const file of fs.readdirSync(new URL('../n8n/', import.meta.url)).filter((name) => name.endsWith('.json') && !name.startsWith('01-'))) {
    const exported = JSON.parse(fs.readFileSync(new URL(`../n8n/${file}`, import.meta.url), 'utf8'));
    for (const step of exported.nodes || []) {
      if (step.type !== 'n8n-nodes-base.code') continue;
      assert.doesNotMatch(step.parameters.jsCode || '', /\bnew URL\s*\(|\bURLSearchParams\b/, `${file}: ${step.name}`);
    }
  }
});

test('Brenna\'s publishing rules: Headless Hostman shortcodes only, and the bio heading reads "About Dr. [Full Name]"', () => {
  for (const file of ['article-generation-master-prompt.md', 'article-revision-master-prompt.md', 'marketing-revision-master-prompt.md', 'local-seo-review-prompt.md']) {
    const prompt = fs.readFileSync(new URL(`../prompts/${file}`, import.meta.url), 'utf8');
    // The older format may only be named as something never to use.
    for (const use of prompt.match(/\[sc name="[a-z_]+"\]/g) || []) assert.fail(`${file} still uses ${use}`);
    assert.doesNotMatch(prompt, /practice_address|practice_email|"practice_city"/, `${file}: only the three verified fields`);
  }
  const generation = fs.readFileSync(new URL('../prompts/article-generation-master-prompt.md', import.meta.url), 'utf8');
  assert.match(generation, /about 35 to 55 words/);
  assert.match(generation, /sentence case/);
  assert.match(generation, /about 5 to 9 words/);
  assert.match(generation, /at most one H2 heading and at most one FAQ/);
  const localSeo = fs.readFileSync(new URL('../prompts/local-seo-review-prompt.md', import.meta.url), 'utf8');
  assert.match(localSeo, /at most ONE H2/);
  assert.match(localSeo, /at most ONE FAQ/);
  for (const file of ['06-generate-article.json', '10-revise-article-from-doctor-feedback.json', '20-revise-article-from-marketing-feedback.json', '15-publish-approved-article-to-wordpress.json']) {
    const text = fs.readFileSync(new URL(`../n8n/${file}`, import.meta.url), 'utf8');
    assert.doesNotMatch(text, /\[sc name=\\"practice_[a-z_]+\\"\]\[\/sc\]`/, `${file} still tells the writer to use the older format`);
  }
  // Older articles are converted when they are published or re-sent.
  const prepare = workflow.nodes.find((node) => node.name === 'Prepare WordPress Publication').parameters.jsCode;
  assert.match(prepare, /'\{\{PRACTICE_NAME\}\}': '\[hh_short name="practice_name"\]'/);
  const convert = prepare.match(/html = html\.replace\((\/\\\[sc[\s\S]*?\/gi), \(match, field\)/);
  assert.ok(convert, 'the publisher converts older shortcodes');
  const pattern = new Function(`return ${convert[1]};`)();
  assert.equal('Call [sc name="practice_phone_number"][/sc] at [sc name="practice_name"][/sc]'.replace(pattern, (match, field) => `[hh_short name="${field.toLowerCase()}"]`),
    'Call [hh_short name="practice_phone_number"] at [hh_short name="practice_name"]');
  const layout = workflow.nodes.find((node) => node.name === 'Set Featured Image and Prepare Post').parameters.jsCode;
  assert.match(layout, /\.replace\(\/<h2>\\s\*About\\s\+\(\?!Dr\\\.\?\\s\|the author\)\/i, '<h2>About Dr\. '\)/);
  const parse = JSON.parse(fs.readFileSync(new URL('../n8n/06-generate-article.json', import.meta.url), 'utf8')).nodes.find((node) => node.name === 'Validate and Parse Article Package').parameters.jsCode;
  assert.match(parse, /const bioHeadingName = \/\^dr\\\.\?\\s\/i\.test\(authorName\) \? authorName : 'Dr\. ' \+ authorName;/);
});

test('every article goes in the site\'s Blog category, and the Yoast SEO fields are sent and checked', () => {
  const lookup = workflow.nodes.find((node) => node.name === 'Find Blog Category');
  assert.equal(lookup.onError, 'continueRegularOutput');
  assert.match(lookup.parameters.url, /\/categories\?slug=blog/);
  const layoutCode = workflow.nodes.find((node) => node.name === 'Set Featured Image and Prepare Post').parameters.jsCode;
  const context = { wordpress_body: { title: 'T', status: 'publish' }, content: '' };
  const run = (categories) => new Function('$json', '$', layoutCode)({ id: 7, source_url: 'https://apexparent.hostmanpowered.com/wp-content/uploads/a.jpg' },
    (name) => name === 'Find Blog Category' ? { all: () => categories.map((json) => ({ json })) }
      : name === 'Find Scheduling Popup' ? { all: () => [] } : { first: () => ({ json: context }) })[0].json;
  assert.deepEqual(run([{ id: 31, slug: 'blog', name: 'Blog' }]).wordpress_body.categories, [31]);
  assert.equal(run([{ code: 'rest_forbidden' }]).wordpress_body.categories, undefined, 'left as before when the lookup fails');

  const prepare = workflow.nodes.find((node) => node.name === 'Prepare WordPress Publication').parameters.jsCode;
  for (const key of ['_yoast_wpseo_title', '_yoast_wpseo_metadesc', '_yoast_wpseo_focuskw', "'_yoast_wpseo_opengraph-title'", "'_yoast_wpseo_twitter-description'"]) assert.ok(prepare.includes(key), key);
  assert.match(prepare, /status: 'publish', meta: yoastMeta,/);
  assert.match(prepare, /seoTitle \+ ' %%sep%% %%sitename%%'/);

  const validateCode = workflow.nodes.find((node) => node.name === 'Validate WordPress Publication').parameters.jsCode;
  const validate = (response) => new Function('$json', '$', validateCode)({ id: 5, status: 'publish', link: 'https://x.test/blog/a/', featured_media: 9, categories: [31], ...response },
    (name) => ({ first: () => ({ json: name === 'Set Featured Image and Prepare Post'
      ? { expected_meta_description: 'Why gums bleed & what helps.', blog_category_id: '31' } : { article_id: 'a1', current_version: 1 } }) }))[0].json;
  assert.equal(validate({ yoast_head_json: { description: 'Why gums bleed &amp; what helps.' } }).yoast_saved, 'true');
  assert.equal(validate({ yoast_head_json: { description: 'Something else' } }).yoast_saved, 'false');
  assert.equal(validate({}).yoast_saved, 'unknown');
  assert.equal(validate({}).blog_category, 'true');
  const record = workflow.nodes.find((node) => node.name === 'Record Successful Publication').parameters;
  assert.match(record.sqlQuery, /@yoast_saved AS yoast_saved, @blog_category AS blog_category/);

  for (const file of ['06-generate-article.json', '10-revise-article-from-doctor-feedback.json', '20-revise-article-from-marketing-feedback.json']) {
    const text = fs.readFileSync(new URL(`../n8n/${file}`, import.meta.url), 'utf8');
    assert.match(text, /'focus_keyphrase', 'word_count'\]/, `${file}: the writer returns a focus keyphrase`);
  }
});

test('one type scale and spacing for every article, whatever the site theme sets (phones slightly smaller)', () => {
  const layoutCode = workflow.nodes.find((node) => node.name === 'Set Featured Image and Prepare Post').parameters.jsCode;
  assert.match(layoutCode, /\.aac-article-main p,\.aac-article-main li\{font-size:1\.0625rem!important;line-height:1\.7!important\}/);
  assert.match(layoutCode, /\.aac-article-main h2\{font-size:1\.625rem!important;line-height:1\.3!important;margin:2\.25rem 0 0\.75rem!important\}/);
  assert.match(layoutCode, /\.aac-article-main h3\{font-size:1\.25rem!important/);
  assert.match(layoutCode, /@media\(max-width:767px\)\{\.aac-article-main p,\.aac-article-main li\{font-size:1rem!important/);
  assert.match(layoutCode, /@media\(max-width:400px\)/);
  assert.doesNotMatch(layoutCode.match(/One type scale[\s\S]*?\.aac-faq-item summary\{list-style:none\}/)[0], /font-family/, 'each site keeps its own font');
});

test('after a practice moves to another WordPress site, a re-send creates a new post there instead of reusing the old post number', () => {
  const base = prepare(row(verifiedConfig))[0].json; // publishes to apexparent.hostmanpowered.com/test001
  const choose = (priorUrl, posts = []) => new Function('$input', '$', chooseSource)({ all: () => posts.map((json) => ({ json })) },
    () => ({ first: () => ({ json: { ...base, prior_wordpress_post_id: '55', prior_wordpress_url: priorUrl } }) }))[0].json;
  const moved = choose('https://apexparent.hostmanpowered.com/dfw-22/blog/test-article/');
  assert.equal(moved.existing_post_id, null, 'post 55 belongs to the old site');
  assert.match(moved.wordpress_publish_url, /\/test001\/wp-json\/wp\/v2\/posts$/);
  // A site whose path only starts the same way is still a different site.
  assert.equal(choose('https://apexparent.hostmanpowered.com/test0012/blog/test-article/').existing_post_id, null);
  // Same site: the recorded post is updated, as before.
  assert.equal(choose('https://apexparent.hostmanpowered.com/test001/blog/test-article/').existing_post_id, '55');
});
