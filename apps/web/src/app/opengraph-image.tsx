import { ImageResponse } from "next/og";

export const runtime = "edge";
export const alt = "PDFFlow — Fast, Privacy-First Online PDF Toolkit";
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
          backgroundColor: "#090D16",
          color: "#F8FAFC",
          fontFamily: "sans-serif",
        }}
      >
        <div style={{ display: "flex", alignItems: "center", gap: "16px" }}>
          <div
            style={{
              width: "48px",
              height: "48px",
              borderRadius: "12px",
              backgroundColor: "#2563EB",
              display: "flex",
              alignItems: "center",
              justifyContent: "center",
              fontSize: "24px",
              fontWeight: 700,
              color: "#FFFFFF",
            }}
          >
            P
          </div>
          <span style={{ fontSize: "32px", fontWeight: 700, letterSpacing: "-0.02em" }}>
            PDFFlow
          </span>
        </div>

        <div style={{ display: "flex", flexDirection: "column", gap: "20px", maxWidth: "900px" }}>
          <div
            style={{
              fontSize: "56px",
              fontWeight: 700,
              lineHeight: 1.12,
              letterSpacing: "-0.03em",
              color: "#FFFFFF",
            }}
          >
            Fast, Privacy-First Online PDF Tools
          </div>
          <div style={{ fontSize: "26px", lineHeight: 1.4, color: "#94A3B8" }}>
            Merge, split, compress, edit, redact, convert, and protect PDFs—engineered for local browser processing.
          </div>
        </div>

        <div
          style={{
            display: "flex",
            alignItems: "center",
            justifyContent: "space-between",
            borderTop: "1px solid rgba(255,255,255,0.12)",
            paddingTop: "24px",
            fontSize: "20px",
            color: "#60A5FA",
          }}
        >
          <span>12+ Precision PDF Tools · No Sign-Up Required</span>
          <span style={{ color: "#94A3B8" }}>Built by BarakWebsoft</span>
        </div>
      </div>
    ),
    { ...size }
  );
}
