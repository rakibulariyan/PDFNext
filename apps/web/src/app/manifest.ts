import type { MetadataRoute } from "next";

export default function manifest(): MetadataRoute.Manifest {
  return {
    name: "PDFNext — Your Documents. Smarter. Faster.",
    short_name: "PDFNext",
    description:
      "PDFNext is an all-in-one online PDF productivity platform that helps users edit, convert, compress, merge, split, organize, sign, and manage PDF documents.",
    start_url: "/",
    display: "standalone",
    background_color: "#0B2545",
    theme_color: "#0866D9",
    icons: [
      {
        src: "/brand/pdfnext-icon.svg",
        sizes: "any",
        type: "image/svg+xml",
        purpose: "any",
      },
    ],
  };
}
