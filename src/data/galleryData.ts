import { config } from "@/config/config";
import videos from "./videos.json";

export type GalleryCategory =
  Exclude<(typeof config.galleryCategories)[number], "All">;

export interface GalleryItem {
  id: number;
  type: "image" | "video";
  src: string;
  alt: string;
  category: GalleryCategory;
  youtubeId?: string;
}

const friendlyTitles: Record<string, string> = {
  butterfly: "Butterfly Pool Garden",
  lawn: "Landscaped Wedding Lawn",
  lawn1: "Shaded Garden Lawn",
  "blue extension": "Covered Courtyard Pavilion",
  "drone view": "Aerial Estate View",
  elevationidol: "Entrance Courtyard & Shrine",
  elevationwall: "Resort Front Elevation",
  elevationwall1: "Garden Waterfall Elevation",
  raindance: "Rain Dance Courtyard",
  restaurant: "Chandelier Dining Hall",
  restaurant1: "In-House Restaurant Seating",
  swimmingpool: "Swimming Pool Courtyard",
  swimmingpool1: "Poolside Feature Wall",
  swimmingpoolwallelevation: "Poolside Sculpture Wall",
  bathrooms: "Guest Room Bath Suite",
  "bridal room": "Bridal Suite",
  "bridal room1": "Bridal Suite Lounge",
  "bridal room2": "Bridal Suite Interior",
  "common room": "Family Lounge Suite",
  "common room1": "Guest Living Room",
  dsc05501: "Deluxe Guest Room",
  eastroom: "East Wing Twin Room",
  eastroom1: "East Wing Guest Suite",
  skyviewresort: "Aerial View of the Estate",
  southroom: "South Wing Guest Room",
  southroom1: "South Wing Suite",
  hall2: "Banquet Seating Hall",
  mainfunctionhall: "Main Function Hall",
  mainfunctionhall1: "Grand Convention Seating",
  mainfunctionhall2: "Function Hall Chandelier View",
  mainfunctionhall3: "Banquet Stage & Seating",
  multifunctionhall: "Multi-Purpose Event Hall",
};

function formatTitle(filePath: string): string {
  const base = filePath
    .split("/")
    .pop()!
    .replace(/\.[^/.]+$/, "");
  const key = base.toLowerCase().trim();
  if (friendlyTitles[key]) return friendlyTitles[key];
  return base
    .replace(/[-_]+/g, " ")
    .replace(/([a-z])([A-Z])/g, "$1 $2")
    .replace(/\s+/g, " ")
    .trim();
}

let id = 1;

function loadCategory(
  category: GalleryCategory,
  images: Record<string, { default: string }>
): GalleryItem[] {
  return Object.entries(images).map(([path, image]) => ({
    id: id++,
    type: "image",
    src: image.default,
    alt: formatTitle(path),
    category,
  }));
}

const imageItems = [
  ...loadCategory(
    "Weddings",
    import.meta.glob("../assets/Weddings/*.{jpg,JPG,jpeg,JPEG,png,PNG,webp,WEBP}", {
      eager: true,
    }) as Record<string, { default: string }>
  ),
  ...loadCategory(
    "Rooms",
    import.meta.glob("../assets/Rooms/*.{jpg,JPG,jpeg,JPEG,png,PNG,WEBP,webp}", {
      eager: true,
    }) as Record<string, { default: string }>
  ),
  ...loadCategory(
    "Gardens",
    import.meta.glob("../assets/Gardens/*.{jpg,JPG,jpeg,JPEG,png,PNG,webp,WEBP}", {
      eager: true,
    }) as Record<string, { default: string }>
  ),
  ...loadCategory(
    "Resort",
    import.meta.glob("../assets/Resort/*.{jpg,JPG,jpeg,JPEG,png,PNG,WEBP,webp}", {
      eager: true,
    }) as Record<string, { default: string }>
  ),
];

const videoItems: GalleryItem[] = videos.map((video) => ({
  id: id++,
  type: "video",
  src: `https://img.youtube.com/vi/${video.youtubeId}/hqdefault.jpg`,
  alt: video.title,
  category: video.category as GalleryCategory,
  youtubeId: video.youtubeId,
}));

const priorityOrder = [
  "Main Function Hall",
  "Bridal Suite",
  "Chandelier Dining Hall",
  "Butterfly Pool Garden",
  "Grand Convention Seating",
  "East Wing Twin Room",
  "Landscaped Wedding Lawn",
  "Aerial View of the Estate",
  "Multi-Purpose Event Hall",
];

function sortGallery(items: GalleryItem[]): GalleryItem[] {
  return [...items].sort((a, b) => {
    const ai = priorityOrder.indexOf(a.alt);
    const bi = priorityOrder.indexOf(b.alt);
    if (ai !== -1 && bi !== -1) return ai - bi;
    if (ai !== -1) return -1;
    if (bi !== -1) return 1;
    return a.id - b.id;
  });
}

export const galleryItems: GalleryItem[] = [...sortGallery(imageItems), ...videoItems];
