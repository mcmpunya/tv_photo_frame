import { NextResponse } from "next/server";
import { deleteMyPhoto } from "@/lib/my-photo-store";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

export async function DELETE(
  _req: Request,
  ctx: { params: Promise<{ id: string }> }
) {
  const { id } = await ctx.params;
  const removed = await deleteMyPhoto(id);
  if (!removed) {
    return NextResponse.json({ error: "Photo not found" }, { status: 404 });
  }
  return NextResponse.json({ removed: id });
}
