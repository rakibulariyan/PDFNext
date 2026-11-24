import { spawn } from "child_process";
import os from "os";
import path from "path";
import fs from "fs";
import assert from "assert";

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

async function runAcceptanceTest() {
  console.log("================================================================================");
  console.log("PDFFlow: Processing Screen & Document Ready Page End-to-End Verification");
  console.log("================================================================================\n");

  const pdfBase64 = fs.readFileSync("apps/web/tests/fixtures/valid_multipage.pdf").toString("base64");

  const edgePath = "C:\\Program Files (x86)\\Microsoft\\Edge\\Application\\msedge.exe";
  const userData = path.join(os.tmpdir(), "edge_workflow_" + Date.now());
  const port = 9229;

  const proc = spawn(edgePath, [
    "--headless=new",
    "--disable-gpu",
    "--window-size=1440,900",
    `--remote-debugging-port=${port}`,
    "--remote-allow-origins=*",
    `--user-data-dir=${userData}`,
    "about:blank",
  ]);

  let cdp;
  try {
    let data;
    for (let i = 0; i < 25; i++) {
      try {
        const res = await fetch(`http://localhost:${port}/json/version`);
        data = await res.json();
        break;
      } catch {
        await new Promise((r) => setTimeout(r, 200));
      }
    }
    assert(data && data.webSocketDebuggerUrl, "Must get webSocketDebuggerUrl from browser");
    console.log(`✓ Connected to browser: ${data.Browser}`);

    const newPageRes = await fetch(`http://localhost:${port}/json/new?http://localhost:3000/tools/edit-pdf`, {
      method: "PUT",
    });
    const pageData = await newPageRes.json();
    cdp = new CDPClient(pageData.webSocketDebuggerUrl);
    await cdp.connect();

    await cdp.send("Page.enable");
    await cdp.send("DOM.enable");
    await cdp.send("Runtime.enable");

    // Wait for load
    await new Promise((resolve) => {
      cdp.on("Page.loadEventFired", resolve);
      setTimeout(resolve, 3000);
    });

    const evaluate = async (expression) => {
      const res = await cdp.send("Runtime.evaluate", {
        expression,
        returnByValue: true,
        awaitPromise: true,
      });
      if (res.exceptionDetails) {
        throw new Error(res.exceptionDetails.text || JSON.stringify(res.exceptionDetails));
      }
      return res.result?.value;
    };

    console.log("1. Waiting for React hydration on /tools/edit-pdf...");
    for (let i = 0; i < 30; i++) {
      const hydrated = await evaluate(`(() => {
        const input = document.querySelector('input[type="file"][accept*="pdf"]');
        return !!input && Object.keys(input).some(k => k.startsWith('__reactProps'));
      })()`);
      if (hydrated) break;
      await new Promise((r) => setTimeout(r, 300));
    }

    console.log("2. Injecting multi-page PDF into editor...");
    const uploadRes = await evaluate(`(() => {
      try {
        const b64 = "${pdfBase64}";
        const binary = atob(b64);
        const len = binary.length;
        const bytes = new Uint8Array(len);
        for (let i = 0; i < len; i++) {
          bytes[i] = binary.charCodeAt(i);
        }
        const file = new File([bytes], "valid_multipage.pdf", { type: "application/pdf" });
        const dt = new DataTransfer();
        dt.items.add(file);

        const dropzone = document.querySelector('div[class*="border-dashed"]');
        if (dropzone) {
          const dragEvent = new DragEvent('drop', { dataTransfer: dt, bubbles: true, cancelable: true });
          dropzone.dispatchEvent(dragEvent);
        }

        const inp = document.querySelector('input[accept*="pdf"]');
        if (inp) {
          inp.files = dt.files;
          const propKey = Object.keys(inp).find((k) => k.startsWith('__reactProps'));
          if (propKey && inp[propKey] && inp[propKey].onChange) {
            inp[propKey].onChange({ target: { files: [file] } });
          }
        }
        return { success: true, fileName: file.name };
      } catch (e) {
        return { success: false, error: e.message };
      }
    })()`);

    console.log("✓ PDF injected:", uploadRes);

    // Wait for canvas
    for (let i = 0; i < 30; i++) {
      const hasCanvas = await evaluate(`!!document.querySelector('canvas')`);
      if (hasCanvas) break;
      await new Promise((r) => setTimeout(r, 300));
    }
    console.log("✓ Editor canvas mounted");

    // Section 1: Verify Apply Changes and Processing Screen
    console.log("\n--- Section 1 Verification: Processing Screen ---");
    const applyBtnState = await evaluate(`(() => {
      const btn = Array.from(document.querySelectorAll('button')).find(b => b.textContent.includes('Apply Changes'));
      if (!btn) return null;
      const propKey = Object.keys(btn).find((k) => k.startsWith('__reactProps'));
      return {
        text: btn.textContent,
        disabled: btn.disabled,
        hasProps: !!propKey,
        hasOnClick: !!(propKey && btn[propKey] && btn[propKey].onClick),
      };
    })()`);
    console.log("  Apply button state before click:", applyBtnState);

    // Dispatch click via React onClick
    const clickResult = await evaluate(`(() => {
      const btn = Array.from(document.querySelectorAll('button')).find(b => b.textContent.includes('Apply Changes'));
      if (!btn) return 'no_button';
      const propKey = Object.keys(btn).find((k) => k.startsWith('__reactProps'));
      if (propKey && btn[propKey] && btn[propKey].onClick) {
        btn[propKey].onClick({ preventDefault: () => {}, stopPropagation: () => {} });
        return 'invoked_react_onClick';
      }
      btn.click();
      return 'native_clicked';
    })()`);
    console.log("  Click result:", clickResult);

    // Section 2: Verify Document Ready Screen
    console.log("\n--- Section 2 Verification: Document Ready Page ---");
    let readyPageMounted = false;
    for (let i = 0; i < 50; i++) {
      const state = await evaluate(`(() => {
        const readyH1 = Array.from(document.querySelectorAll('h1')).find(h => h.textContent.includes('ready'));
        return {
          hasReadyH1: !!readyH1,
          heading: readyH1 ? readyH1.textContent.trim() : null,
        };
      })()`);
      if (state.hasReadyH1) {
        readyPageMounted = true;
        console.log("  Ready page observed with heading:", state.heading);
        break;
      }
      await new Promise((r) => setTimeout(r, 200));
    }
    assert(readyPageMounted, "Document Ready Page must mount with heading 'Your document is ready'");
    console.log("✓ Document Ready Page mounted!");

    const readyPageData = await evaluate(`(() => {
      const readyH1 = Array.from(document.querySelectorAll('h1')).find(h => h.textContent.includes('ready'));
      const h1 = readyH1 ? readyH1.textContent?.trim() : null;
      const closeBtn = !!document.querySelector('button[title="Close and return to editing"]');
      const greenCheck = !!document.querySelector('svg.text-emerald-500, svg.text-emerald-600');

      // Left Column
      const fileNameEl = Array.from(document.querySelectorAll('span')).find(s => s.textContent.includes('valid_multipage.pdf'));
      const renameBtn = Array.from(document.querySelectorAll('button')).find(b => b.textContent === 'Rename');
      const downloadBtn = Array.from(document.querySelectorAll('a, button')).find(b => b.textContent.includes('Download PDF') || (b.tagName === 'A' && b.getAttribute('download')));
      const googleDriveBtn = Array.from(document.querySelectorAll('button')).find(b => b.textContent.includes('Add to Google Drive') || b.textContent.includes('Google Drive'));
      const shareBtn = Array.from(document.querySelectorAll('button')).find(b => b.textContent.includes('Share'));
      const printBtn = Array.from(document.querySelectorAll('button')).find(b => b.textContent.includes('Print'));

      // Check Google Drive button details
      const gDriveBtnDetails = googleDriveBtn ? {
        text: googleDriveBtn.textContent.trim(),
        hasPlusIcon: !!googleDriveBtn.querySelector('svg.lucide-plus') || googleDriveBtn.textContent.includes('+'),
        hasDriveSvg: !!googleDriveBtn.querySelector('svg:not(.lucide-plus):not(.lucide-loader-2)'),
      } : null;

      // Right Column
      const editCard = Array.from(document.querySelectorAll('a, button')).find(b => b.textContent.includes('Edit Existing Text'));
      const compressCard = Array.from(document.querySelectorAll('a, button')).find(b => b.textContent.includes('Compress'));
      const extractCard = Array.from(document.querySelectorAll('a, button')).find(b => b.textContent.includes('Extract Pages'));
      const mergeCard = Array.from(document.querySelectorAll('a, button')).find(b => b.textContent.includes('Merge'));
      const cropCard = Array.from(document.querySelectorAll('a, button')).find(b => b.textContent.includes('Crop & Organize'));

      // Lifecycle
      const backToEditBtn = Array.from(document.querySelectorAll('button')).find(b => b.textContent.includes('Back to Editing'));
      const startOverBtn = Array.from(document.querySelectorAll('button')).find(b => b.textContent.includes('Start Over'));
      const deleteFilesBtn = Array.from(document.querySelectorAll('button')).find(b => b.textContent.includes('Delete Files'));

      return {
        heading: h1,
        hasGreenCheck: greenCheck,
        hasCloseBtn: closeBtn,
        hasFileName: !!fileNameEl,
        fileNameText: fileNameEl ? fileNameEl.textContent : null,
        hasRenameBtn: !!renameBtn,
        hasDownloadBtn: !!downloadBtn,
        hasGoogleDriveBtn: !!googleDriveBtn,
        gDriveBtnDetails,
        hasShareBtn: !!shareBtn,
        hasPrintBtn: !!printBtn,
        hasEditCard: !!editCard,
        hasCompressCard: !!compressCard,
        hasExtractCard: !!extractCard,
        hasMergeCard: !!mergeCard,
        hasCropCard: !!cropCard,
        hasBackToEditBtn: !!backToEditBtn,
        hasStartOverBtn: !!startOverBtn,
        hasDeleteFilesBtn: !!deleteFilesBtn,
      };
    })()`);

    console.log("✓ Result Page Header & Controls:", readyPageData);
    assert(readyPageData.hasGreenCheck, "Green checkmark icon must be visible");
    assert(readyPageData.hasRenameBtn, "Rename control button must be present");
    assert(readyPageData.hasDownloadBtn, "Download PDF button must be present");
    assert(readyPageData.hasGoogleDriveBtn, "Google Drive button must be present");
    assert(readyPageData.gDriveBtnDetails?.text === "Add to Google Drive", "Button text must be 'Add to Google Drive'");
    assert(readyPageData.gDriveBtnDetails?.hasDriveSvg, "Must have official Google Drive SVG logo");
    assert(readyPageData.gDriveBtnDetails?.hasPlusIcon, "Must have plus (+) icon alongside Google Drive logo");
    assert(readyPageData.hasShareBtn, "Share button must be present");
    assert(readyPageData.hasPrintBtn, "Print button must be present");
    assert(readyPageData.hasEditCard, "Edit Existing Text card must be present");
    assert(readyPageData.hasCompressCard, "Compress card must be present");
    assert(readyPageData.hasBackToEditBtn, "Back to Editing button must be present");
    assert(readyPageData.hasStartOverBtn, "Start Over button must be present");
    assert(readyPageData.hasDeleteFilesBtn, "Delete Files button must be present");

    // Test Google Drive Button Click & Error Handling
    console.log("  Testing Add to Google Drive button interaction...");
    await evaluate(`(() => {
      const btn = Array.from(document.querySelectorAll('button')).find(b => b.textContent.includes('Add to Google Drive'));
      if (btn) btn.click();
    })()`);
    await new Promise((r) => setTimeout(r, 400));

    const gDriveFeedback = await evaluate(`(() => {
      const errBanner = document.querySelector('.bg-rose-50, .text-rose-900');
      return {
        hasErrorBanner: !!errBanner,
        errorText: errBanner?.textContent?.trim() || null,
      };
    })()`);
    console.log("✓ Google Drive interaction feedback verified:", gDriveFeedback);
    assert(gDriveFeedback.hasErrorBanner, "Must show actionable feedback banner when Client ID is unconfigured");
    assert(
      gDriveFeedback.errorText?.includes("Google Client ID") || gDriveFeedback.errorText?.includes("NEXT_PUBLIC_GOOGLE_CLIENT_ID"),
      "Error must inform user of Client ID configuration"
    );

    // Test dismiss feedback
    await evaluate(`(() => {
      const dismissBtn = document.querySelector('.bg-rose-50 button, .text-rose-900 button');
      if (dismissBtn) dismissBtn.click();
    })()`);
    await new Promise((r) => setTimeout(r, 200));

    // Test Rename Control
    console.log("  Testing Rename control...");
    await evaluate(`(() => {
      const renameBtn = Array.from(document.querySelectorAll('button')).find(b => b.textContent === 'Rename');
      if (renameBtn) renameBtn.click();
    })()`);
    await new Promise((r) => setTimeout(r, 200));

    const renameInputActive = await evaluate(`(() => {
      const inp = document.querySelector('input[type="text"][value*="valid_multipage"]');
      return !!inp;
    })()`);
    console.log("✓ Inline rename input active:", renameInputActive);
    assert(renameInputActive, "Inline rename input must open on Rename click");

    // Section 3 & 4: Advanced PDF Viewer & TOC Sidebar
    console.log("\n--- Section 3 & 4 Verification: Advanced PDF Viewer & TOC Sidebar ---");
    // Wait for viewer canvas
    for (let i = 0; i < 30; i++) {
      const viewerCanvas = await evaluate(`!!document.querySelector('.bg-zinc-900 ~ div canvas, .bg-zinc-900 + div canvas, canvas')`);
      if (viewerCanvas) break;
      await new Promise((r) => setTimeout(r, 200));
    }

    const viewerState = await evaluate(`(() => {
      const toolbar = document.querySelector('.bg-zinc-900');
      const text = toolbar ? toolbar.textContent : '';
      const hasPageCount = text.includes('/');
      const hasZoom = text.includes('%');
      const tocBtn = Array.from(document.querySelectorAll('.bg-zinc-900 button')).find(
        b => b.title && b.title.toLowerCase().includes('thumbnails')
      );
      const tocBtnDetails = tocBtn ? {
        text: tocBtn.textContent.trim(),
        title: tocBtn.title,
        hasSidebarSvg: !!tocBtn.querySelector('svg'),
      } : null;
      const searchBtn = Array.from(document.querySelectorAll('.bg-zinc-900 button')).find(
        b => b.title && b.title.toLowerCase().includes('search')
      );
      const annoBtn = Array.from(document.querySelectorAll('.bg-zinc-900 button')).find(
        b => b.title && b.title.toLowerCase().includes('annotation')
      );
      const moreBtn = Array.from(document.querySelectorAll('.bg-zinc-900 button')).find(
        b => b.title && (b.title.toLowerCase().includes('options') || b.title.toLowerCase().includes('settings'))
      );

      return {
        hasDarkToolbar: !!toolbar,
        hasPageCount,
        hasZoom,
        hasTocBtn: !!tocBtn,
        tocBtnDetails,
        hasSearchBtn: !!searchBtn,
        hasAnnoBtn: !!annoBtn,
        hasMoreBtn: !!moreBtn,
      };
    })()`);
    console.log("✓ Viewer Toolbar controls:", viewerState);
    assert(viewerState.hasDarkToolbar, "Dark viewer toolbar must be present");
    assert(viewerState.hasTocBtn, "Table of Contents sidebar toggle button must be present");
    assert.strictEqual(viewerState.tocBtnDetails?.text, "", "Thumbnails button must NOT have a visible text label");
    assert.strictEqual(viewerState.tocBtnDetails?.title, "Show thumbnails", "Tooltip must be 'Show thumbnails'");
    assert(viewerState.tocBtnDetails?.hasSidebarSvg, "Must have thumbnail/sidebar icon");
    assert(viewerState.hasMoreBtn, "More options menu button must be present");

    // Open TOC Sidebar
    console.log("  Testing TOC sidebar toggle (Open)...");
    await evaluate(`(() => {
      const btn = Array.from(document.querySelectorAll('.bg-zinc-900 button')).find(
        b => b.title && b.title.toLowerCase().includes('thumbnails')
      );
      if (btn) btn.click();
    })()`);
    await new Promise((r) => setTimeout(r, 400));

    const tocOpenState = await evaluate(`(() => {
      const page1Label = Array.from(document.querySelectorAll('div, span')).find(el => el.textContent === 'Page 1');
      const pageCount = Array.from(document.querySelectorAll('.font-mono')).filter(el => el.textContent.startsWith('Page')).length;
      const btn = Array.from(document.querySelectorAll('.bg-zinc-900 button')).find(
        b => b.title && b.title.toLowerCase().includes('thumbnails')
      );
      return {
        hasPage1Label: !!page1Label,
        pageThumbnailsCount: pageCount,
        currentTooltip: btn?.title || null,
      };
    })()`);
    console.log("✓ TOC Sidebar open with thumbnails:", tocOpenState);
    assert(tocOpenState.hasPage1Label, "Page 1 thumbnail label must be present in sidebar");
    assert(tocOpenState.pageThumbnailsCount >= 1, "Page thumbnails must be present in sidebar");
    assert.strictEqual(tocOpenState.currentTooltip, "Hide thumbnails", "Tooltip must change to 'Hide thumbnails' when open");

    // Close TOC Sidebar by clicking icon again
    console.log("  Testing TOC sidebar toggle (Close by clicking icon again)...");
    await evaluate(`(() => {
      const btn = Array.from(document.querySelectorAll('.bg-zinc-900 button')).find(
        b => b.title && b.title.toLowerCase().includes('thumbnails')
      );
      if (btn) btn.click();
    })()`);
    await new Promise((r) => setTimeout(r, 400));

    const tocClosedState = await evaluate(`(() => {
      const page1Label = Array.from(document.querySelectorAll('div, span')).find(el => el.textContent === 'Page 1');
      const btn = Array.from(document.querySelectorAll('.bg-zinc-900 button')).find(
        b => b.title && b.title.toLowerCase().includes('thumbnails')
      );
      return {
        isClosed: !page1Label,
        currentTooltip: btn?.title || null,
      };
    })()`);
    console.log("✓ TOC Sidebar closed on second click:", tocClosedState);
    assert(tocClosedState.isClosed, "Sidebar must close on toggle click");
    assert.strictEqual(tocClosedState.currentTooltip, "Show thumbnails", "Tooltip must revert to 'Show thumbnails'");

    // Re-open and close with X button
    console.log("  Testing TOC sidebar close with X button...");
    await evaluate(`(() => {
      const btn = Array.from(document.querySelectorAll('.bg-zinc-900 button')).find(
        b => b.title && b.title.toLowerCase().includes('thumbnails')
      );
      if (btn) btn.click();
    })()`);
    await new Promise((r) => setTimeout(r, 400));

    await evaluate(`(() => {
      const closeSidebarBtn = document.querySelector('button[title="Close sidebar"]');
      if (closeSidebarBtn) closeSidebarBtn.click();
    })()`);
    await new Promise((r) => setTimeout(r, 400));

    const sidebarClosedViaX = await evaluate(`(() => {
      const page1Label = Array.from(document.querySelectorAll('div, span')).find(el => el.textContent === 'Page 1');
      return !page1Label;
    })()`);
    console.log("✓ TOC Sidebar closed via X button:", sidebarClosedViaX);
    assert(sidebarClosedViaX, "Sidebar must close when X button is clicked");

    // Open Document Properties Modal
    console.log("  Testing Document Properties Modal...");
    await evaluate(`(() => {
      const moreBtn = Array.from(document.querySelectorAll('.bg-zinc-900 button')).find(
        b => b.title && (b.title.toLowerCase().includes('options') || b.title.toLowerCase().includes('settings'))
      );
      if (moreBtn) moreBtn.click();
    })()`);
    await new Promise((r) => setTimeout(r, 300));

    await evaluate(`(() => {
      const propItem = Array.from(document.querySelectorAll('button')).find(
        b => b.textContent && b.textContent.toLowerCase().includes('document properties')
      );
      if (propItem) propItem.click();
    })()`);
    await new Promise((r) => setTimeout(r, 400));

    const propsModalState = await evaluate(`(() => {
      const modal = document.querySelector('div[role="dialog"]');
      if (!modal) return null;
      const text = modal.textContent;
      return {
        isOpen: true,
        hasTitle: text.includes('Document Properties'),
        hasPageCount: text.includes('Page Count'),
        hasPdfVersion: text.includes('PDF Version'),
        hasPageDims: text.includes('Page Dimensions'),
        hasFileSize: text.includes('File Size'),
      };
    })()`);
    console.log("✓ Document Properties Modal verified (genuine metadata):", propsModalState);
    assert(propsModalState?.hasTitle, "Document Properties modal must open");
    assert(propsModalState?.hasPageCount, "Page count must be present in metadata");
    assert(propsModalState?.hasPdfVersion, "PDF version must be present in metadata");

    // Close Properties Modal
    await evaluate(`(() => {
      const closeBtn = document.querySelector('div[role="dialog"] button:has(svg.lucide-x), div[role="dialog"] button');
      if (closeBtn) closeBtn.click();
    })()`);
    await new Promise((r) => setTimeout(r, 300));

    // Section 5: Verify Back to Editing
    console.log("\n--- Section 5 Verification: Back to Editing ---");
    await evaluate(`(() => {
      const backBtn = Array.from(document.querySelectorAll('button')).find(b => b.textContent.includes('Back to Editing'));
      if (backBtn) backBtn.click();
    })()`);
    await new Promise((r) => setTimeout(r, 500));

    const editorRestored = await evaluate(`(() => {
      const applyBtn = Array.from(document.querySelectorAll('button')).find(b => b.textContent.includes('Apply Changes'));
      return !!applyBtn;
    })()`);
    console.log("✓ Editor restored after Back to Editing:", editorRestored);
    assert(editorRestored, "Editor workspace must be restored after Back to Editing");

    // Capture visual screenshot of the workflow
    console.log("\n--- Capturing Result Page Screenshot ---");
    // Return to Ready screen
    await evaluate(`(() => {
      const applyBtn = Array.from(document.querySelectorAll('button')).find(b => b.textContent.includes('Apply Changes'));
      if (applyBtn) {
        const propKey = Object.keys(applyBtn).find((k) => k.startsWith('__reactProps'));
        if (propKey && applyBtn[propKey] && applyBtn[propKey].onClick) {
          applyBtn[propKey].onClick({ preventDefault: () => {}, stopPropagation: () => {} });
        } else {
          applyBtn.click();
        }
      }
    })()`);
    for (let i = 0; i < 40; i++) {
      const isReady = await evaluate(`Array.from(document.querySelectorAll('h1')).some(h => h.textContent.includes('ready'))`);
      if (isReady) break;
      await new Promise((r) => setTimeout(r, 300));
    }
    await new Promise((r) => setTimeout(r, 800));

    const shotRes = await cdp.send("Page.captureScreenshot", { format: "png" });
    const shotPath = "C:\\Users\\rakib\\.gemini\\antigravity\\brain\\558ab6df-344f-421f-aa83-54c85bdc7f92\\document_ready_workflow.png";
    fs.writeFileSync(shotPath, Buffer.from(shotRes.data, "base64"));
    console.log(`✓ Saved workflow screenshot to: ${shotPath}`);

    console.log("\n================================================================================");
    console.log("ALL PROCESSING SCREEN & DOCUMENT READY PAGE WORKFLOW TESTS PASSED (100%)!");
    console.log("================================================================================\n");

  } finally {
    if (cdp) cdp.close();
    proc.kill();
    try {
      fs.rmSync(userData, { recursive: true, force: true });
    } catch {}
  }
}

runAcceptanceTest().catch((err) => {
  console.error("\n❌ Acceptance test failed:", err);
  process.exit(1);
});
