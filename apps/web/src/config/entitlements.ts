export type AccessLevel = "FREE" | "PREMIUM";

export interface PdfToWordFeatureConfig {
  noOcrAccess: AccessLevel;
  ocrAccess: AccessLevel;
  userHasPremium: boolean;
}

/**
 * Centralized tool entitlement & pricing configuration.
 * Both No OCR and OCR are currently FREE.
 * To gate OCR behind Pro in the future, change `ocrAccess` to "PREMIUM"
 * (or set NEXT_PUBLIC_PDF_TO_WORD_OCR_ACCESS=PREMIUM / backend PDFFLOW_PDF_TO_WORD_OCR_ACCESS=PREMIUM).
 */
export const DEFAULT_PDF_TO_WORD_ENTITLEMENTS: PdfToWordFeatureConfig = {
  noOcrAccess: "FREE",
  ocrAccess:
    process.env.NEXT_PUBLIC_PDF_TO_WORD_OCR_ACCESS === "PREMIUM"
      ? "PREMIUM"
      : "FREE",
  userHasPremium: false,
};

export function canUseFeature(
  access: AccessLevel,
  userHasPremium: boolean
): boolean {
  return access === "FREE" || userHasPremium;
}
