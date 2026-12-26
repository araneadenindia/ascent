// Centralized configuration. Update these values to change site-wide info.
export const config = {
  companyName: "ASCENT ECORESORTS & CONVENTIONS",
  shortName: "Ascentecoresorts",
  tagline: "Where Celebrations Meet Nature",
  location: "Ascent Ecoresorts and Conventions",
  phone: "+91 99661 30202",
  phoneHref: "+919966130202",
  whatsapp: "919966150303", // wa.me format, no + or dashes
  email: "ascentecoresorts@gmail.com",
  address: "Ascent Ecoresorts and Conventions, Kanavaram, Near Raki Avenues, Chakradwarabandam",
  googleMapsUrl: "https://maps.app.goo.gl/wGdkY5XFY9smZSqz8",
  googleMapsEmbed:
  "https://www.google.com/maps/embed?pb=!1m18!1m12!1m3!1d3814.6135154210333!2d81.890219!3d17.0426173!2m3!1f0!2f0!3f0!3m2!1i1024!2i768!4f13.1!3m3!1m2!1s0x3a379f004d626223%3A0xb08031dae37894bf!2sASCENT%20ECO%20RESORT!5e0!3m2!1sen!2sin!4v1785136028739!5m2!1sen!2sin",
  socialMedia: {
    facebook: "https://www.facebook.com/profile.php?id=61584011094797&ref=PROFILE_EDIT_xav_ig_profile_page_web",
    instagram: "https://www.instagram.com/ascent_ecoresorts_conventions?utm_source=ig_web_button_share_sheet&igsh=ZDNlZDc0MzIxNw%3D%3D",
    youtube: "https://www.youtube.com/@ascentecoresorts",
    linkedin: "Ascentecoresorts",
  },
  recaptchaSiteKey: "6LcwjmQtAAAAALNhqqDbvTI3PTelPMyDFVU21xqh",
  apiBaseUrl: "https://api.example.com",
  enquiryEndpoint: "/enquiries",
  galleryCategories: [
   "All",
  "Weddings",
  "Rooms",
  "Gardens",
  "Resort",
  ] as const,
} as const;

export type Config = typeof config;
