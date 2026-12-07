export async function onRequestGet({ request }) {
  const requestUrl = new URL(request.url);
  const sourceValue = requestUrl.searchParams.get("url");
  const requestedName = requestUrl.searchParams.get("filename") || "modrinth-file";

  if (!sourceValue) {
    return new Response("Missing download URL", { status: 400 });
  }

  let source;
  try {
    source = new URL(sourceValue);
  } catch {
    return new Response("Invalid download URL", { status: 400 });
  }

  // Only allow Modrinth's official file CDN; this endpoint is not a general proxy.
  if (
    source.protocol !== "https:" ||
    source.hostname !== "cdn.modrinth.com" ||
    !source.pathname.startsWith("/data/")
  ) {
    return new Response("Unsupported download source", { status: 400 });
  }

  try {
    const upstream = await fetch(source.toString(), {
      headers: { "User-Agent": "MARTATOR-LAUNCHER-X3/1.0" },
      redirect: "follow"
    });

    if (!upstream.ok || !upstream.body) {
      return new Response("Modrinth file is unavailable", {
        status: upstream.status || 502
      });
    }

    const safeName = requestedName
      .replace(/[\u0000-\u001f"]/g, "_")
      .replaceAll("/", "_")
      .replaceAll("\\", "_")
      .slice(0, 180) || "modrinth-file";
    const encodedName = encodeURIComponent(safeName);

    const headers = new Headers();
    headers.set("Content-Type", upstream.headers.get("Content-Type") || "application/octet-stream");
    headers.set("Content-Disposition", `attachment; filename="download"; filename*=UTF-8''${encodedName}`);
    headers.set("Cache-Control", "public, max-age=3600");
    const length = upstream.headers.get("Content-Length");
    if (length) headers.set("Content-Length", length);

    return new Response(upstream.body, { status: 200, headers });
  } catch {
    return new Response("Download proxy failed", { status: 502 });
  }
}
