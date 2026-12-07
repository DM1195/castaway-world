import type { MetadataRoute } from "next";

export default function manifest(): MetadataRoute.Manifest {
  return {
    name: "Castaway World",
    short_name: "World",
    start_url: "/",
    display: "standalone",
    background_color: "#F2EBDD",
    theme_color: "#F2EBDD",
    icons: [
      { src: "/icon.svg", sizes: "any", type: "image/svg+xml" },
      { src: "/apple-icon", sizes: "180x180", type: "image/png" },
    ],
  };
}
