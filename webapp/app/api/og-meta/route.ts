import { NextRequest, NextResponse } from "next/server";

export async function GET(req: NextRequest) {
  const url = req.nextUrl.searchParams.get("url");
  if (!url) return NextResponse.json({ error: "Missing url" }, { status: 400 });

  try {
    new URL(url);
  } catch {
    return NextResponse.json({ error: "Invalid url" }, { status: 400 });
  }

  try {
    const res = await fetch(url, {
      headers: { "User-Agent": "bot" },
      signal: AbortSignal.timeout(5000),
    });
    if (!res.ok) return NextResponse.json({ error: "Upstream error" }, { status: 502 });

    const ct = res.headers.get("content-type") || "";
    if (!ct.includes("text/html")) return NextResponse.json({ title: null, description: null, image: null, siteName: null });

    const html = await res.text();
    const og = (name: string) => {
      const m = html.match(new RegExp(`<meta[^>]+(?:property|name)=["']og:${name}["'][^>]+content=["']([^"']+)["']`, "i"))
        || html.match(new RegExp(`<meta[^>]+content=["']([^"']+)["'][^>]+(?:property|name)=["']og:${name}["']`, "i"));
      return m?.[1] || null;
    };
    const titleTag = html.match(/<title[^>]*>([^<]+)<\/title>/i)?.[1] || null;

    return NextResponse.json({
      title: og("title") || titleTag,
      description: og("description"),
      image: og("image"),
      siteName: og("site_name"),
    }, {
      headers: { "Cache-Control": "public, max-age=3600" },
    });
  } catch {
    return NextResponse.json({ error: "Fetch failed" }, { status: 500 });
  }
}
