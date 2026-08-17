import type { TrackRequestResult } from "../../app/track-request-service.js";
import type { HistoryPage } from "../../modules/history/application/history-repository.js";
import type { ProviderName } from "../../shared/types/provider.js";

export const startMessage = [
  "Отправь мне ссылку на трек из Spotify, Apple Music, Deezer, Tidal, YouTube Music или SoundCloud.",
  "",
  "Также можешь написать запрос вида «исполнитель — трек».",
].join("\n");

export const helpMessage = [
  "Пришли ссылку на трек или текстовый запрос «исполнитель — трек».",
  "",
  "/history — последние 10 треков",
  "/help — эта справка",
].join("\n");

const providerLabels: Record<ProviderName, string> = {
  spotify: "Spotify",
  apple_music: "Apple Music",
  deezer: "Deezer",
  tidal: "Tidal",
  youtube_music: "YouTube Music",
  soundcloud: "SoundCloud",
};

export function formatTrackResponse(result: TrackRequestResult): string {
  const artists = result.track.artists.map((artist) => artist.name).join(", ");
  const lines = [`🎵 ${artists} — ${result.track.title}`];
  if (result.track.album) {
    lines.push("", `Альбом: ${result.track.album.title}`);
  }
  lines.push(`Источник: ${providerLabels[result.provider]}`);
  if (!result.audioDelivered) {
    lines.push("", "Аудиофайл для этого трека сейчас недоступен.");
  }
  return lines.join("\n");
}

export function formatHistory(page: HistoryPage): string {
  if (page.items.length === 0) {
    return "История пока пуста.";
  }
  const items = page.items.map((entry, index) => {
    const artists = entry.track.artists.map((artist) => artist.name).join(", ");
    return `${index + 1}. ${artists} — ${entry.track.title}`;
  });
  return ["Последние треки:", "", ...items].join("\n");
}
