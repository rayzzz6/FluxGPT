import type { MetadataRoute } from "next";
export default function manifest(): MetadataRoute.Manifest {
  return { name: "FluxGPT", short_name: "FluxGPT", start_url: "/", display: "standalone", background_color: "#100e1a", theme_color: "#100e1a",
    icons: [192, 512].map((s) => ({ src: `/icon-${s}.png`, sizes: `${s}x${s}`, type: "image/png" })) };
}
