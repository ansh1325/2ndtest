import { and, desc, eq } from "drizzle-orm";
import { NextRequest, NextResponse } from "next/server";
import { z } from "zod";
import { db } from "@/db";
import { ensureSchemaReady } from "@/db/bootstrap";
import { scanReports, sites } from "@/db/schema";
import { getSessionContext } from "@/lib/auth";
import { assertSameOriginMutation, isValidUuid } from "@/lib/security";
import { appendAuditLedgerEntry } from "@/lib/workspace-service";

const UpdateSiteSchema = z.object({
  name: z.string().trim().min(1).max(120),
});

export async function GET(
  req: NextRequest,
  context: { params: Promise<{ id: string }> },
) {
  const session = await getSessionContext(req);
  if (!session) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }

  const { id } = await context.params;
  if (!isValidUuid(id)) {
    return NextResponse.json({ error: "Site not found" }, { status: 404 });
  }

  await ensureSchemaReady();
  const found = await db
    .select()
    .from(sites)
    .where(and(eq(sites.id, id), eq(sites.workspaceId, session.workspaceId)))
    .limit(1);

  if (!found[0]) {
    return NextResponse.json({ error: "Site not found" }, { status: 404 });
  }

  const reports = await db
    .select()
    .from(scanReports)
    .where(and(eq(scanReports.siteId, id), eq(scanReports.workspaceId, session.workspaceId)))
    .orderBy(desc(scanReports.createdAt))
    .limit(10);

  return NextResponse.json({ site: found[0], reports });
}

export async function PATCH(
  req: NextRequest,
  context: { params: Promise<{ id: string }> },
) {
  const csrf = assertSameOriginMutation(req);
  if (!csrf.ok) {
    return NextResponse.json({ error: csrf.reason }, { status: 403 });
  }

  const session = await getSessionContext(req);
  if (!session) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }

  const { id } = await context.params;
  if (!isValidUuid(id)) {
    return NextResponse.json({ error: "Site not found" }, { status: 404 });
  }

  let body: unknown;
  try {
    body = await req.json();
  } catch {
    return NextResponse.json({ error: "Invalid JSON payload" }, { status: 400 });
  }

  const parsed = UpdateSiteSchema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json({ error: "Valid site name required" }, { status: 400 });
  }

  await ensureSchemaReady();
  const updated = await db
    .update(sites)
    .set({ name: parsed.data.name })
    .where(and(eq(sites.id, id), eq(sites.workspaceId, session.workspaceId)))
    .returning();

  if (!updated[0]) {
    return NextResponse.json({ error: "Site not found" }, { status: 404 });
  }

  return NextResponse.json({ site: updated[0] });
}

export async function DELETE(
  req: NextRequest,
  context: { params: Promise<{ id: string }> },
) {
  const csrf = assertSameOriginMutation(req);
  if (!csrf.ok) {
    return NextResponse.json({ error: csrf.reason }, { status: 403 });
  }

  const session = await getSessionContext(req);
  if (!session) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }

  const { id } = await context.params;
  if (!isValidUuid(id)) {
    return NextResponse.json({ error: "Site not found" }, { status: 404 });
  }

  await ensureSchemaReady();
  const deleted = await db
    .delete(sites)
    .where(and(eq(sites.id, id), eq(sites.workspaceId, session.workspaceId)))
    .returning();

  if (!deleted[0]) {
    return NextResponse.json({ error: "Site not found" }, { status: 404 });
  }

  await appendAuditLedgerEntry(session.workspaceId, "SITE_DELETED", {
    siteId: id,
    hostname: deleted[0].hostname,
  });

  return NextResponse.json({ ok: true });
}
