import type { Stage, Vibe } from "../lib/types";

export interface DateIdea {
  id: string;
  title: string;
  blurb: string;
  emoji: string;
  budget: number;
  stage: Stage;
  vibes: Vibe[];
  notes: string;
  firstDateSafe?: boolean;
  tags: string[];
}

export const DATE_IDEAS: DateIdea[] = [
  {
    id: "free-first",
    title: "The $0 first date",
    blurb: "A walk somewhere pretty, a free gallery, and a cheap coffee if it's clicking.",
    emoji: "🚶",
    budget: 20,
    stage: "first-date",
    vibes: ["low-key", "creative"],
    notes: "keep it free, art, nature",
    firstDateSafe: true,
    tags: ["Under $25", "First Date Safe"],
  },
  {
    id: "beach-sunset",
    title: "Beach + wine at sunset",
    blurb: "Dinner near the water, golden hour on the sand, then a wine bar to warm up.",
    emoji: "🌅",
    budget: 150,
    stage: "married",
    vibes: ["romantic"],
    notes: "ocean, sunset, wine, seafood",
    tags: ["Sunset", "Romantic"],
  },
  {
    id: "anniversary-splurge",
    title: "Anniversary splurge",
    blurb: "Cocktails somewhere dressed-up, a proper special-occasion dinner, and a view to end on.",
    emoji: "🥂",
    budget: 350,
    stage: "anniversary",
    vibes: ["fancy", "romantic"],
    notes: "special occasion, fine dining, view",
    tags: ["Splurge", "Anniversary"],
  },
  {
    id: "rainy-day",
    title: "Rainy day date",
    blurb: "A museum to wander, a cozy dinner, and dessert. No umbrella drama.",
    emoji: "🌧️",
    budget: 120,
    stage: "dating",
    vibes: ["creative", "low-key"],
    notes: "indoors, museum, cozy, dessert",
    tags: ["Indoors", "Cozy"],
  },
  {
    id: "game-night",
    title: "Friendly competition",
    blurb: "Bowling, mini golf or an escape room, then tacos and a drink to debate who won.",
    emoji: "🎳",
    budget: 110,
    stage: "dating",
    vibes: ["adventurous"],
    notes: "games, playful, casual food",
    tags: ["Playful", "Active"],
  },
  {
    id: "dinner-movie",
    title: "Dinner and a movie, upgraded",
    blurb: "The classic, but with a better restaurant and dessert after.",
    emoji: "🎬",
    budget: 120,
    stage: "married",
    vibes: ["low-key", "romantic"],
    notes: "movie, cinema, dessert",
    tags: ["Classic", "Easy yes"],
  },
  {
    id: "wine-bar-first",
    title: "Wine bar, then wander",
    blurb: "A quiet wine bar for the first hour. If it's going well, a stroll and dumplings.",
    emoji: "🍷",
    budget: 80,
    stage: "first-date",
    vibes: ["low-key", "romantic"],
    notes: "wine, quiet, walk",
    firstDateSafe: true,
    tags: ["First Date Safe", "Under $100"],
  },
  {
    id: "date-night-parents",
    title: "Sitter's booked, back by 11",
    blurb: "An early dinner close to home, a riverfront or park walk, and dessert with heaters.",
    emoji: "🏡",
    budget: 160,
    stage: "married",
    vibes: ["romantic", "low-key"],
    notes: "close to home, italian, walk, dessert",
    tags: ["Parents", "Close to home"],
  },
  {
    id: "artsy",
    title: "Gallery hop",
    blurb: "Local art to talk about, a creative dinner, and a cocktail to end on.",
    emoji: "🎨",
    budget: 130,
    stage: "dating",
    vibes: ["creative"],
    notes: "art, gallery, ceramics, cocktails",
    tags: ["Artsy", "Conversation"],
  },
];
