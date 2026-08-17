---
name: track-resolution
description: Build and review the core track resolution and canonical matching domain. Use when classifying URL/text input, resolving provider metadata, matching versions across providers, evolving CanonicalTrack, scoring confidence, or checking audio availability.
---

# Track Resolution

Center resolution on this domain entity:

```ts
type CanonicalTrack = {
  id: string;
  title: string;
  normalizedTitle: string;
  durationMs?: number;
  isrc?: string;
  artists: Artist[];
  album?: Album;
};
```

## Run the pipeline

Keep each stage explicit and independently testable:

```text
Input
-> InputClassifier
-> ProviderResolver
-> ProviderTrackMetadata
-> CanonicalMatcher
-> CanonicalTrack
-> AudioAvailabilityResolver
-> Result
```

Keep provider lookup and audio availability outside the pure matching rules. Preserve source identifiers as `TrackSource` records linked to the canonical track.

## Match conservatively

Rank evidence in this order:

1. Exact normalized ISRC.
2. Existing `(provider, providerTrackId)` link.
3. Normalized primary artists + title + compatible duration.
4. Fuzzy text similarity as fallback only.

Return every decision with:

```ts
type MatchDecision = {
  confidence: number;
  matchMethod: string;
};
```

Define and test confidence thresholds. At low confidence, return an ambiguous/not-found outcome or candidates; never present a guess as exact.

Treat version markers as identity-relevant. Do not automatically merge original, remaster, live, acoustic, remix, radio edit, sped-up, slowed, or instrumental versions. Normalize case, spacing, punctuation, and harmless featuring syntax without erasing version information. Use duration as supporting evidence and reject material mismatches rather than forcing a merge.
