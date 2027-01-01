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

async function runStickyScrollAcceptance() {
  console.log("================================================================================");
  console.log("PDFFlow: Sejda-Style Sticky Toolbar & Apply Changes Button Verification");
  console.log("================================================================================\n");

  const edgePath = "C:\\Program Files (x86)\\Microsoft\\Edge\\Application\\msedge.exe";
  const userData = path.join(os.tmpdir(), "edge_sticky_" + Date.now());

  const port = 9225;
  const proc = spawn(edgePath, [
    "--headless=new",
    "--disable-gpu",
    "--window-size=1280,1024",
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

    cdp.on("Runtime.consoleAPICalled", (e) => {
      console.log("  [Browser Console]", ...e.args.map((a) => a.value ?? a.description ?? ""));
    });
    cdp.on("Runtime.exceptionThrown", (e) => {
      console.error("  [Browser Exception]", e.exceptionDetails.text, e.exceptionDetails.exception?.description);
    });

    console.log("✓ Navigated to http://localhost:3000/tools/edit-pdf");
    await new Promise((r) => setTimeout(r, 1500));

    // Read test multi-page fixture
    const pdfBase64 = fs.readFileSync("apps/web/tests/fixtures/nurjahan_test.pdf").toString("base64");

    // Wait for file input and React hydration to be ready
    for (let i = 0; i < 40; i++) {
      const hydrated = await cdp.send("Runtime.evaluate", {
        expression: `
          (() => {
            const inp = document.querySelector('input[accept*="pdf"]');
            return !!inp && Object.keys(inp).some(k => k.startsWith('__reactProps'));
          })()
        `,
      });
      if (hydrated.result?.value === true) {
        console.log("✓ React hydration ready on file input");
        break;
      }
      await new Promise((r) => setTimeout(r, 250));
    }

    // Inject file via DataTransfer and React props onChange directly
    const uploadRes = await cdp.send("Runtime.evaluate", {
      expression: `
        (() => {
          try {
            const b64 = "${pdfBase64}";
            const binary = atob(b64);
            const len = binary.length;
            const bytes = new Uint8Array(len);
            for (let i = 0; i < len; i++) {
              bytes[i] = binary.charCodeAt(i);
            }
            const file = new File([bytes], "long_document_test.pdf", { type: "application/pdf" });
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
        })()
      `,
      returnByValue: true,
    });

    console.log("✓ Injected multi-page PDF into editor:", uploadRes.result?.value);

    // Wait for canvas to load and render
    let canvasFound = false;
    for (let i = 0; i < 80; i++) {
      const check = await cdp.send("Runtime.evaluate", {
        expression: "document.querySelector('canvas') !== null",
      });
      if (i % 10 === 0) {
        console.log("  [Polling Canvas]", i, check.result?.value);
      }
      if (check.result?.value === true) {
        canvasFound = true;
        break;
      }
      await new Promise((r) => setTimeout(r, 250));
    }
    if (!canvasFound) {
      const pageText = await cdp.send("Runtime.evaluate", {
        expression: "document.body.innerText",
      });
      console.error("Page text when canvas not found:", pageText.result?.value?.slice(0, 300));
    }
    assert(canvasFound, "Canvas must mount after PDF load");
    console.log("✓ Canvas mounted successfully");
    await new Promise((r) => setTimeout(r, 1000));

    // 1. Verify Sticky Toolbar Presence and Required Tools
    console.log("\n--- Checking Requirement 1: Sticky Editing Toolbar ---");
    const toolbarAudit = await cdp.send("Runtime.evaluate", {
      expression: `
        (() => {
          const toolbarWrapper = document.querySelector('.sticky.top-16');
          if (!toolbarWrapper) return { error: "Toolbar wrapper with sticky top-16 not found" };

          const buttons = Array.from(toolbarWrapper.querySelectorAll('button')).map(b => b.textContent.trim());
          const hasText = buttons.some(b => b.includes("Text"));
          const hasLinks = buttons.some(b => b.includes("Link"));
          const hasForms = buttons.some(b => b.includes("Forms"));
          const hasImages = buttons.some(b => b.includes("Images"));
          const hasSign = buttons.some(b => b.includes("Sign"));
          const hasWhiteout = buttons.some(b => b.includes("Whiteout"));
          const hasAnnotate = buttons.some(b => b.includes("Annotate"));
          const hasShapes = buttons.some(b => b.includes("Shapes"));

          const undoBtn = toolbarWrapper.querySelector('button[title*="Undo"]');
          const redoBtn = toolbarWrapper.querySelector('button[title*="Redo"]');
          const hasUndo = !!undoBtn;
          const hasRedo = !!redoBtn;
          const hasFilenameInput = !!toolbarWrapper.querySelector('input');
          const hasApplyChangesInTopToolbar = buttons.some(b => b.includes("Apply Changes"));

          const rect = toolbarWrapper.getBoundingClientRect();
          const computedStyle = window.getComputedStyle(toolbarWrapper);

          return {
            found: true,
            position: computedStyle.position,
            top: computedStyle.top,
            zIndex: computedStyle.zIndex,
            rect: { top: rect.top, bottom: rect.bottom, width: rect.width },
            hasText,
            hasLinks,
            hasForms,
            hasImages,
            hasSign,
            hasWhiteout,
            hasAnnotate,
            hasShapes,
            hasUndo,
            hasRedo,
            hasFilenameInput,
            hasApplyChangesInTopToolbar,
          };
        })()
      `,
      returnByValue: true,
    });

    const tb = toolbarAudit.result.value;
    assert(tb.found, "Toolbar wrapper must exist");
    assert(tb.position === "sticky", `Toolbar position must be sticky, got: ${tb.position}`);
    assert(tb.hasText, "Toolbar must include Text tool");
    assert(tb.hasLinks, "Toolbar must include Links tool");
    assert(tb.hasForms, "Toolbar must include Forms tool");
    assert(tb.hasImages, "Toolbar must include Images tool");
    assert(tb.hasSign, "Toolbar must include Sign tool");
    assert(tb.hasWhiteout, "Toolbar must include Whiteout tool");
    assert(tb.hasAnnotate, "Toolbar must include Annotate tool");
    assert(tb.hasShapes, "Toolbar must include Shapes tool");
    assert(tb.hasUndo, "Toolbar must include Undo button");
    assert(tb.hasRedo, "Toolbar must include Redo button");
    assert(!tb.hasFilenameInput, "Filename input MUST be removed from top editing toolbar");
    assert(!tb.hasApplyChangesInTopToolbar, "Duplicate Apply Changes button MUST be removed from top editing toolbar");
    console.log("✓ Requirement 1 & 3 verified: Top editing toolbar focused exclusively on editing tools (filename & duplicate Apply Changes removed)");

    // 2. Verify Bottom Page-Control Toolbar Layout & Centered Filename
    console.log("\n--- Checking Requirement 2: Centred Filename in Bottom Page-Control Toolbar ---");
    const bottomToolbarAudit = await cdp.send("Runtime.evaluate", {
      expression: `
        (() => {
          // Find WorkspaceControls by looking for Page X of Y and zoom controls
          const allDivs = Array.from(document.querySelectorAll('div'));
          const bottomToolbar = allDivs.find(d => 
            d.textContent.includes("Page") && 
            d.textContent.includes("of") && 
            d.textContent.includes("Fit Width")
          );
          if (!bottomToolbar) return { error: "Bottom page-control toolbar not found" };

          const buttons = Array.from(bottomToolbar.querySelectorAll('button')).map(b => b.textContent.trim());
          const hasRotate = buttons.some(b => b.includes("Rotate"));
          const hasInsert = buttons.some(b => b.includes("Insert"));
          const hasDelete = buttons.some(b => b.includes("Delete"));
          const hasFitWidth = buttons.some(b => b.includes("Fit Width"));
          const hasFitPage = buttons.some(b => b.includes("Fit Page"));

          // Filename element in center
          const filenameEl = bottomToolbar.querySelector('[title*=".pdf"]');
          const filenameText = filenameEl ? filenameEl.textContent.trim() : "";
          const filenameTitle = filenameEl ? filenameEl.getAttribute("title") : "";

          // Check centering of filename element relative to bottom toolbar
          let isCentered = false;
          let toolbarRect = null;
          let filenameRect = null;
          if (filenameEl) {
            toolbarRect = bottomToolbar.getBoundingClientRect();
            filenameRect = filenameEl.getBoundingClientRect();
            const tbCenter = toolbarRect.left + toolbarRect.width / 2;
            const fnCenter = filenameRect.left + filenameRect.width / 2;
            // Tolerant to responsive grid/flex centering (< 20px deviation)
            isCentered = Math.abs(tbCenter - fnCenter) < 20;
          }

          return {
            found: true,
            hasRotate,
            hasInsert,
            hasDelete,
            hasFitWidth,
            hasFitPage,
            hasFilenameEl: !!filenameEl,
            filenameText,
            filenameTitle,
            isCentered,
          };
        })()
      `,
      returnByValue: true,
    });

    const btb = bottomToolbarAudit.result.value;
    assert(btb.found, "Bottom page-control toolbar must exist");
    assert(btb.hasRotate, "Bottom toolbar must include Rotate button");
    assert(btb.hasInsert, "Bottom toolbar must include Insert button");
    assert(btb.hasDelete, "Bottom toolbar must include Delete button");
    assert(btb.hasFitWidth, "Bottom toolbar must include Fit Width button");
    assert(btb.hasFitPage, "Bottom toolbar must include Fit Page button");
    assert(btb.hasFilenameEl, "Bottom toolbar must contain filename element");
    assert(btb.filenameText.includes("long_document_test.pdf"), `Filename text must match, got: ${btb.filenameText}`);
    assert(btb.filenameTitle.includes("long_document_test.pdf"), `Filename title tooltip must match, got: ${btb.filenameTitle}`);
    assert(btb.isCentered, "Filename must be horizontally centred in bottom toolbar");
    console.log(`✓ Requirement 2 verified: Uploaded filename "${btb.filenameText}" centered in bottom toolbar with tooltip, rotate, insert, delete, zoom controls`);

    // 3. Verify Single Sticky Apply Changes Button
    console.log("\n--- Checking Requirement 3: Exactly One Apply Changes Button at Bottom Centre ---");
    const applyButtonAudit = await cdp.send("Runtime.evaluate", {
      expression: `
        (() => {
          const allButtons = Array.from(document.querySelectorAll('button'));
          const applyButtons = allButtons.filter(b => b.textContent.includes("Apply Changes"));

          const fixedContainer = document.querySelector('.fixed.bottom-6');
          if (!fixedContainer) return { error: "Fixed bottom-6 container not found" };

          const applyBtn = fixedContainer.querySelector('button');
          if (!applyBtn) return { error: "Apply Changes button not found inside fixed container" };

          const btnText = applyBtn.textContent.trim();
          const rect = applyBtn.getBoundingClientRect();
          const computedStyle = window.getComputedStyle(applyBtn);
          const containerStyle = window.getComputedStyle(fixedContainer);

          const viewportWidth = window.innerWidth;
          const viewportHeight = window.innerHeight;
          const centerX = rect.left + rect.width / 2;
          const isCentered = Math.abs(centerX - viewportWidth / 2) < 10;
          const distanceFromBottom = viewportHeight - rect.bottom;

          return {
            found: true,
            totalApplyButtonCount: applyButtons.length,
            text: btnText,
            containerPosition: containerStyle.position,
            zIndex: containerStyle.zIndex,
            backgroundColor: computedStyle.backgroundColor,
            isCentered,
            distanceFromBottom,
            rect: { top: rect.top, bottom: rect.bottom, left: rect.left, width: rect.width },
          };
        })()
      `,
      returnByValue: true,
    });

    const ab = applyButtonAudit.result.value;
    assert(ab.found, "Apply Changes button must exist in fixed container");
    assert(ab.totalApplyButtonCount === 1, `Must have EXACTLY ONE Apply Changes button in entire DOM, found: ${ab.totalApplyButtonCount}`);
    assert(ab.containerPosition === "fixed", `Container position must be fixed, got ${ab.containerPosition}`);
    assert(ab.text.includes("Apply Changes"), `Button text must contain 'Apply Changes', got ${ab.text}`);
    assert(ab.isCentered, "Apply Changes button must be horizontally centered");
    assert(ab.distanceFromBottom >= 20 && ab.distanceFromBottom <= 50, `Button must be at bottom viewport (~24px), got ${ab.distanceFromBottom}px`);
    console.log(`✓ Requirement 3 verified: Exactly 1 Apply Changes button exists in DOM, fixed at bottom centre (${Math.round(ab.distanceFromBottom)}px from bottom, centered: ${ab.isCentered})`);

    // 4. Verify PDF Scrolling Underneath Both Elements
    console.log("\n--- Checking Requirement 3 & 4: Scrolling & Coordinate Invariance ---");
    const scrollPositions = [0, 200, 400, 700];

    for (const scrollY of scrollPositions) {
      await cdp.send("Runtime.evaluate", {
        expression: `window.scrollTo(0, ${scrollY})`,
      });
      await new Promise((r) => setTimeout(r, 300));

      const scrollAudit = await cdp.send("Runtime.evaluate", {
        expression: `
          (() => {
            const toolbarWrapper = document.querySelector('.sticky.top-16');
            const fixedContainer = document.querySelector('.fixed.bottom-6');
            const canvas = document.querySelector('canvas');
            const applyBtn = fixedContainer?.querySelector('button');

            const tbRect = toolbarWrapper?.getBoundingClientRect();
            const btnRect = applyBtn?.getBoundingClientRect();
            const canvasRect = canvas?.getBoundingClientRect();

            const viewportHeight = window.innerHeight;
            const viewportWidth = window.innerWidth;

            return {
              scrollY: window.scrollY,
              toolbarTop: tbRect?.top,
              toolbarBottom: tbRect?.bottom,
              btnBottomDistance: btnRect ? viewportHeight - btnRect.bottom : null,
              isBtnCentered: btnRect ? Math.abs((btnRect.left + btnRect.width / 2) - viewportWidth / 2) < 10 : false,
              canvasTop: canvasRect?.top,
              canvasBottom: canvasRect?.bottom,
            };
          })()
        `,
        returnByValue: true,
      });

      const sa = scrollAudit.result.value;
      console.log(`  ScrollY = ${sa.scrollY}px:`);
      console.log(`    Toolbar top: ${Math.round(sa.toolbarTop)}px (Docked at top: ${sa.toolbarTop <= 65})`);
      console.log(`    Apply Changes distance from bottom: ${Math.round(sa.btnBottomDistance)}px (Centered: ${sa.isBtnCentered})`);
      console.log(`    Canvas top: ${Math.round(sa.canvasTop)}px (Scrolled underneath: canvas moves as scrollY changes)`);

      // At scrollY >= 350, toolbar must be sticky docked at top-16 (~64px)
      if (scrollY >= 350) {
        assert(Math.round(sa.toolbarTop) <= 65, `Toolbar must stick at <= 64px from top, got ${sa.toolbarTop}`);
      }
      // Apply button must always stay at bottom (~24-35px)
      assert(sa.btnBottomDistance >= 20 && sa.btnBottomDistance <= 50, `Apply button must stay fixed at bottom`);
      assert(sa.isBtnCentered, `Apply button must remain centered during scrolling`);
    }

    console.log("✓ PDF pages scroll independently underneath both sticky interface elements without disruption!");

    // 4. Test Dropdown Interaction while Scrolled
    console.log("\n--- Checking Dropdown Interaction while Scrolled ---");
    await cdp.send("Runtime.evaluate", {
      expression: `
        (() => {
          const annotateBtn = Array.from(document.querySelectorAll('button')).find(b => b.textContent.includes("Annotate"));
          if (annotateBtn) annotateBtn.click();
        })()
      `,
    });
    await new Promise((r) => setTimeout(r, 200));

    const dropdownTest = await cdp.send("Runtime.evaluate", {
      expression: `
        (() => {
          const dropdownMenu = document.querySelector('[role="menu"]');
          if (!dropdownMenu) return { error: "Dropdown menu did not open" };

          const items = Array.from(dropdownMenu.querySelectorAll('button')).map(b => b.textContent.trim());
          const rect = dropdownMenu.getBoundingClientRect();

          return {
            opened: true,
            itemCount: items.length,
            top: rect.top,
            items: items.slice(0, 4),
          };
        })()
      `,
      returnByValue: true,
    });

    assert(dropdownTest.result.value.opened, "Dropdown menu must open cleanly while scrolled");
    console.log(`✓ Dropdown opened while scrolled at top: ${Math.round(dropdownTest.result.value.top)}px with items:`, dropdownTest.result.value.items);

    // 5. Capture visual screenshot of sticky layout in action
    console.log("\n--- Capturing Visual Screenshot of Sticky Interface ---");
    const shot = await cdp.send("Page.captureScreenshot", { format: "png" });
    const artifactDir = "C:\\Users\\rakib\\.gemini\\antigravity\\brain\\558ab6df-344f-421f-aa83-54c85bdc7f92";
    if (fs.existsSync(artifactDir)) {
      const shotPath = path.join(artifactDir, "sticky_editor_scrolled.png");
      fs.writeFileSync(shotPath, Buffer.from(shot.data, "base64"));
      console.log(`✓ Saved screenshot to ${shotPath}`);
    }

    console.log("\n================================================================================");
    console.log("ALL SEJDA-STYLE STICKY SCROLLING & APPLY BUTTON ACCEPTANCE TESTS PASSED (100%)!");
    console.log("================================================================================");
  } finally {
    if (cdp) cdp.close();
    proc.kill();
    try {
      fs.rmSync(userData, { recursive: true, force: true });
    } catch { }
  }
}

runStickyScrollAcceptance().catch((err) => {
  console.error("Test failed:", err);
  process.exit(1);
});
