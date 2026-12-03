import { ImageResponse } from "next/og";

export const runtime = "edge";
export const alt = "PDFNext — Your Documents. Smarter. Faster.";
export const size = { width: 1200, height: 630 };
export const contentType = "image/png";

export default function OpenGraphImage() {
  return new ImageResponse(
    (
      <div
        style={{
          width: "100%",
          height: "100%",
          display: "flex",
          flexDirection: "column",
          justifyContent: "space-between",
          padding: "72px",
          backgroundColor: "#0B2545",
          color: "#FFFFFF",
          fontFamily: "sans-serif",
        }}
      >
        <div style={{ display: "flex", alignItems: "center", gap: "18px" }}>
          <svg
            width="52"
            height="52"
            viewBox="0 0 40 40"
            fill="none"
            xmlns="http://www.w3.org/2000/svg"
          >
            <rect x="2" y="2" width="36" height="36" rx="10" fill="#0866D9" />
            <path
              d="M11 9.5C11 8.67157 11.6716 8 12.5 8H21.5L29 15.5V30.5C29 31.3284 28.3284 32 27.5 32H12.5C11.6716 32 11 31.3284 11 30.5V9.5Z"
              fill="#FFFFFF"
              fillOpacity="0.96"
            />
            <path d="M21.5 8L29 15.5H23C22.1716 15.5 21.5 14.8284 21.5 14V8Z" fill="#35B8FF" />
            <path
              d="M15.5 19.25L20.5 23L15.5 26.75"
              stroke="#0866D9"
              strokeWidth="2.4"
              strokeLinecap="round"
              strokeLinejoin="round"
            />
            <path
              d="M21.5 19.25L25.5 23L21.5 26.75"
              stroke="#35B8FF"
              strokeWidth="2.4"
              strokeLinecap="round"
              strokeLinejoin="round"
            />
          </svg>
          <span style={{ fontSize: "36px", fontWeight: 700, letterSpacing: "-0.02em", color: "#FFFFFF" }}>
            PDF<span style={{ color: "#35B8FF" }}>Next</span>
          </span>
        </div>

        <div style={{ display: "flex", flexDirection: "column", gap: "20px", maxWidth: "940px" }}>
          <div
            style={{
              fontSize: "56px",
              fontWeight: 700,
              lineHeight: 1.12,
              letterSpacing: "-0.03em",
              color: "#FFFFFF",
            }}
          >
            Your Documents. Smarter. Faster.
          </div>
          <div style={{ fontSize: "26px", lineHeight: 1.4, color: "#CBD5E1" }}>
            Edit, convert, compress, merge, split, organize, and sign PDF documents online with PDFNext.
          </div>
        </div>

        <div
          style={{
            display: "flex",
            alignItems: "center",
            justifyContent: "space-between",
            borderTop: "1px solid rgba(53, 184, 255, 0.25)",
            paddingTop: "24px",
            fontSize: "20px",
            color: "#35B8FF",
          }}
        >
          <span>23+ Online PDF Tools · Browser &amp; Isolated Server Engines</span>
          <span style={{ color: "#CBD5E1" }}>Developed by Barak Websoft</span>
        </div>
      </div>
    ),
    { ...size }
  );
}
