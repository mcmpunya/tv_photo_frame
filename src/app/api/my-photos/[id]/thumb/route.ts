import { NextResponse } from "next/server";
import { readThumb } from "@/lib/my-photo-store";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

export async function GET(
  _req: Request,
  ctx: { params: Promise<{ id: string }> }
) {
  const { id } = await ctx.params;
  const img = await readThumb(id);
  if (!img) {
    return NextResponse.json({ error: "Photo not found" }, { status: 404 });
  }
  return new Response(new Uint8Array(img.data), {
    headers: {
      "Content-Type": img.mime,
      "Content-Length": String(img.data.byteLength),
      "Cache-Control": "public, max-age=86400, immutable",
    },
  });
}
