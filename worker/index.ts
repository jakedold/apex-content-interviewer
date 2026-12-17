import { handleAdminCampaignChecks, handleAdminCampaignFinalCsv, handleAdminCampaignStatusCsv, handleAdminCampaignTemplate, handleAdminCommand, handleAdminOverview, handleAdminPracticeArticles, handleAdminWorkItem } from './admin';

const ROUTES: Readonly<Record<string, string>> = {
  '/api/validate': '/webhook/aac/interview/validate',
  '/api/start': '/webhook/aac/interview/start',
  '/api/complete': '/webhook/aac/interview/complete',
  // Saves the interview so far every 15 seconds and when the page closes (workflow 29), so it is not lost if the
  // doctor closes the page without clicking End Interview.
  '/api/progress': '/webhook/aac/interview/progress',
  '/api/review/validate': '/webhook/aac/review/validate',
  '/api/review/respond': '/webhook/aac/review/respond',
  '/api/marketing-review/validate': '/webhook/aac/marketing-review/validate',
  '/api/marketing-review/respond': '/webhook/aac/marketing-review/respond',
};

function jsonError(message: string, status: number): Response {
  return Response.json({ error: message }, { status });
}

export default {
  async fetch(request: Request, env: Env): Promise<Response> {
    const url = new URL(request.url);

    if (url.pathname === '/api/admin/overview') {
      if (request.method !== 'GET') {
        return new Response(null, { status: 405, headers: { Allow: 'GET' } });
      }
      return handleAdminOverview(request, env);
    }

    const campaignTemplateMatch = url.pathname.match(/^\/api\/admin\/campaigns\/([^/]+)\/template$/);
    if (campaignTemplateMatch) {
      if (request.method !== 'GET') {
        return new Response(null, { status: 405, headers: { Allow: 'GET' } });
      }
      return handleAdminCampaignTemplate(request, env, decodeURIComponent(campaignTemplateMatch[1]));
    }

    const campaignStatusMatch = url.pathname.match(/^\/api\/admin\/campaigns\/([^/]+)\/status\.csv$/);
    if (campaignStatusMatch) {
      if (request.method !== 'GET') {
        return new Response(null, { status: 405, headers: { Allow: 'GET' } });
      }
      return handleAdminCampaignStatusCsv(request, env, decodeURIComponent(campaignStatusMatch[1]));
    }

    const campaignFinalMatch = url.pathname.match(/^\/api\/admin\/campaigns\/([^/]+)\/final\.csv$/);
    if (campaignFinalMatch) {
      if (request.method !== 'GET') {
        return new Response(null, { status: 405, headers: { Allow: 'GET' } });
      }
      return handleAdminCampaignFinalCsv(request, env, decodeURIComponent(campaignFinalMatch[1]));
    }

    const practiceArticlesMatch = url.pathname.match(/^\/api\/admin\/campaigns\/([^/]+)\/practice-articles$/);
    if (practiceArticlesMatch) {
      if (request.method !== 'GET') {
        return new Response(null, { status: 405, headers: { Allow: 'GET' } });
      }
      return handleAdminPracticeArticles(request, env, decodeURIComponent(practiceArticlesMatch[1]));
    }

    const workItemMatch = url.pathname.match(/^\/api\/admin\/work-items\/([^/]+)\/([^/]+)$/);
    if (workItemMatch) {
      if (request.method !== 'GET') {
        return new Response(null, { status: 405, headers: { Allow: 'GET' } });
      }
      return handleAdminWorkItem(
        request,
        env,
        decodeURIComponent(workItemMatch[1]),
        decodeURIComponent(workItemMatch[2]),
        url.searchParams.get('interview_id') ?? '',
      );
    }

    if (url.pathname === '/api/admin/campaign-checks') {
      if (request.method !== 'POST') {
        return new Response(null, { status: 405, headers: { Allow: 'POST' } });
      }
      return handleAdminCampaignChecks(request, env);
    }

    if (url.pathname === '/api/admin/commands') {
      if (request.method !== 'POST') {
        return new Response(null, { status: 405, headers: { Allow: 'POST' } });
      }
      return handleAdminCommand(request, env);
    }

    const upstreamPath = ROUTES[url.pathname];

    if (!upstreamPath) {
      const response = await env.ASSETS.fetch(request);
      const contentType = response.headers.get('content-type') ?? '';
      if (request.method === 'GET' && contentType.includes('text/html')) {
        const headers = new Headers(response.headers);
        headers.set('Cache-Control', 'no-store, max-age=0');
        headers.set('Pragma', 'no-cache');
        headers.set('Expires', '0');
        return new Response(response.body, {
          status: response.status,
          statusText: response.statusText,
          headers,
        });
      }
      return response;
    }

    if (request.method !== 'POST') {
      return new Response(null, {
        status: 405,
        headers: { Allow: 'POST' },
      });
    }

    try {
      const upstreamUrl = new URL(upstreamPath, env.N8N_BASE_URL);
      const headers = new Headers(request.headers);
      headers.delete('host');
      headers.delete('cf-connecting-ip');
      headers.delete('cf-ray');
      headers.delete('x-forwarded-for');

      const response = await fetch(upstreamUrl, {
        method: 'POST',
        headers,
        body: request.body,
        redirect: 'manual',
      });

      return new Response(response.body, {
        status: response.status,
        statusText: response.statusText,
        headers: response.headers,
      });
    } catch (error) {
      console.error(JSON.stringify({
        event: 'n8n_proxy_failed',
        path: url.pathname,
        error: error instanceof Error ? error.message : String(error),
      }));
      return jsonError('The interview service is temporarily unavailable.', 502);
    }
  },
} satisfies ExportedHandler<Env>;
