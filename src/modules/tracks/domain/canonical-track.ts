export type Artist = {
  id: string;
  name: string;
};

export type Album = {
  id: string;
  title: string;
};

export type TrackSourceIdentity = {
  provider: string;
  providerTrackId: string;
};

export type CanonicalTrack = {
  id: string;
  title: string;
  normalizedTitle: string;
  artists: Artist[];
  album?: Album;
  durationMs?: number;
  isrc?: string;
  sources?: TrackSourceIdentity[];
};
