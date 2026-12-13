import { getIntegrationBearer, integrationResource, parseIntegrationQuery } from "@/lib/integration-contract";
import { readIntegrationPage } from "../_lib/integration-api";

type Context = { params: Promise<{ resource: string }> };

function answer(status: number, body: unknown, requestId?: string, retryAfter?: number): Response {
  const headers = new Headers({ "Cache-Control": "private, no-store", "X-Content-Type-Options": "nosniff" });
  if (requestId) headers.set("X-Request-Id", requestId);
  if (retryAfter) headers.set("Retry-After", String(retryAfter));
  if (status === 401) headers.set("WWW-Authenticate", 'Bearer realm="CalibSys Integrations"');
  return Response.json(body, { status, headers });
}

export async function GET(request: Request, { params }: Context): Promise<Response> {
  const { resource } = await params;
  const type = integrationResource.safeParse(resource);
  if (!type.success) return answer(404, { error: "resource_not_found" });
  const bearer = getIntegrationBearer(request.headers.get("authorization"));
  if (!bearer) return answer(401, { error: "invalid_credentials" });
  const query = parseIntegrationQuery(new URL(request.url).searchParams);
  if (!query) return answer(400, { error: "invalid_query" });

  const result = await readIntegrationPage(bearer, type.data, query).catch(() => null);
  if (!result) return answer(503, { error: "service_unavailable" }, undefined, 5);
  switch (result.status) {
    case 401: return answer(401, { error: "invalid_credentials" });
    case 400: return answer(400, { error: "invalid_query" });
    case 403: return answer(403, { error: "scope_denied", request_id: result.request_id }, result.request_id);
    case 429: return answer(429, { error: "rate_limit_exceeded", request_id: result.request_id }, result.request_id, result.retry_after);
    case 200: return answer(200, {
      items: result.items, next_cursor: result.next_cursor, request_id: result.request_id,
    }, result.request_id);
  }
}
