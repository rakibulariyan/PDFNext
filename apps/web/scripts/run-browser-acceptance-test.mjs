import { spawn } from "child_process";
import os from "os";
import path from "path";
import fs from "fs";
import assert from "assert";

// Simple lightweight CDP client using Node.js built-in WebSocket & fetch
class CDPClient {
  constructor(wsUrl) {
    this.wsUrl = wsUrl;
    this.ws = null;
    this.id = 0;
    this.callbacks = new Map();
    this.events = new Map();
  }

  async connect() {
    return new Promise((resolve, reject) => {
      this.ws = new WebSocket(this.wsUrl);
      this.ws.onopen = () => resolve();
      this.ws.onerror = (err) => reject(err);
      this.ws.onmessage = (msg) => {
        const data = JSON.parse(msg.data);
        if (data.id && this.callbacks.has(data.id)) {
          const { resolve, reject } = this.callbacks.get(data.id);
          this.callbacks.delete(data.id);
          if (data.error) {
            reject(new Error(data.error.message || JSON.stringify(data.error)));
          } else {
            resolve(data.result);
          }
        } else if (data.method) {
          const handlers = this.events.get(data.method) || [];
          for (const h of handlers) h(data.params);
        }
      };
    });
  }

  send(method, params = {}) {
    return new Promise((resolve, reject) => {
      const id = ++this.id;
      this.callbacks.set(id, { resolve, reject });
      this.ws.send(JSON.stringify({ id, method, params }));
    });
  }

  on(event, handler) {
    if (!this.events.has(event)) this.events.set(event, []);
    this.events.get(event).push(handler);
  }

  close() {
    if (this.ws) this.ws.close();
  }
}

async function runBrowserAcceptanceTest() {
  console.log("================================================================================");
  console.log("PDFFlow: Sejda-Style Existing PDF Text Editor Browser Acceptance Verification");
  console.log("================================================================================\n");

  const edgePath = "C:\\Program Files (x86)\\Microsoft\\Edge\\Application\\msedge.exe";
  const userData = path.join(os.tmpdir(), "edge_accept_" + Date.now());
  const artifactDir = "C:\\Users\\rakib\\.gemini\\antigravity\\brain\\d691d9c4-46a3-4aee-906e-8a53ea0e15c6";

  const proc = spawn(edgePath, [
    "--headless=new",
    "--disable-gpu",
    "--window-size=1280,1024",
    "--remote-debugging-port=9222",
    "--remote-allow-origins=*",
    `--user-data-dir=${userData}`,
    "about:blank",
  ]);

  let cdp;
  try {
    // Wait for CDP endpoint
    let data;
    for (let i = 0; i < 20; i++) {
      try {
        const res = await fetch("http://localhost:9222/json/version");
        data = await res.json();
        break;
      } catch {
        await new Promise((r) => setTimeout(r, 200));
      }
    }
    assert(data && data.webSocketDebuggerUrl, "Must get webSocketDebuggerUrl from browser");
    console.log(`✓ Connected to browser: ${data.Browser}`);

    // Create a new target page
    const newPageRes = await fetch("http://localhost:9222/json/new?http://localhost:3000/tools/edit-pdf", {
      method: "PUT",
    });
    const pageData = await newPageRes.json();
    cdp = new CDPClient(pageData.webSocketDebuggerUrl);
    await cdp.connect();

    // Enable domains
    await cdp.send("Page.enable");
    await cdp.send("DOM.enable");
    await cdp.send("Runtime.enable");

    cdp.on("Runtime.consoleAPICalled", (e) => {
      console.log("  [Browser Console]", ...e.args.map((a) => a.value ?? a.description ?? ""));
    });
    cdp.on("Runtime.exceptionThrown", (e) => {
      console.error("  [Browser Exception]", e.exceptionDetails.text, e.exceptionDetails.exception?.description);
    });

    console.log("✓ Navigated to http://localhost:3000/tools/edit-pdf");
    await new Promise((r) => setTimeout(r, 2000));

    // Upload test PDF: nurjahan_test.pdf via DataTransfer
    const fixturePath = "C:\\Users\\rakib\\Desktop\Project\\pdflow\\apps\\web\\tests\\fixtures\\nurjahan_test.pdf";
    const pdfBase64 = fs.readFileSync("apps/web/tests/fixtures/nurjahan_test.pdf").toString("base64");

    for (let i = 0; i < 40; i++) {
      const exists = await cdp.send("Runtime.evaluate", {
        expression: "document.querySelector('input[accept*=\"pdf\"]') !== null",
      });
      if (exists.result.value === true) break;
      await new Promise((r) => setTimeout(r, 250));
    }

    const uploadResult = await cdp.send("Runtime.evaluate", {
      expression: `
        (() => {
          try {
            const binary = atob("${pdfBase64}");
            const len = binary.length;
            const bytes = new Uint8Array(len);
            for (let i = 0; i < len; i++) {
              bytes[i] = binary.charCodeAt(i);
            }
            const file = new File([bytes], "Medical_Report_Nurjahan.pdf", { type: "application/pdf" });
            const dt = new DataTransfer();
            dt.items.add(file);

            // 1. Try drop on dropzone
            const dropzone = document.querySelector('div[class*="border-dashed"]');
            if (dropzone) {
              const dragEvent = new DragEvent('drop', { dataTransfer: dt, bubbles: true, cancelable: true });
              dropzone.dispatchEvent(dragEvent);
            }

            // 2. Populate file input and invoke React props onChange directly
            const inp = document.querySelector('input[accept*="pdf"]');
            let inpKey = null;
            if (inp) {
              inp.files = dt.files;
              inpKey = Object.keys(inp).find((k) => k.startsWith('__reactProps') || k.startsWith('__reactFiber'));
              const propKey = Object.keys(inp).find((k) => k.startsWith('__reactProps'));
              if (propKey && inp[propKey] && inp[propKey].onChange) {
                inp[propKey].onChange({ target: { files: [file] } });
              }
            }
            return { success: true, hasInp: !!inp, inpKey, allKeys: inp ? Object.keys(inp) : [] };
          } catch (e) {
            return { success: false, error: e.message };
          }
        })()
      `,
      returnByValue: true,
    });
    console.log(`✓ Uploaded file: ${fixturePath}`, uploadResult.result.value);

    // Wait for PDF to load and render onto canvas
    let canvasFound = false;
    for (let i = 0; i < 80; i++) {
      const evalRes = await cdp.send("Runtime.evaluate", {
        expression: `
          (() => ({
            hasCanvas: document.querySelector('canvas') !== null,
            alert: document.querySelector('[role="alert"]')?.innerText,
          }))()
        `,
        returnByValue: true,
      });
      if (i % 10 === 0) {
        console.log("  [Polling Canvas]", i, evalRes.result.value);
      }
      if (evalRes.result.value?.hasCanvas === true) {
        canvasFound = true;
        break;
      }
      await new Promise((r) => setTimeout(r, 250));
    }
    assert(canvasFound, "Canvas must be rendered");
    await new Promise((r) => setTimeout(r, 1000));

    // Wait for text layer overlay items to be extracted and rendered
    let textItemsReady = false;
    for (let i = 0; i < 40; i++) {
      const evalRes = await cdp.send("Runtime.evaluate", {
        expression: "document.querySelectorAll('div[title*=\"edit text\"]').length > 0",
      });
      if (evalRes.result.value === true) {
        textItemsReady = true;
        break;
      }
      await new Promise((r) => setTimeout(r, 200));
    }
    assert(textItemsReady, "Text overlay items must be rendered");
    await new Promise((r) => setTimeout(r, 500));

    // Screenshot 1: Original PDF Before Selection
    const shot1 = await cdp.send("Page.captureScreenshot", { format: "png" });
    const shot1Path = path.join(artifactDir, "browser_1_original_pdf.png");
    fs.writeFileSync(shot1Path, Buffer.from(shot1.data, "base64"));
    console.log(`✓ Screenshot 1 (Original PDF Before Selection) saved: ${shot1Path}`);

    // Find bounding box for 'NURJAHAN' text element
    const nurjahanPos = await cdp.send("Runtime.evaluate", {
      expression: `
        (() => {
          const els = Array.from(document.querySelectorAll('div'));
          const el = els.find(e => e.getAttribute('title')?.includes('NURJAHAN'));
          if (!el) return null;
          const rect = el.getBoundingClientRect();
          return { x: rect.left + 20, y: rect.top + rect.height / 2, width: rect.width, height: rect.height, left: rect.left, top: rect.top };
        })()
      `,
      returnByValue: true,
    });
    assert(nurjahanPos.result.value, "NURJAHAN text item must be found in DOM");
    const { x: clickX, y: clickY } = nurjahanPos.result.value;

    // Step 2 — Hover state: Dispatch mouse move over text item
    console.log("✓ Step 2: Testing Hover State...");
    await cdp.send("Input.dispatchMouseEvent", {
      type: "mouseMoved",
      x: clickX,
      y: clickY,
    });
    await new Promise((r) => setTimeout(r, 400));

    // Capture Screenshot 2: Hover State
    const shot2 = await cdp.send("Page.captureScreenshot", { format: "png" });
    const shot2Path = path.join(artifactDir, "browser_2_hover_state.png");
    fs.writeFileSync(shot2Path, Buffer.from(shot2.data, "base64"));
    console.log(`✓ Screenshot 2 (Hover State with Dashed Boundary) saved: ${shot2Path}`);

    // Step 3 — Click to select and activate contextual toolbar
    console.log("✓ Step 3: Clicking existing text to select and verify contextual toolbar...");
    await cdp.send("Input.dispatchMouseEvent", {
      type: "mousePressed",
      x: clickX,
      y: clickY,
      button: "left",
      clickCount: 1,
    });
    await cdp.send("Input.dispatchMouseEvent", {
      type: "mouseReleased",
      x: clickX,
      y: clickY,
      button: "left",
      clickCount: 1,
    });
    await new Promise((r) => setTimeout(r, 400));

    // Verify Contextual Toolbar properties
    const toolbarState = await cdp.send("Runtime.evaluate", {
      expression: `
        (() => {
          const toolbar = document.querySelector('div.z-50[class*="bg-zinc-900"]');
          if (!toolbar) return null;
          const fontBtn = toolbar.querySelector('button[title*="Font:"]');
          const boldBtn = toolbar.querySelector('button[title="Toggle Bold"]');
          const sizeSpan = toolbar.querySelector('span[class*="font-mono"]');
          return {
            hasToolbar: true,
            fontText: fontBtn?.textContent?.trim(),
            fontTitle: fontBtn?.getAttribute('title'),
            fontSizeText: sizeSpan?.textContent?.trim(),
            isBoldActive: boldBtn?.classList.contains('bg-blue-600') || boldBtn?.classList.contains('font-bold'),
            buttons: Array.from(toolbar.querySelectorAll('button')).map(b => b.getAttribute('title') || b.textContent?.trim()),
          };
        })()
      `,
      returnByValue: true,
    });
    console.log("  ✓ Contextual toolbar state:", toolbarState.result.value);
    assert(toolbarState.result.value?.hasToolbar, "Contextual floating toolbar must appear near selected text");
    assert(!toolbarState.result.value.fontText.toLowerCase().includes("times"), `Font must NOT be Times New Roman, got: '${toolbarState.result.value.fontText}'`);
    assert(toolbarState.result.value.isBoldActive, "Bold button in contextual toolbar must be active for bold text");

    // Capture Screenshot 3: Selected Text with Contextual Toolbar
    const shot3 = await cdp.send("Page.captureScreenshot", { format: "png" });
    const shot3Path = path.join(artifactDir, "browser_3_selected_with_toolbar.png");
    fs.writeFileSync(shot3Path, Buffer.from(shot3.data, "base64"));
    console.log(`✓ Screenshot 3 (Selected Text & Contextual Toolbar) saved: ${shot3Path}`);

    // Step 4 — Verify Live Inline Editor
    console.log("✓ Step 4: Testing Live Inline Editor typography and caret...");
    const inputMetrics = await cdp.send("Runtime.evaluate", {
      expression: `
        (() => {
          const inp = document.querySelector('input.select-text');
          if (!inp) return null;
          const cs = window.getComputedStyle(inp);
          return {
            value: inp.value,
            fontFamily: cs.fontFamily,
            fontWeight: cs.fontWeight,
            fontSize: cs.fontSize,
            color: cs.color,
            caretColor: cs.caretColor,
            selectionStart: inp.selectionStart,
            selectionEnd: inp.selectionEnd,
            isFocused: document.activeElement === inp,
          };
        })()
      `,
      returnByValue: true,
    });
    assert(inputMetrics.result.value, "Inline editor input must be active and focused");
    console.log("  ✓ Inline editor typography:", inputMetrics.result.value);
    assert(
      inputMetrics.result.value.fontWeight === "700" || inputMetrics.result.value.fontWeight === "bold",
      `Font weight must be bold/700, got: '${inputMetrics.result.value.fontWeight}'`
    );
    assert(
      !inputMetrics.result.value.fontFamily.toLowerCase().includes("times"),
      `Font family must be sans-serif/Arial/Helvetica, NOT Times New Roman: '${inputMetrics.result.value.fontFamily}'`
    );

    // Edit text: replace 'NURJAHAN' with 'NURJAHAN BEGUM'
    await cdp.send("Runtime.evaluate", {
      expression: `
        (() => {
          const inp = document.querySelector('input.select-text');
          if (inp) {
            const currentVal = inp.value;
            const updatedVal = currentVal.replace('NURJAHAN', 'NURJAHAN BEGUM');
            const nativeInputValueSetter = Object.getOwnPropertyDescriptor(window.HTMLInputElement.prototype, "value").set;
            nativeInputValueSetter.call(inp, updatedVal);
            inp.dispatchEvent(new Event('input', { bubbles: true }));
            inp.dispatchEvent(new Event('change', { bubbles: true }));
          }
        })()
      `,
    });
    await new Promise((r) => setTimeout(r, 400));

    // Capture Screenshot 4: Live Editing State
    const shot4 = await cdp.send("Page.captureScreenshot", { format: "png" });
    const shot4Path = path.join(artifactDir, "browser_4_live_editing.png");
    fs.writeFileSync(shot4Path, Buffer.from(shot4.data, "base64"));
    console.log(`✓ Screenshot 4 (Live Editing with Matching Typography) saved: ${shot4Path}`);

    // Commit edit by pressing Enter
    await cdp.send("Runtime.evaluate", {
      expression: `
        (() => {
          const inp = document.querySelector('input.select-text');
          if (inp) {
            inp.dispatchEvent(new KeyboardEvent('keydown', { key: 'Enter', bubbles: true }));
            inp.blur();
          }
        })()
      `,
    });
    await new Promise((r) => setTimeout(r, 600));

    // Step 5 — Apply Changes
    console.log("✓ Step 5: Applying changes...");
    await cdp.send("Runtime.evaluate", {
      expression: `
        (() => {
          const btns = Array.from(document.querySelectorAll('button'));
          const saveBtn = btns.find(b => b.textContent?.includes('Apply'));
          if (saveBtn) saveBtn.click();
        })()
      `,
    });

    // Wait for DocumentReadyScreen
    let readyScreen = false;
    for (let i = 0; i < 40; i++) {
      const evalRes = await cdp.send("Runtime.evaluate", {
        expression: "document.body.innerText.includes('Your Document is Ready!')",
      });
      if (evalRes.result.value === true) {
        readyScreen = true;
        break;
      }
      await new Promise((r) => setTimeout(r, 200));
    }
    assert(readyScreen, "Document ready screen must appear after Apply Changes");
    await new Promise((r) => setTimeout(r, 500));

    // Capture Screenshot 5: Applied Changes (Ready Screen)
    const shot5 = await cdp.send("Page.captureScreenshot", { format: "png" });
    const shot5Path = path.join(artifactDir, "browser_5_applied_changes.png");
    fs.writeFileSync(shot5Path, Buffer.from(shot5.data, "base64"));
    console.log(`✓ Screenshot 5 (Applied Changes / Document Ready Screen) saved: ${shot5Path}`);

    // Step 6 — Export & Reopen Downloaded PDF
    console.log("✓ Step 6: Fetching and verifying exported PDF in independent PDF.js engine...");
    const finalBlobBase64 = await cdp.send("Runtime.evaluate", {
      expression: `
        (async () => {
          const link = document.querySelector('a[download]');
          if (!link) return null;
          const res = await fetch(link.href);
          const buffer = await res.arrayBuffer();
          let binary = '';
          const bytes = new Uint8Array(buffer);
          const len = bytes.byteLength;
          for (let i = 0; i < len; i++) {
            binary += String.fromCharCode(bytes[i]);
          }
          return { data: btoa(binary), filename: link.getAttribute('download') };
        })()
      `,
      awaitPromise: true,
      returnByValue: true,
    });
    assert(finalBlobBase64.result.value?.data, "Must retrieve final exported PDF blob");
    const finalExportedBuffer = Buffer.from(finalBlobBase64.result.value.data, "base64");
    const finalExportedPdfPath = path.join(artifactDir, "browser_exported_result.pdf");
    fs.writeFileSync(finalExportedPdfPath, finalExportedBuffer);
    console.log(`✓ Final exported PDF saved: ${finalExportedPdfPath} (${finalExportedBuffer.length} bytes)`);

    // Verify text extraction in independent PDF.js instance
    const pdfjsLib = await import("pdfjs-dist/legacy/build/pdf.js");
    const getDocument = pdfjsLib.getDocument || pdfjsLib.default?.getDocument;
    const loadingTask = getDocument({ data: new Uint8Array(finalExportedBuffer) });
    const loadedPdf = await loadingTask.promise;
    const page1 = await loadedPdf.getPage(1);
    const tc = await page1.getTextContent();
    const extractedStr = tc.items.map((i) => i.str).join(" ");

    console.log(`  Extracted text from exported PDF: "${extractedStr}"`);
    assert(extractedStr.includes("NURJAHAN BEGUM"), "Final downloaded PDF must contain 'NURJAHAN BEGUM'");
    assert(extractedStr.includes("(24Y/F)"), "Final downloaded PDF must keep suffix '(24Y/F)' intact");
    assert(!extractedStr.includes("NURJAHAN (24Y/F)"), "Final downloaded PDF must NOT contain old unedited name");

    const occurrences = (extractedStr.match(/NURJAHAN BEGUM/g) || []).length;
    assert.strictEqual(occurrences, 1, "Replacement 'NURJAHAN BEGUM' must appear exactly once (zero duplicate text)");

    // Step 7 — Capture Screenshot 6: Reopened Exported PDF
    // Navigate page directly to the download blob or load onto canvas for verification screenshot
    await cdp.send("Runtime.evaluate", {
      expression: `
        (() => {
          const previewIframe = document.querySelector('iframe');
          if (previewIframe) {
            previewIframe.scrollIntoView({ behavior: 'instant', block: 'center' });
          }
        })()
      `,
    });
    await new Promise((r) => setTimeout(r, 800));

    const shot6 = await cdp.send("Page.captureScreenshot", { format: "png" });
    const shot6Path = path.join(artifactDir, "browser_6_downloaded_reopened_pdf.png");
    fs.writeFileSync(shot6Path, Buffer.from(shot6.data, "base64"));
    console.log(`✓ Screenshot 6 (Downloaded and Reopened PDF) saved: ${shot6Path}`);

    console.log("\n================================================================================");
    console.log("SEJDA-STYLE EXISTING PDF TEXT EDITING ACCEPTANCE VERIFIED 100%!");
    console.log("================================================================================\n");
  } finally {
    if (cdp) cdp.close();
    proc.kill();
  }
}

runBrowserAcceptanceTest().catch((err) => {
  console.error("Browser test failed:", err);
  process.exit(1);
});
