/**
 * Google Drive API Integration Module
 *
 * Implements official Google Identity Services (GIS) OAuth 2.0 token flow
 * and direct Google Drive v3 REST API multipart upload.
 *
 * Least-privileged scope: https://www.googleapis.com/auth/drive.file
 * (Access only to files created or opened by PDFNext)
 */

declare global {
  interface Window {
    google?: any;
    gapi?: any;
  }
}

let cachedAccessToken: { token: string; expiresAt: number } | null = null;

/**
 * Dynamically loads the official Google Identity Services (GIS) client library.
 */
export async function loadGoogleIdentityServices(): Promise<any> {
  if (typeof window === "undefined") {
    throw new Error("Google Identity Services can only be loaded in a browser environment.");
  }

  if (window.google?.accounts?.oauth2) {
    return window.google;
  }

  return new Promise((resolve, reject) => {
    // Check if script tag is already in DOM
    const existingScript = document.getElementById("google-gsi-client");
    if (existingScript) {
      existingScript.addEventListener("load", () => resolve(window.google));
      existingScript.addEventListener("error", () =>
        reject(new Error("Failed to load Google Identity Services script."))
      );
      return;
    }

    const script = document.createElement("script");
    script.id = "google-gsi-client";
    script.src = "https://accounts.google.com/gsi/client";
    script.async = true;
    script.defer = true;
    script.onload = () => {
      if (window.google?.accounts?.oauth2) {
        resolve(window.google);
      } else {
        reject(new Error("Google Identity Services loaded but oauth2 is unavailable."));
      }
    };
    script.onerror = () => {
      reject(new Error("Unable to connect to Google authentication services."));
    };
    document.head.appendChild(script);
  });
}

/**
 * Checks if the user is currently authenticated with a valid Google Drive token.
 */
export function hasValidGoogleDriveToken(): boolean {
  if (!cachedAccessToken) return false;
  // Buffer of 60 seconds before expiration
  return Date.now() < cachedAccessToken.expiresAt - 60000;
}

/**
 * Clears the cached access token (useful on 401 or user disconnect).
 */
export function clearGoogleDriveToken(): void {
  cachedAccessToken = null;
}

/**
 * Obtains an OAuth 2.0 access token with minimum required permission (drive.file).
 */
export async function getGoogleDriveAccessToken(clientId: string): Promise<string> {
  if (!clientId || clientId.trim() === "") {
    throw new Error(
      "Google Client ID is not configured. Please set NEXT_PUBLIC_GOOGLE_CLIENT_ID in your environment variables to enable Google Drive upload."
    );
  }

  // Reuse unexpired token
  if (hasValidGoogleDriveToken() && cachedAccessToken) {
    return cachedAccessToken.token;
  }

  const google = await loadGoogleIdentityServices();

  return new Promise((resolve, reject) => {
    try {
      let isSettled = false;

      const tokenClient = google.accounts.oauth2.initTokenClient({
        client_id: clientId.trim(),
        scope: "https://www.googleapis.com/auth/drive.file",
        callback: (response: any) => {
          if (isSettled) return;
          isSettled = true;

          if (response.error) {
            if (response.error === "access_denied") {
              reject(new Error("Google Drive access was cancelled or denied."));
            } else {
              reject(new Error(`Google authentication failed: ${response.error_description || response.error}`));
            }
            return;
          }

          if (!response.access_token) {
            reject(new Error("No access token received from Google authentication."));
            return;
          }

          const expiresInSec = parseInt(response.expires_in, 10) || 3600;
          cachedAccessToken = {
            token: response.access_token,
            expiresAt: Date.now() + expiresInSec * 1000,
          };

          resolve(response.access_token);
        },
        error_callback: (error: any) => {
          if (isSettled) return;
          isSettled = true;
          reject(new Error(error?.message || "Google OAuth popup failed or was closed."));
        },
      });

      // Request token with minimal prompt
      tokenClient.requestAccessToken({ prompt: "" });
    } catch (err: any) {
      reject(new Error(`Failed to initialize Google authentication: ${err.message}`));
    }
  });
}

export interface GoogleDriveUploadResult {
  id: string;
  name: string;
  webViewLink?: string;
}

/**
 * Uploads a PDF ArrayBuffer directly to the user's Google Drive via the official v3 REST API.
 */
export async function uploadPdfToGoogleDrive(params: {
  accessToken: string;
  fileName: string;
  pdfBytes: ArrayBuffer | Uint8Array;
}): Promise<GoogleDriveUploadResult> {
  const { accessToken, fileName, pdfBytes } = params;

  const cleanFileName = fileName.endsWith(".pdf") ? fileName : `${fileName}.pdf`;
  const boundary = "-------PDFNextBoundary" + Math.random().toString(36).substring(2);

  // Metadata part (application/json)
  const metadata = {
    name: cleanFileName,
    mimeType: "application/pdf",
  };

  const metadataString = JSON.stringify(metadata);

  // Multipart body composition
  const delimiter = `\r\n--${boundary}\r\n`;
  const closeDelimiter = `\r\n--${boundary}--`;

  const headerPart = `${delimiter}Content-Type: application/json; charset=UTF-8\r\n\r\n${metadataString}${delimiter}Content-Type: application/pdf\r\n\r\n`;

  const headerBytes = new TextEncoder().encode(headerPart);
  const footerBytes = new TextEncoder().encode(closeDelimiter);
  const fileData = pdfBytes instanceof Uint8Array ? pdfBytes : new Uint8Array(pdfBytes);

  // Combine into single Uint8Array payload
  const totalLength = headerBytes.byteLength + fileData.byteLength + footerBytes.byteLength;
  const multipartBody = new Uint8Array(totalLength);
  multipartBody.set(headerBytes, 0);
  multipartBody.set(fileData, headerBytes.byteLength);
  multipartBody.set(footerBytes, headerBytes.byteLength + fileData.byteLength);

  const uploadUrl =
    "https://www.googleapis.com/upload/drive/v3/files?uploadType=multipart&fields=id,name,webViewLink";

  const response = await fetch(uploadUrl, {
    method: "POST",
    headers: {
      Authorization: `Bearer ${accessToken}`,
      "Content-Type": `multipart/related; boundary=${boundary}`,
      "Content-Length": totalLength.toString(),
    },
    body: multipartBody,
  });

  if (!response.ok) {
    if (response.status === 401) {
      clearGoogleDriveToken();
      throw new Error("Google Drive session expired. Please re-authenticate and try again.");
    }

    let errorDetail = `Google Drive upload failed with status ${response.status}`;
    try {
      const errorJson = await response.json();
      if (errorJson?.error?.message) {
        errorDetail = errorJson.error.message;
      }
    } catch {}

    throw new Error(errorDetail);
  }

  const result = await response.json();
  return {
    id: result.id,
    name: result.name || cleanFileName,
    webViewLink: result.webViewLink || `https://drive.google.com/file/d/${result.id}/view`,
  };
}
