import heroWedding from "@/assets/hero-wedding.jpg";
import heroResort from "@/assets/hero-resort.jpg";
import heroTourism from "@/assets/hero-tourism.jpg";
import weddingMehendi from "@/assets/wedding-mehendi.jpg";
import weddingHaldi from "@/assets/wedding-haldi.jpg";
import weddingReception from "@/assets/wedding-reception.jpg";
import amenityGarden from "@/assets/amenity-garden.jpg";
import amenityRoom from "@/assets/amenity-room.jpg";
import attractionBoat from "@/assets/attraction-boat.jpg";
import attractionPapihills from "@/assets/attraction-papihills.jpg";
import attractionTemple from "@/assets/attraction-temple.jpg";
import mainHallImg from "@/assets/Weddings/MainFunctionhall.webp";
import mainHallWideImg from "@/assets/Weddings/MainFunctionhall1.webp";
import multiHallImg from "@/assets/Weddings/Multifunctionhall.webp";
import restaurantImg from "@/assets/Resort/Restaurant.webp";
import bridalRoomImg from "@/assets/Rooms/Bridal room.webp";
import eastRoomImg from "@/assets/Rooms/Eastroom.webp";
import southRoomImg from "@/assets/Rooms/Southroom.webp";
import butterflyPoolImg from "@/assets/Gardens/BUTTERFLY.webp";
import lawnImg from "@/assets/Gardens/Lawn.webp";
import droneViewImg from "@/assets/Resort/Drone view.webp";
import skyviewImg from "@/assets/Rooms/Skyviewresort.webp";
import elevationWallImg from "@/assets/Resort/Elevationwall.webp";

export const media = {
  heroWedding,
  heroResort,
  heroTourism,
  weddingMehendi,
  weddingHaldi,
  weddingReception,
  amenityGarden,
  amenityRoom,
  attractionBoat,
  attractionPapihills,
  attractionTemple,
  mainHallImg,
  mainHallWideImg,
  multiHallImg,
  restaurantImg,
  bridalRoomImg,
  eastRoomImg,
  southRoomImg,
  butterflyPoolImg,
  lawnImg,
  droneViewImg,
  skyviewImg,
  elevationWallImg,
};

export const heroSlides = [
  {
    image: heroWedding,
    caption: "Garden mandap at golden hour",
    alt: "Wedding mandap on the lawn beside the water at golden hour",
  },
  {
    image: mainHallImg,
    caption: "Main function hall with chandelier",
    alt: "Main function hall at Ascent Eco Resorts with coffered ceiling and crystal chandelier",
  },
  {
    image: heroResort,
    caption: "Courtyard and arches at dusk",
    alt: "Illuminated resort arches and courtyard water at dusk",
  },
];

export const resortStats = [
  { value: "5 acres", label: "Landscaped gardens and open grounds" },
  { value: "30+", label: "Luxury guest rooms and bridal suites" },
  { value: "500", label: "Seated banquet hall capacity" },
  { value: "1,000+", label: "Open-air lawn celebration capacity" },
];

export interface EstateSpace {
  id: string;
  name: string;
  capacity: string;
  summary: string;
  details: string[];
  image: string;
  alt: string;
}

export const estateSpaces: EstateSpace[] = [
  {
    id: "function-hall",
    name: "Grand Function Hall",
    capacity: "Up to 500 seated guests",
    summary:
      "A centrally air-conditioned indoor banquet space featuring gold coffered ceilings, a grand crystal chandelier, traditional wall murals, and panoramic views of surrounding greenery.",
    details: [
      "Central air conditioning with acoustic comfort",
      "Chandelier-lit main stage and VIP seating",
      "Natural orchard views along perimeter windows",
    ],
    image: mainHallImg,
    alt: "Grand function hall inside Ascent Eco Resorts with chandelier and seating",
  },
  {
    id: "suites",
    name: "Bridal & Guest Suites",
    capacity: "More than 30 rooms on site",
    summary:
      "Quiet, air-conditioned rooms and dedicated bridal suites designed for wedding families and out-of-town guests, keeping everyone comfortably within walking distance of every event.",
    details: [
      "Dedicated bridal suite with dressing lounge",
      "Twin and king-bed guest rooms with garden views",
      "Coordinated early check-in for wedding parties",
    ],
    image: bridalRoomImg,
    alt: "Bridal suite with circular bed and lounge seating at Ascent",
  },
  {
    id: "dining",
    name: "Chandelier Dining Hall",
    capacity: "In-house catering and buffet zone",
    summary:
      "An airy, chandelier-lit restaurant and dining pavilion serving authentic Andhra specialties, Indian favorites, and custom multi-course wedding menus.",
    details: [
      "Authentic Andhra and regional wedding feasts",
      "Pre-event menu tasting sessions on request",
      "Spacious buffet circulation for large gatherings",
    ],
    image: restaurantImg,
    alt: "Chandelier-lit dining hall and restaurant at Ascent Eco Resorts",
  },
  {
    id: "gardens",
    name: "Gardens & Poolside",
    capacity: "Up to 1,000+ lawn guests",
    summary:
      "Five acres of tree-shaded lawns, outdoor ceremony spaces, butterfly pool courtyard, and open skies for sunlit Haldi mornings and starlit receptions.",
    details: [
      "Tree-lined lawns for Mehendi, Haldi, and receptions",
      "Poolside celebration deck and rain dance courtyard",
      "Ample gated parking with valet support",
    ],
    image: butterflyPoolImg,
    alt: "Lush tropical poolside garden courtyard illuminated at dusk",
  },
];

export const weddingRituals = [
  {
    number: "01",
    title: "Mehendi",
    setting: "Shaded garden lawns",
    body: "Celebrate Mehendi in landscaped gardens with colourful seating lounges, live music, and vibrant floral styling under natural shade.",
    image: weddingMehendi,
  },
  {
    number: "02",
    title: "Haldi",
    setting: "Open-air courtyard",
    body: "Host a joyful daytime Haldi ceremony surrounded by greenery, traditional floral backdrops, and attentive hospitality.",
    image: weddingHaldi,
  },
  {
    number: "03",
    title: "Engagement",
    setting: "Main function hall",
    body: "Welcome families for an elegant engagement evening inside our chandelier-lit indoor hall or open garden terrace.",
    image: mainHallWideImg,
  },
  {
    number: "04",
    title: "Wedding Ceremony",
    setting: "Signature mandap",
    body: "Exchange vows beneath a custom wedding mandap framed by trees and open sky, with guest rooms moments away.",
    image: heroWedding,
  },
  {
    number: "05",
    title: "Reception",
    setting: "Grand banquet & lawns",
    body: "Close the celebrations with a grand reception combining curated lighting, multi-cuisine dining, and seamless hospitality.",
    image: weddingReception,
  },
];

export const aboutValues = [
  {
    number: "01",
    title: "Heartfelt hospitality",
    body: "Personalized service that makes every guest feel welcomed and cared for from arrival through farewell.",
  },
  {
    number: "02",
    title: "Rooted in nature",
    body: "Five acres of greenery, orchard canopies, and open lawns offering peace just 15 km outside Rajahmundry.",
  },
  {
    number: "03",
    title: "Uncompromising craft",
    body: "Thoughtfully maintained halls, clean guest rooms, authentic catering, and reliable execution for every milestone.",
  },
];

export const amenityHighlights = [
  {
    category: "Venues",
    title: "Main Function Hall",
    body: "Centrally air-conditioned banquet hall seating up to 500 guests with chandelier lighting, carved VIP chairs, and orchard window views.",
    image: mainHallImg,
  },
  {
    category: "Stay",
    title: "Bridal Suite",
    body: "Spacious circular-bed bridal room with warm lighting, seating lounge, and calm privacy for pre-ceremony preparation.",
    image: bridalRoomImg,
  },
  {
    category: "Stay",
    title: "Luxury Guest Rooms",
    body: "More than 30 well-appointed air-conditioned rooms including twin and king layouts for visiting families and wedding guests.",
    image: eastRoomImg,
  },
  {
    category: "Dining",
    title: "In-house Restaurant & Catering",
    body: "Bright chandelier-lit dining hall and expert kitchen team crafting Andhra delicacies, Indian classics, and custom banquet menus.",
    image: restaurantImg,
  },
  {
    category: "Outdoors",
    title: "Poolside Garden & Rain Dance",
    body: "Tropical poolside courtyard and rain dance zone designed for relaxed afternoons and lively pre-wedding evenings.",
    image: butterflyPoolImg,
  },
  {
    category: "Outdoors",
    title: "Landscaped Wedding Lawns",
    body: "Five acres of green lawns and tree-shaded outdoor venues accommodating 1,000+ standing guests for open-air celebrations.",
    image: lawnImg,
  },
];

export const amenityEssentials = [
  {
    title: "Ample parking and valet",
    body: "Dedicated on-site parking with valet assistance for families and large wedding processions.",
  },
  {
    title: "High-speed Wi-Fi",
    body: "Complimentary Wi-Fi coverage across guest rooms, convention halls, and common lounges.",
  },
  {
    title: "24×7 gated security",
    body: "Round-the-clock security personnel, CCTV monitoring, and private gated estate entry.",
  },
  {
    title: "Décor and sound partners",
    body: "Curated floral stylists, stage lighting, live music, and DJ partners — or bring your preferred team.",
  },
];

export const nearbyAttractions = [
  {
    name: "Rajahmundry Old City",
    distance: "6 km",
    image: attractionBoat,
    body: "Explore historic streets, traditional handloom shopping, authentic Godavari cuisine, and lively local markets.",
  },
  {
    name: "Godavari River Front",
    distance: "10 km",
    image: heroTourism,
    body: "Enjoy peaceful sunrise and sunset walks along the broad waterfront of the iconic Godavari River.",
  },
  {
    name: "Local Temples & Ghats",
    distance: "10 km",
    image: attractionTemple,
    body: "Visit ISKCON Temple, Kotilingala Ghat, Markandeya Temple, and nearby spiritual heritage landmarks.",
  },
  {
    name: "Papi Hills",
    distance: "19 km",
    image: attractionPapihills,
    body: "A scenic day excursion featuring forested hills, dramatic gorges, and memorable river landscapes.",
  },
  {
    name: "Godavari Boat Rides",
    distance: "25 km",
    image: attractionBoat,
    body: "Relaxing river cruises, sunset boating, and private boat excursions coordinated for staying guests.",
  },
];

export const googleReviews = [
  {
    name: "Divakarla Sarath",
    role: "Google Review",
    review:
      "I highly recommend Ascent Eco Resorts. It is extraordinary and suitable for every happy moment like marriages, resort tours, birthdays and happy vacations. The staff service is excellent, with luxurious rooms, Wi-Fi, car parking, swimming pool and rooftop bar.",
  },
  {
    name: "Radha Krishna",
    role: "Google Review",
    review:
      "Visited eco friendly function hall, excellent ambience, more than 30 rooms, swimming pool, rain dance etc. Best for destination marriages.",
  },
  {
    name: "Ramakrishna Gorrela",
    role: "Google Review",
    review:
      "A wonderful place to enjoy and create memorable moments with family and friends. The experience at Ascent Eco Resorts was highly appreciated.",
  },
];

export const guestStories = [
  {
    name: "Priya & Karthik",
    role: "Wedding, February 2025",
    body: "The resort turned three days into a lifetime memory. The mandap at sunset was surreal — our families are still talking about it.",
  },
  {
    name: "Ravi Menon",
    role: "Corporate Retreat",
    body: "Beautifully organized. The team handled 200 guests without a hiccup, and the food was a genuine highlight of the trip.",
  },
  {
    name: "The Sharmas",
    role: "Family Vacation",
    body: "We came for a weekend and stayed for five days. The gardens, the rooms and above all the people are exceptional.",
  },
  {
    name: "Ananya & Rohit",
    role: "Reception, November 2024",
    body: "Elegant without ever feeling stiff. Our décor came alive under the chandeliers of the banquet hall.",
  },
];

export const faqsList = [
  {
    q: "How far in advance should we book a wedding?",
    a: "For prime weekend dates, we recommend booking 8 to 12 months in advance. Weekday and off-season dates often accept shorter timelines.",
  },
  {
    q: "Do you offer in-house catering?",
    a: "Yes. Our kitchen prepares Andhra, South Indian, North Indian, and global menus, with tasting sessions available before your event.",
  },
  {
    q: "How many guests can the property host?",
    a: "Our main banquet hall seats up to 500 guests, and the open landscaped lawns accommodate 1,000+ for standing celebrations.",
  },
  {
    q: "Is on-site accommodation available for wedding guests?",
    a: "Yes. We provide more than 30 luxury rooms and suites, including bridal suites, with early check-in and late checkout coordinated for wedding parties. Contact our team to confirm exact room blocks.",
  },
  {
    q: "Can you arrange décor and entertainment?",
    a: "Yes. We collaborate with a curated panel of decorators, floral stylists, DJs, and live musicians, and also welcome your chosen vendors.",
  },
  {
    q: "How far is the nearest airport?",
    a: "Rajahmundry Airport (RJA) is approximately 30 minutes away, and airport transfers can be arranged on request.",
  },
];
