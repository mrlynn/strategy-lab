import type { MetadataRoute } from "next";

/** "Add to Home Screen" on a phone: an app icon that opens the app full screen. */
export default function manifest(): MetadataRoute.Manifest {
  return {
    name: "Strategy Lab",
    short_name: "Strategy Lab",
    description: "Your Strategy Lab, from the computer it runs on.",
    start_url: "/today",
    display: "standalone",
    background_color: "#F5F5F7",
    theme_color: "#343369",
    icons: [
      { src: "/icon-512.png", sizes: "512x512", type: "image/png", purpose: "any" },
      { src: "/apple-icon.png", sizes: "180x180", type: "image/png" },
    ],
  };
}
