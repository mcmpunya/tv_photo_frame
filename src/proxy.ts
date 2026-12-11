import { NextResponse, type NextRequest } from "next/server";

/**
 * Diagnostics: log the public host each request arrived on.
 *
 * Requests made directly inside the sandbox (curl, agent-browser) hit
 * localhost:3000 and are ignored. Requests coming through the preview
 * gateway carry a non-local Host header (and usually X-Forwarded-*),
 * which reveals the exact public URL that the TV setup screen needs —
 * without anyone having to read a browser address bar.
 */
export function proxy(req: NextRequest) {
  const host = req.headers.get("host") ?? "";
  const xfHost = req.headers.get("x-forwarded-host") ?? "";
  const isLocal = /^(localhost|127\.0\.0\.1|\[::1\]|0\.0\.0\.0)(:\d+)?$/i.test(
    host
  );
  if (!isLocal || xfHost) {
    console.log(
      `[host-probe] path=${req.nextUrl.pathname} host=${host} ` +
        `x-forwarded-host=${xfHost} ` +
        `x-forwarded-proto=${req.headers.get("x-forwarded-proto") ?? ""}`
    );
  }
  return NextResponse.next();
}

export const config = {
  matcher: ["/((?!_next/static|_next/image|favicon.ico).*)"],
};
