import mediaUrlService from "../shared/mediaUrlService";

export const getXrdProfileAvatarCandidates = (profile) => {
  const candidates = [
    ...mediaUrlService.resolveAvatarUrls(profile?.avatarUrl, 300),
    ...mediaUrlService.resolveAvatarUrls(profile?.avatar, 300),
    ...(Array.isArray(profile?.avatarFallbackUrls) ? profile.avatarFallbackUrls.flatMap((url) => mediaUrlService.resolveAvatarUrls(url, 300)) : []),
    ...mediaUrlService.resolveAvatarUrls(profile?.avatarId || profile?.avatar_id, 300),
    ...mediaUrlService.resolveAvatarUrls(profile?.avatarMetadata || profile?.avatar_metadata, 300),
    ...mediaUrlService.resolveAvatarUrls(profile?.user_metadata || profile?.userMetadata, 300),
    ...(Array.isArray(profile?.authenticatedAvatarCandidates) ? profile.authenticatedAvatarCandidates : []),
  ];
  return [...new Set(candidates.filter((url) => typeof url === "string" && url.trim()))];
};

export const getXrdPhotoSources = (profile, evidence = [], connections = []) => {
  const sources = [];
  const nativeUrls = getXrdProfileAvatarCandidates(profile);
  if (nativeUrls.length) {
    sources.push({
      id: "xeevia-profile",
      name: "Xeevia",
      handle: profile?.username ? `@${profile.username}` : "Profile image",
      urls: nativeUrls,
      verified: Boolean(profile?.verified),
    });
  }

  evidence.forEach((item) => {
    const type = String(item?.evidence_type || item?.type || "profile").toLowerCase();
    if (!type.includes("profile") && !type.includes("identity")) return;
    const urls = [...new Set([
      ...mediaUrlService.resolveAvatarUrls(item?.metadata, 300),
      ...mediaUrlService.resolveAvatarUrls(item?.raw, 300),
      ...mediaUrlService.resolveAvatarUrls(item?.avatar_url || item?.avatarUrl || item?.profile_image_url || item?.profileImageUrl, 300),
    ].filter((url) => typeof url === "string" && /^https?:\/\//i.test(url)))];
    if (!urls.length) return;
    const name = item.provider || "Connected source";
    sources.push({
      id: item.id || `${name}:${urls[0]}`,
      name,
      handle: item.metadata?.username || item.metadata?.handle || item.title || "Profile image",
      urls,
      verified: Boolean(item.verified),
    });
  });

  connections.forEach((connection) => {
    const urls = mediaUrlService.resolveAvatarUrls(
      connection?.avatarUrl || connection?.avatar_url || connection?.picture,
      300,
    );
    if (!urls.length) return;
    const name = String(connection.provider || "Connected source");
    sources.push({
      id: `connection:${connection.id || name}`,
      name: name.charAt(0).toUpperCase() + name.slice(1),
      handle: connection.platform_user_id || connection.username || "Connected account",
      urls,
      verified: false,
    });
  });

  return [...new Map(sources.map((source) => [`${source.name}:${source.urls[0]}`, source])).values()];
};
