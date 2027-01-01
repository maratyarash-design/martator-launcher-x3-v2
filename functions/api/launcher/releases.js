const OWNER = "maratyarash-design";
const REPOSITORY = "martator-launcher-x3-client";
const INSTALLER = "MARTATOR_LAUNCHER_X3_Setup.exe";
const CHECKSUM = INSTALLER + ".sha256";

function json(body, status = 200) {
  return new Response(JSON.stringify(body), {
    status,
    headers: { "content-type": "application/json; charset=utf-8", "cache-control": "no-store" }
  });
}

async function github(context, url, accept = "application/vnd.github+json") {
  const token = context.env.GITHUB_RELEASES_TOKEN;
  const headers = {
    Accept: accept,
    "X-GitHub-Api-Version": "2022-11-28",
    "User-Agent": "MARTATOR-Launcher-Updater"
  };
  // Public releases remain readable without a PAT; use one when configured to raise API limits.
  if (token) headers.Authorization = "Bearer " + token;
  return fetch(url, {
    headers,
    signal: AbortSignal.timeout(20000)
  });
}

export async function onRequestGet(context) {
  try {
    const requestedAsset = new URL(context.request.url).searchParams.get("asset");
    const releaseResponse = await github(
      context,
      "https://api.github.com/repos/" + OWNER + "/" + REPOSITORY + "/releases/latest"
    );
    if (!releaseResponse.ok) return json({ error: "Release service unavailable", status: releaseResponse.status }, 502);
    const release = await releaseResponse.json();
    if (release.draft || release.prerelease || !/^v\d+\.\d+\.\d+$/.test(release.tag_name || "")) {
      return json({ error: "No stable launcher release is available" }, 404);
    }
    const assets = Array.isArray(release.assets) ? release.assets : [];
    const installer = assets.find(item => item.name === INSTALLER);
    const checksum = assets.find(item => item.name === CHECKSUM);
    if (!installer || !checksum) return json({ error: "Release is missing installer or SHA-256 file" }, 404);

    if (!requestedAsset) {
      return json({
        version: release.tag_name.replace(/^v/, ""),
        tag: release.tag_name,
        publishedAt: release.published_at || null,
        installer: { name: INSTALLER, size: installer.size, url: "/api/launcher/releases?asset=installer" },
        checksum: { name: CHECKSUM, url: "/api/launcher/releases?asset=checksum" }
      });
    }

    const selected = requestedAsset === "installer" ? installer : requestedAsset === "checksum" ? checksum : null;
    if (!selected) return json({ error: "Invalid asset" }, 400);
    const assetResponse = await github(context, selected.url, "application/octet-stream");
    if (!assetResponse.ok || !assetResponse.body) return json({ error: "Unable to download release asset" }, 502);
    const headers = new Headers({
      "content-type": requestedAsset === "installer" ? "application/vnd.microsoft.portable-executable" : "text/plain; charset=utf-8",
      "content-length": String(selected.size),
      "cache-control": "private, no-store",
      "x-content-type-options": "nosniff"
    });
    return new Response(assetResponse.body, { status: 200, headers });
  } catch (error) {
    return json({ error: error?.message || "Updater error" }, 503);
  }
}
