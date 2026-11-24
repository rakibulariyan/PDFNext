export interface DetectedTextItem {
  id: string;
  text: string;
  originalText?: string;
  originalParts?: string[];
  page: number;
  x: number;
  y: number;
  width: number;
  height: number;
  pdfX: number;
  pdfY: number;
  pdfWidth: number;
  pdfHeight: number;
  fontName: string;
  fontFamily: string;
  fontDisplayName?: string;
  fontSize: number;
  isBold: boolean;
  isItalic: boolean;
  isUnderline?: boolean;
  color: string;
  textAlign?: "left" | "center" | "right";
  matrix?: number[];
  rotation?: number;
}

export interface TextReplacementRequest {
  id?: string;
  page: number;
  targetText: string;
  originalParts?: string[];
  replacementText: string;
  fontFamily?: string;
  textColor?: string;
  x?: number;
  y?: number;
  fontSize?: number;
  originalWidth?: number;
  isBold?: boolean;
  isItalic?: boolean;
  isUnderline?: boolean;
}

export interface TextReplacementResult {
  success: boolean;
  page: number;
  originalText: string;
  replacementText: string;
  originalBbox: { x: number; y: number; width: number; height: number };
  replacementBbox: { width: number; height: number };
  overflowDetected: boolean;
  scaleFactor: number;
  adjustedFontSize: number;
  fontSubstituted: boolean;
  fallbackFontUsed: string;
  errorMessage?: string;
}

export interface TextExpansionCheck {
  measuredWidth: number;
  originalWidth: number;
  expandedWidth: number;
  isWider: boolean;
  safeToExpand: boolean;
  hasCollision: boolean;
  collisionTarget?: "boundary" | "adjacent_text";
  warningMessage?: string;
  originalFontSize: number;
}

export interface ScannedDocumentCheck {
  isScanned: boolean;
  textItemCount: number;
  recommendation: string;
}

export type EditorTool =
  | "select"
  | "text"
  | "link"
  | "form_text"
  | "form_checkbox"
  | "form_radio"
  | "image"
  | "sign"
  | "whiteout"
  | "highlight"
  | "underline"
  | "strikeout"
  | "pen"
  | "shape_rect"
  | "shape_circle"
  | "shape_line"
  | "shape_arrow";

export interface TextAnnotation {
  id: string;
  type: "text";
  page: number;
  text: string;
  x: number;
  y: number;
  pdfX?: number;
  pdfY?: number;
  width?: number;
  height?: number;
  fontSize: number;
  fontFamily: string;
  color: string;
  isBold: boolean;
  isItalic: boolean;
  isUnderline?: boolean;
}

export interface LinkAnnotation {
  id: string;
  type: "link";
  page: number;
  url: string;
  x: number;
  y: number;
  width: number;
  height: number;
}

export interface FormAnnotation {
  id: string;
  type: "form_field";
  fieldType: "text" | "checkbox" | "radio";
  page: number;
  x: number;
  y: number;
  width: number;
  height: number;
  value: string | boolean;
  name: string;
}

export interface ImageStampAnnotation {
  id: string;
  type: "image";
  page: number;
  dataUrl: string;
  x: number;
  y: number;
  width: number;
  height: number;
  name?: string;
  rotation?: number;
  opacity?: number;
  flipHorizontal?: boolean;
  flipVertical?: boolean;
  aspectRatio?: number;
  pdfX?: number;
  pdfY?: number;
  pdfWidth?: number;
  pdfHeight?: number;
}

export interface SignatureAnnotation {
  id: string;
  type: "signature";
  page: number;
  dataUrl: string;
  signatureType: "draw" | "type" | "upload";
  x: number;
  y: number;
  width: number;
  height: number;
  name?: string;
  rotation?: number;
  opacity?: number;
  flipHorizontal?: boolean;
  flipVertical?: boolean;
  aspectRatio?: number;
  pdfX?: number;
  pdfY?: number;
  pdfWidth?: number;
  pdfHeight?: number;
}

export interface WhiteoutAnnotation {
  id: string;
  type: "whiteout";
  page: number;
  x: number;
  y: number;
  width: number;
  height: number;
  isVisualOnly: true;
  color?: string;
  borderColor?: string;
  borderWidth?: number;
  borderStyle?: "none" | "solid" | "dashed";
  opacity?: number;
  pdfX?: number;
  pdfY?: number;
  pdfWidth?: number;
  pdfHeight?: number;
}

export interface ShapeAnnotation {
  id: string;
  type: "shape";
  shapeType: "rectangle" | "circle" | "line" | "arrow";
  page: number;
  x: number;
  y: number;
  width: number;
  height: number;
  strokeColor: string;
  strokeWidth: number;
  fillColor?: string;
}

export interface DrawingPoint {
  x: number;
  y: number;
}

export interface FreehandAnnotation {
  id: string;
  type: "freehand";
  page: number;
  points: DrawingPoint[];
  color: string;
  strokeWidth: number;
  opacity?: number;
  x: number;
  y: number;
  width: number;
  height: number;
}

export interface HighlightAnnotation {
  id: string;
  type: "highlight" | "underline" | "strikeout";
  page: number;
  x: number;
  y: number;
  width: number;
  height: number;
  color: string;
  opacity: number;
  points?: DrawingPoint[];
  strokeWidth?: number;
}

export type AnyEditorAnnotation =
  | TextAnnotation
  | LinkAnnotation
  | FormAnnotation
  | ImageStampAnnotation
  | SignatureAnnotation
  | WhiteoutAnnotation
  | ShapeAnnotation
  | HighlightAnnotation
  | FreehandAnnotation;

export interface EditorHistoryState {
  annotations: AnyEditorAnnotation[];
  replacements: TextReplacementRequest[];
}
