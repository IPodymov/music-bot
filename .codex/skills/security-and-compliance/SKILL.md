---
name: security-and-compliance
description: Enforce security and content-rights boundaries for the music resolver. Use for every external URL, provider/auth integration, secret, audio source, file download, Telegram audio delivery, rate limit, abuse control, or sensitive logging change.
---

# Security and Compliance

Treat Spotify, Apple Music, Deezer, Tidal, YouTube Music, SoundCloud, and similar services as metadata/catalog providers unless an official API and applicable license explicitly authorize audio access and redistribution.

## Refuse prohibited designs

Do not implement or facilitate:

- DRM bypass, stream ripping, or DRM-protected audio decoding/storage.
- Extraction of protected media URLs or circumvention of authorization, subscriptions, or access controls.
- Credential theft/reuse, undocumented evasion, or techniques that conceal prohibited behavior.

Do not reinterpret a user-supplied streaming link as permission to download or distribute its audio.

## Gate audio delivery

Require every `AudioSource` to carry provenance and an explicit authorization flag:

```ts
type AudioSource = {
  // source identity and provenance fields
  distributionAllowed: boolean;
};
```

Check `distributionAllowed` in the application layer immediately before every file delivery or Telegram `file_id` reuse. Default to denied when rights are absent, unclear, expired, or source-specific conditions are unmet.

## Protect boundaries

- Validate and length-limit all text and URL inputs.
- Allow only required schemes and known provider hosts for provider resolution.
- For any server-side fetch, defend against SSRF on the initial URL and every redirect: resolve DNS, reject loopback/private/link-local/reserved destinations, limit redirects, pin or revalidate destinations, and bound time, bytes, and content type.
- Never turn an arbitrary user URL into an unrestricted server download.
- Apply user/IP/provider rate limits, queue limits, and abuse detection before expensive work.
- Load secrets only through the typed environment/config layer with least privilege and rotation support.
- Redact Telegram bot tokens, provider secrets, OAuth/access tokens, credentials, authorization headers, signed URLs, and sensitive payload fields from logs and errors.

Fail closed with a machine-readable reason. Add tests for authorization denial, URL validation, redirect handling, redaction, and abuse limits.
