export async function onRequestGet({ request }) {
  const requestUrl = new URL(request.url);
  const sourceValue = requestUrl.searchParams.get("url");
  const requestedName = requestUrl.searchParams.get("filename") || "modrinth-file";

  if (!sourceValue || sourceValue.length > 2048) {
    return new Response("Missing or invalid download URL", { status: 400 });
  }

  let source;
  try {
    source = new URL(sourceValue);
  } catch {
    return new Response("Invalid download URL", { status: 400 });
  }

  const allowed = url =>
    url.protocol === "https:" &&
    url.hostname === "cdn.modrinth.com" &&
    url.port === "" &&
    url.pathname.startsWith("/data/") &&
    !url.username && !url.password;

  if (!allowed(source)) {
    return new Response("Unsupported download source", { status: 400 });
  }

  try {
    // Follow only a small number of redirects, re-validating every destination.
    // This prevents the endpoint becoming an open proxy/SSRF primitive.
    let upstream;
    for (let hop = 0; hop <= 3; hop++) {
      upstream = await fetch(source.toString(), {
        headers: { "User-Agent": "MARTATOR-LAUNCHER-X3/1.0" },
        redirect: "manual",
        signal: AbortSignal.timeout(15000)
      });

      if (![301, 302, 303, 307, 308].includes(upstream.status)) break;
      const location = upstream.headers.get("Location");
      if (!location || hop === 3) {
        return new Response("Download redirect is unavailable", { status: 502 });
      }
      const next = new URL(location, source);
      if (!allowed(next)) {
        return new Response("Unsupported download redirect", { status: 400 });
      }
      source = next;
    }

    if (!upstream?.ok || !upstream.body) {
      return new Response("Modrinth file is unavailable", {
        status: upstream?.status || 502
      });
    }

    const safeName = requestedName
      .replace(/[\\u0000-\\u001f"]/g, "_")
      .replaceAll("/", "_")
      .replaceAll("\\\\", "_")
      .slice(0, 180) || "modrinth-file";
    const encodedName = encodeURIComponent(safeName);

    const headers = new Headers();
    headers.set("Content-Type", "application/octet-stream");
    headers.set("Content-Disposition", `attachment; filename="download"; filename*=UTF-8''${encodedName}`);
    headers.set("Cache-Control", "public, max-age=3600");
    headers.set("X-Content-Type-Options", "nosniff");
    const length = upstream.headers.get("Content-Length");
    if (length && /^\\d+$/.test(length)) headers.set("Content-Length", length);

    return new Response(upstream.body, { status: 200, headers });
  } catch {
    return new Response("Download proxy failed", { status: 502 });
  }
}
