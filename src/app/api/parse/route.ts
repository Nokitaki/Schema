import { NextResponse } from "next/server";
import { parseDbml, parseError } from "@/lib/parse-dbml";
import { MAX_SOURCE_BYTES } from "@/lib/schema";

export const runtime = "nodejs";

export async function POST(request: Request) {
  // Check the actual byte stream as well as Content-Length (which can be absent).
  const reader = request.body?.getReader();
  if (!reader) return NextResponse.json({ error: { message: "A DBML document is required." } }, { status: 400 });
  const chunks: Uint8Array[] = [];
  let size = 0;
  while (true) {
    const { done, value } = await reader.read();
    if (done) break;
    size += value.byteLength;
    if (size > MAX_SOURCE_BYTES) {
      await reader.cancel();
      return NextResponse.json({ error: { message: "Please use a DBML file smaller than 2 MB." } }, { status: 413 });
    }
    chunks.push(value);
  }
  try {
    const source = Buffer.concat(chunks).toString("utf8");
    const schema = parseDbml(source);
    return NextResponse.json({ schema }, { headers: { "Cache-Control": "no-store" } });
  } catch (error) {
    return NextResponse.json({ error: parseError(error) }, { status: 422 });
  }
}
