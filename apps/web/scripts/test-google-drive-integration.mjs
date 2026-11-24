import assert from "assert";
import { uploadPdfToGoogleDrive } from "../src/lib/google-drive.ts";

async function runGoogleDriveUnitTests() {
  console.log("================================================================================");
  console.log("PDFFlow: Google Drive Integration & API Verification Suite");
  console.log("================================================================================\n");

  // 1. Multipart Composition & Header Test
  console.log("1. Testing Google Drive v3 multipart payload composition...");
  const dummyPdfBytes = new Uint8Array([0x25, 0x50, 0x44, 0x46, 0x2d, 0x31, 0x2e, 0x37]); // %PDF-1.7
  let capturedRequest = null;

  // Mock global fetch to verify exact multipart request
  const originalFetch = global.fetch;
  global.fetch = async (url, options) => {
    capturedRequest = { url, options };
    return {
      ok: true,
      status: 200,
      json: async () => ({
        id: "gdrive_file_id_98234",
        name: "test_invoice.pdf",
        mimeType: "application/pdf",
        webViewLink: "https://drive.google.com/file/d/gdrive_file_id_98234/view?usp=drivesdk",
      }),
    };
  };

  try {
    const uploadRes = await uploadPdfToGoogleDrive({
      accessToken: "ya29.mock_token_for_verification_testing",
      fileName: "test_invoice",
      pdfBytes: dummyPdfBytes.buffer,
    });

    console.log("✓ Upload response verified:", uploadRes);
    assert.strictEqual(uploadRes.id, "gdrive_file_id_98234");
    assert.strictEqual(uploadRes.name, "test_invoice.pdf");
    assert(uploadRes.webViewLink.includes("drive.google.com/file/d/gdrive_file_id_98234"));

    assert(capturedRequest, "fetch must have been called");
    assert.strictEqual(
      capturedRequest.url,
      "https://www.googleapis.com/upload/drive/v3/files?uploadType=multipart&fields=id,name,webViewLink"
    );
    assert.strictEqual(capturedRequest.options.method, "POST");
    assert.strictEqual(
      capturedRequest.options.headers.Authorization,
      "Bearer ya29.mock_token_for_verification_testing"
    );
    assert(capturedRequest.options.headers["Content-Type"].startsWith("multipart/related; boundary="));

    // Decode multipart payload body
    const bodyBytes = capturedRequest.options.body;
    const bodyText = new TextDecoder().decode(bodyBytes);
    assert(bodyText.includes('"name":"test_invoice.pdf"'), "Payload must include clean PDF filename");
    assert(bodyText.includes('"mimeType":"application/pdf"'), "Payload must include application/pdf MIME");
    assert(bodyText.includes("%PDF-1.7"), "Payload must embed exact PDF bytes");
    console.log("✓ Multipart payload formatting & Google Drive REST API contract verified!");

    // 2. Error handling test: 401 Session Expiration
    console.log("\n2. Testing 401 Unauthorized handling (token expiration)...");
    global.fetch = async () => ({
      ok: false,
      status: 401,
      json: async () => ({
        error: { message: "Invalid Credentials", code: 401 },
      }),
    });

    await assert.rejects(
      async () => {
        await uploadPdfToGoogleDrive({
          accessToken: "expired_token",
          fileName: "doc.pdf",
          pdfBytes: dummyPdfBytes.buffer,
        });
      },
      /Google Drive session expired/,
      "Must throw session expired error on 401"
    );
    console.log("✓ 401 session expiration cleanly caught and reported");

    // 3. Error handling test: Google Drive Quota Exceeded (403)
    console.log("\n3. Testing 403 Storage Quota Exceeded error handling...");
    global.fetch = async () => ({
      ok: false,
      status: 403,
      json: async () => ({
        error: { message: "The user's Drive storage quota has been exceeded.", code: 403 },
      }),
    });

    await assert.rejects(
      async () => {
        await uploadPdfToGoogleDrive({
          accessToken: "valid_token",
          fileName: "doc.pdf",
          pdfBytes: dummyPdfBytes.buffer,
        });
      },
      /Drive storage quota has been exceeded/,
      "Must surface Google Drive error message"
    );
    console.log("✓ Google Drive API error message cleanly extracted and reported");

    console.log("\n================================================================================");
    console.log("ALL GOOGLE DRIVE INTEGRATION UNIT TESTS PASSED (100%)!");
    console.log("================================================================================\n");
  } finally {
    global.fetch = originalFetch;
  }
}

runGoogleDriveUnitTests().catch((err) => {
  console.error("❌ Test failed:", err);
  process.exit(1);
});
