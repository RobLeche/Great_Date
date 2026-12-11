/** TMDB genre ids (stable) grouped into date-night moods. */
export const GENRES: Record<number, string> = {
  28: "Action",
  12: "Adventure",
  16: "Animation",
  35: "Comedy",
  80: "Crime",
  99: "Documentary",
  18: "Drama",
  10751: "Family",
  14: "Fantasy",
  36: "History",
  27: "Horror",
  10402: "Music",
  9648: "Mystery",
  10749: "Romance",
  878: "Sci-fi",
  53: "Thriller",
  10752: "War",
  37: "Western",
  10770: "TV movie",
};

export interface Mood {
  id: string;
  label: string;
  emoji: string;
  hint: string;
  genres: number[];
}

export const MOODS: Mood[] = [
  { id: "swoon", label: "Swoon", emoji: "💘", hint: "Romance", genres: [10749] },
  { id: "laugh", label: "Laugh together", emoji: "😂", hint: "Comedy", genres: [35] },
  { id: "scary", label: "Hold my hand", emoji: "🫣", hint: "Horror & thrillers", genres: [27, 53] },
  { id: "big", label: "Big-screen spectacle", emoji: "🍿", hint: "Action, adventure, sci-fi", genres: [28, 12, 878, 14] },
  { id: "feelgood", label: "Feel-good", emoji: "🌈", hint: "Animation, family, music", genres: [16, 10751, 10402] },
  { id: "talk", label: "Talk about it after", emoji: "💬", hint: "Drama, mystery, crime", genres: [18, 9648, 80, 36] },
];

/** First-date rule of thumb: skip the heavy stuff. */
export function firstDateNote(genreIds: number[], certification?: string | null) {
  if (certification === "R" && genreIds.includes(27)) return "Maybe not for a first date: R-rated horror is a lot.";
  if (genreIds.includes(10752) || genreIds.includes(99)) return "Better for a cozy night in than a first date.";
  if (genreIds.includes(35) || genreIds.includes(10749)) return "Easy first-date pick: light, and gives you something to talk about.";
  return null;
}
