import { NextResponse } from "next/server";
import {
  clearMyPhotos,
  isSupportedMime,
  listMyPhotos,
  saveMyPhoto,
} from "@/lib/my-photo-store";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

const MAX_FILES_PER_REQUEST = 30;

export async function GET() {
  const photos = await listMyPhotos();
  return NextResponse.json(
    { count: photos.length, photos },
    { headers: { "Cache-Control": "no-store" } }
  );
}

export async function POST(req: Request) {
  let form: FormData;
  try {
    form = await req.formData();
  } catch {
    return NextResponse.json(
      { error: "Expected multipart/form-data upload" },
      { status: 400 }
    );
  }

  const files = form.getAll("files").filter((f): f is File => f instanceof File);
  if (files.length === 0) {
    return NextResponse.json({ error: "No files received" }, { status: 400 });
  }
  if (files.length > MAX_FILES_PER_REQUEST) {
    return NextResponse.json(
      { error: `Too many files at once (max ${MAX_FILES_PER_REQUEST})` },
      { status: 400 }
    );
  }

  const added: Awaited<ReturnType<typeof listMyPhotos>> = [];
  const failed: { name: string; reason: string }[] = [];
  for (const file of files) {
    const mime = (file.type || "").toLowerCase();
    if (!isSupportedMime(mime)) {
      failed.push({
        name: file.name || "unnamed",
        reason: `unsupported format (${mime || "unknown"}; use JPG, PNG, WebP, GIF or AVIF)`,
      });
      continue;
    }
    const result = await saveMyPhoto(file);
    if (result.meta) added.push(result.meta);
    else failed.push({ name: file.name || "unnamed", reason: result.error ?? "failed" });
  }

  return NextResponse.json({ added, failed, count: (await listMyPhotos()).length });
}

export async function DELETE(req: Request) {
  const url = new URL(req.url);
  if (url.searchParams.get("all") === "1") {
    const removed = await clearMyPhotos();
    return NextResponse.json({ removed });
  }
  return NextResponse.json(
    { error: "Use ?all=1 to clear, or DELETE /api/my-photos/{id}" },
    { status: 400 }
  );
}
