import manifest from "../works/library-previews/manifest.json";

const posters = import.meta.glob<string>("../works/library-previews/*.webp", { eager: true, query: "?url", import: "default" });
const movies = import.meta.glob<string>("../works/library-previews/*.mp4", { eager: true, query: "?url", import: "default" });
export function libraryMotion(id: string) {
  const entry = manifest[id as keyof typeof manifest];
  const poster = posters[`../works/library-previews/${id}.webp`];
  const movie = movies[`../works/library-previews/${id}.mp4`];
  return entry && poster && movie ? { ...entry, poster, movie } : undefined;
}
