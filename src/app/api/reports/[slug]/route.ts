import { eq } from "drizzle-orm";
import { NextRequest, NextResponse } from "next/server";
import { db } from "@/db";
import { ensureSchemaReady } from "@/db/bootstrap";
import { scanReports, workspaces } from "@/db/schema";

export async function GET(
  _req: NextRequest,
  context: { params: Promise<{ slug: string }> },
) {
  const { slug } = await context.params;
  if (!slug || slug.length > 120) {
    return NextResponse.json({ error: "Report not found" }, { status: 404 });
  }

  await ensureSchemaReady();
  const found = await db
    .select()
    .from(scanReports)
    .where(eq(scanReports.slug, slug))
    .limit(1);

  const report = found[0];
  if (!report) {
    return NextResponse.json({ error: "Report not found" }, { status: 404 });
  }

  let whiteLabel = false;
  if (report.workspaceId) {
    const ws = await db
      .select({ whiteLabel: workspaces.whiteLabel })
      .from(workspaces)
      .where(eq(workspaces.id, report.workspaceId))
      .limit(1);
    whiteLabel = Boolean(ws[0]?.whiteLabel);
  }

  return NextResponse.json({ report, whiteLabel });
}
