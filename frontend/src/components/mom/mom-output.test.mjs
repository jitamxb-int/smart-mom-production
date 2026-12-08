import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";
import { createRequire } from "node:module";
import { fileURLToPath } from "node:url";
import test from "node:test";
import Module from "node:module";

const moduleDirectory = path.dirname(fileURLToPath(import.meta.url));
const frontendDirectory = path.resolve(moduleDirectory, "../../..");
const require = createRequire(path.join(frontendDirectory, "package.json"));
const ts = require("typescript");
const react = require("react");
const { renderToStaticMarkup } = require("react-dom/server");

const iconNames = [
  "arrow-right",
  "calendar-blank",
  "calendar-dots",
  "circle",
  "clock",
  "compass",
  "file-text",
  "lightbulb",
  "lightning",
  "question",
  "ruler",
  "scales",
  "seal-check",
  "target",
  "trend-up",
  "user-circle",
  "users",
  "warning",
  "warning-circle",
];
const weights = {
  bold: (name) => `${name}-bold.svg`,
  duotone: (name) => `${name}-duotone.svg`,
  regular: (name) => `${name}.svg`,
};

function installTypeScriptLoader() {
  const originalTs = Module._extensions[".ts"];
  const originalTsx = Module._extensions[".tsx"];
  const compile = (module, filename) => {
    let source = fs.readFileSync(filename, "utf8");
    source = source.replace(
      /new URL\((["'])([^"']+)\1,\s*import\.meta\.url\)\.toString\(\)/g,
      (_match, _quote, assetPath) => JSON.stringify(assetPath),
    );
    const output = ts.transpileModule(source, {
      compilerOptions: {
        module: ts.ModuleKind.CommonJS,
        target: ts.ScriptTarget.ES2022,
        jsx: ts.JsxEmit.ReactJSX,
        esModuleInterop: true,
      },
      fileName: filename,
    }).outputText;
    module._compile(output, filename);
  };
  Module._extensions[".ts"] = compile;
  Module._extensions[".tsx"] = compile;
  return () => {
    Module._extensions[".ts"] = originalTs;
    Module._extensions[".tsx"] = originalTsx;
  };
}

function installServerComponentLoader() {
  const restoreTypeScriptLoader = installTypeScriptLoader();
  const originalCssLoader = Module._extensions[".css"];
  const originalResolveFilename = Module._resolveFilename;
  Module._extensions[".css"] = (module) => module._compile("", module.filename);
  Module._resolveFilename = function (request, parent, isMain, options) {
    const resolvedRequest = request.startsWith("@/")
      ? path.join(frontendDirectory, "src", request.slice(2))
      : request;
    return originalResolveFilename.call(
      this,
      resolvedRequest,
      parent,
      isMain,
      options,
    );
  };
  return () => {
    restoreTypeScriptLoader();
    if (originalCssLoader) Module._extensions[".css"] = originalCssLoader;
    else delete Module._extensions[".css"];
    Module._resolveFilename = originalResolveFilename;
  };
}

const documentData = {
  meetingType: "product",
  header: {
    eyebrow: "Product, 07.12.2026",
    title: "Product Strategy Review",
    tagline: "Feedback, decisions and next steps.",
  },
  meta: {
    date: "07.12.2026",
    participants: "Abhishek Rungta, Sudip, Tarak, Farhan",
    time: "14:30",
  },
  greeting:
    "Hi All,\n\nPlease find below the MoM of our Product Strategy Review held on 07.12.2026.",
  summary: {
    intro: "The main points from our review are:",
    keyPoints: [
      "Train users before product handover",
      "Keep human review alongside AI",
      "Launch the product as a module",
      "Make customer support easy to access",
    ],
    next: "Next, we will finalise the training storyboard.",
  },
  sections: [
    {
      title: "User Training",
      subtitle: "Onboarding and recorded videos",
      rows: [
        { label: "Principle", text: "Introduce _Asha_ to the product before handover." },
        { label: "Action", text: "Record one overview video and short task guides." },
        { label: "Today", text: "Tarak shared a progress update." },
        {
          label: "Risk",
          text: "The text <script>alert('x')</script> must render as text.",
        },
      ],
    },
    {
      title: "Manual Review",
      subtitle: "Human input alongside automation",
      rows: [
        { label: "Decision", text: "Keep manual calls available in the system." },
        { label: "Rule", text: "AI and human calls should share the same data." },
        { label: "Owner", text: "_Farhan_ will define the review flow." },
      ],
    },
    {
      title: "Product Positioning",
      subtitle: "An embedded module for teams",
      rows: [
        { label: "Benefit", text: "Offer meeting intelligence within existing platforms." },
        { label: "Example", text: "Use recorded onboarding for new customer teams." },
        { label: "Timeline", text: "Agree on the launch window at the next review." },
      ],
    },
    {
      title: "Platform Readiness",
      subtitle: "Launch requirements and owners",
      rows: [
        { label: "Problem", text: "Keep failure reasons visible to reviewers." },
        { label: "Open question", text: "Confirm the manual-intervention path." },
        { label: "Standard", text: "Retain the agreed reporting format." },
      ],
    },
  ],
  signoff: { closing: "Regards,", generator: "Smart MoM" },
};

test("all mapped Phosphor icon assets are vendored for each used weight", () => {
  for (const [weight, filenameFor] of Object.entries(weights)) {
    for (const name of iconNames) {
      const filename = path.join(moduleDirectory, "icons", weight, filenameFor(name));
      assert.equal(fs.existsSync(filename), true, `Missing ${weight} icon ${name}`);
    }
  }
  assert.match(fs.readFileSync(path.join(moduleDirectory, "icons", "LICENSE"), "utf8"), /MIT License/i);
});

test("labels use the required Phosphor icons and unknown labels use circle", () => {
  const restoreLoader = installTypeScriptLoader();
  try {
    const {
      getPhosphorIconForLabel,
      PHOSPHOR_ICON_NAMES,
    } = require(path.join(moduleDirectory, "phosphorIcons.ts"));
    assert.deepEqual(PHOSPHOR_ICON_NAMES, iconNames);
    assert.equal(getPhosphorIconForLabel("Problem"), "warning-circle");
    assert.equal(getPhosphorIconForLabel("Today"), "clock");
    assert.equal(getPhosphorIconForLabel("Decision"), "seal-check");
    assert.equal(getPhosphorIconForLabel("Rule"), "scales");
    assert.equal(getPhosphorIconForLabel("Action"), "lightning");
    assert.equal(getPhosphorIconForLabel("Benefit"), "trend-up");
    assert.equal(getPhosphorIconForLabel("Risk"), "warning");
    assert.equal(getPhosphorIconForLabel("Example"), "lightbulb");
    assert.equal(getPhosphorIconForLabel("Principle"), "compass");
    assert.equal(getPhosphorIconForLabel("Owner"), "user-circle");
    assert.equal(getPhosphorIconForLabel("Timeline"), "calendar-dots");
    assert.equal(getPhosphorIconForLabel("Standard"), "ruler");
    assert.equal(getPhosphorIconForLabel("Open question"), "question");
    assert.equal(getPhosphorIconForLabel("Next"), "arrow-right");
    assert.equal(getPhosphorIconForLabel("Key point"), "target");
    assert.equal(getPhosphorIconForLabel("Date"), "calendar-blank");
    assert.equal(getPhosphorIconForLabel("People"), "users");
    assert.equal(getPhosphorIconForLabel("Brand"), "file-text");
    assert.equal(getPhosphorIconForLabel("Crawler"), "circle");
    assert.equal(getPhosphorIconForLabel("unknown"), "circle");
  } finally {
    restoreLoader();
  }
});

test("mapped transcript names replace placeholders only when every speaker is mapped", () => {
  const restoreLoader = installTypeScriptLoader();
  try {
    const { resolveParticipantNames } = require(
      path.join(moduleDirectory, "MoMDocument.tsx"),
    );
    const segments = [
      { speaker: "SPEAKER_00", speaker_name: "Abhishek Rungta" },
      { speaker: "SPEAKER_01", speaker_name: "Sudip" },
      { speaker: "SPEAKER_00", speaker_name: "Abhishek Rungta" },
      { speaker: "SPEAKER_02", speaker_name: "Tarak" },
    ];

    assert.equal(
      resolveParticipantNames("a, ab, c", segments),
      "Abhishek Rungta, Sudip, Tarak",
    );
    assert.equal(
      resolveParticipantNames("Asha, Farhan", [
        ...segments,
        { speaker: "SPEAKER_03", speaker_name: "" },
      ]),
      "Asha, Farhan",
    );
  } finally {
    restoreLoader();
  }
});

test("sidebar section labels stay within three words", () => {
  const restoreLoader = installTypeScriptLoader();
  try {
    const { getSidebarSectionTitle } = require(
      path.join(moduleDirectory, "MoMDocument.tsx"),
    );
    assert.equal(
      getSidebarSectionTitle("Lead Validation Workflow and SLA-Based Routing"),
      "Lead Validation Workflow",
    );
    assert.equal(
      getSidebarSectionTitle("Dashboard, Pipeline, and Lead Status Management"),
      "Dashboard, Pipeline",
    );
  } finally {
    restoreLoader();
  }
});

test("PDF desktop preview stacks sections vertically", () => {
  const css = fs.readFileSync(path.join(moduleDirectory, "mom-document.css"), "utf8");
  assert.match(
    css,
    /\.mom-doc--pdf-desktop \.mom-doc__topics\s*\{\s*display:\s*flex;\s*flex-direction:\s*column;/,
  );
});

test("PDF export fills an A4 sheet with the document's CSS inset", () => {
  const viewer = fs.readFileSync(path.join(moduleDirectory, "MOMViewer.tsx"), "utf8");
  const css = fs.readFileSync(path.join(moduleDirectory, "mom-document.css"), "utf8");
  assert.match(viewer, /margin:\s*0,/);
  assert.match(css, /\.mom-doc__pdf-sheet--export\s*\{[^}]*width:\s*210mm;[^}]*padding:\s*10mm;/);
  assert.match(css, /\.mom-doc--pdf\s*\{\s*width:\s*190mm;/);
});

test("PDF keeps each section intact without forcing a page break before sections", () => {
  const viewer = fs.readFileSync(path.join(moduleDirectory, "MOMViewer.tsx"), "utf8");
  const css = fs.readFileSync(path.join(moduleDirectory, "mom-document.css"), "utf8");
  assert.match(viewer, /avoid:\s*["'][^"']*\.mom-doc__topic/);
  assert.doesNotMatch(viewer, /before:\s*["'][^"']*\.mom-doc__topic/);
  assert.match(
    css,
    /\.mom-doc--pdf \.mom-doc__topic,\s*\.mom-doc--pdf \.mom-doc__keypoint\s*\{\s*break-inside:\s*avoid;/,
  );
  assert.doesNotMatch(css, /\.mom-doc--pdf \.mom-doc__today-point/);
  assert.doesNotMatch(css, /\.mom-doc__today-point\s*\{[^}]*break-inside:\s*avoid/);
  assert.doesNotMatch(css, /\.mom-doc__point-group\s*\{[^}]*break-inside:\s*avoid/);
  assert.match(
    css,
    /\.mom-doc__topic,\s*\.mom-doc__keypoint\s*\{\s*break-inside:\s*avoid;\s*page-break-inside:\s*avoid;/,
  );
});

test("meeting sections use a consistent royal-blue and white palette", () => {
  const css = fs.readFileSync(path.join(moduleDirectory, "mom-document.css"), "utf8");
  assert.match(css, /\.mom-doc__topic\s*\{\s*--topic-ink:\s*var\(--mom-theme\);\s*--topic-tint:\s*var\(--mom-theme-tint\);/);
  assert.doesNotMatch(css, /\.mom-doc__topic\[data-accent=/);
  assert.doesNotMatch(css, /\.mom-doc__keypoint\[data-accent=/);
  assert.match(css, /\.mom-doc__section-heading h2\s*\{[^}]*color:\s*var\(--mom-theme\);/);
  assert.match(css, /\.mom-doc__today-box\s*\{[^}]*background:\s*#ffffff;/);
});

test("MOMViewer can be imported during server rendering", () => {
  const restoreLoader = installServerComponentLoader();
  const viewerPath = path.join(moduleDirectory, "MOMViewer.tsx");
  try {
    delete require.cache[require.resolve(viewerPath)];
    const { MOMViewer } = require(viewerPath);
    assert.equal(typeof MOMViewer, "function");
  } finally {
    delete require.cache[require.resolve(viewerPath)];
    restoreLoader();
  }
});

test("generated document HTML escapes model text and contains no emoji", () => {
  const restoreLoader = installTypeScriptLoader();
  try {
    const { MoMDocument } = require(path.join(moduleDirectory, "MoMDocument.tsx"));
    const html = renderToStaticMarkup(
      react.createElement(MoMDocument, {
        document: documentData,
        authorName: "Asha Rao",
      }),
    );
    assert.match(html, /Product Strategy Review/);
    assert.match(html, /Regards,/);
    assert.match(html, /<strong>Asha Rao<\/strong>/);
    assert.match(html, /Hide sections/);
    assert.equal(
      (html.match(/class="mom-doc__today-box"/g) || []).length,
      documentData.sections.length,
    );
    assert.match(
      html,
      /<h3 class="mom-doc__points-heading">Principle<\/h3><ul class="mom-doc__today-list">/,
    );
    assert.match(
      html,
      /<h3 class="mom-doc__points-heading">Discussion<\/h3><ul class="mom-doc__today-list">/,
    );
    assert.match(
      html,
      /<h3 class="mom-doc__points-heading">Decision<\/h3><ul class="mom-doc__today-list">/,
    );
    assert.match(html, /<ul class="mom-doc__today-list">/);
    assert.match(html, /<li class="mom-doc__today-point">/);
    assert.match(html, /data-phosphor-icon="compass"/);
    assert.match(html, /class="mom-doc__today-point-text"><span>Introduce/);
    assert.doesNotMatch(html, />Today</);
    assert.doesNotMatch(html, /mom-doc__eyebrow|mom-doc__section-number/);
    assert.match(html, /&lt;script&gt;alert\(&#x27;x&#x27;\)&lt;\/script&gt;/);
    assert.doesNotMatch(html, /<script>alert/);
    assert.doesNotMatch(html, /[\u{1F000}-\u{1FAFF}\u{2600}-\u{27BF}]/u);
    assert.doesNotMatch(html, /Agenda|Decisions Made|Action Items|Open Issues|Mood of|Out of Scope/);
    const pdfDocument = {
      ...documentData,
      header: { ...documentData.header, title: "Meeting with sir" },
    };
    const pdfHtml = renderToStaticMarkup(
      react.createElement(MoMDocument, {
        document: pdfDocument,
        authorName: "Asha Rao",
        pdfMode: true,
      }),
    );
    assert.match(pdfHtml, /Minutes of Meeting/);
    assert.match(pdfHtml, /<strong><em>Meeting with sir<\/em><\/strong>/);
    assert.match(pdfHtml, /mom-doc__pdf-eyebrow/);
    assert.match(pdfHtml, /Meeting \| December 7, 2026 at 14:30 \| Smart MoM/);
    assert.match(pdfHtml, /Date &amp; Time/);
    assert.match(pdfHtml, /Project \/ Meeting Type/);
    assert.match(pdfHtml, /Abhishek Rungta, Sudip, Tarak, Farhan/);
    assert.match(pdfHtml, /mom-doc__today-box/);
    assert.match(pdfHtml, /class="mom-doc__points-heading">Principle<\/h3>/);
    assert.match(pdfHtml, /class="mom-doc__points-heading">Discussion<\/h3>/);
    assert.doesNotMatch(pdfHtml, />Today</);
    assert.match(pdfHtml, /data-phosphor-icon="compass"/);
    const desktopPdfHtml = renderToStaticMarkup(
      react.createElement(MoMDocument, {
        document: pdfDocument,
        authorName: "Asha Rao",
        pdfMode: true,
        pdfDesktopView: true,
      }),
    );
    assert.match(desktopPdfHtml, /mom-doc mom-doc--pdf mom-doc--pdf-desktop/);
    if (process.env.MOM_PREVIEW_DIR) {
      const css = fs.readFileSync(path.join(moduleDirectory, "mom-document.css"), "utf8");
      const previewDirectory = process.env.MOM_PREVIEW_DIR;
      fs.mkdirSync(previewDirectory, { recursive: true });
      const renderPreview = (data, pdfMode = false, pdfDesktopView = false) => {
        const rendered = renderToStaticMarkup(
          react.createElement(MoMDocument, {
            document: data,
            authorName: "Asha Rao",
            pdfMode,
            pdfDesktopView,
          }),
        );
        const withIcons = rendered.replace(
          /<span(?=[^>]*data-phosphor-icon="([^"]+)")(?=[^>]*data-phosphor-weight="([^"]+)")([^>]*)><\/span>/g,
          (_match, name, weight, attributes) => {
            const icon = fs.readFileSync(
              path.join(moduleDirectory, "icons", weight, weights[weight](name)),
              "utf8",
            ).replace(/<svg\b([^>]*)>/i, (_svg, attrs) => {
              const safeAttrs = attrs.replace(
                /\s+(?:width|height|fill|aria-hidden|focusable)="[^"]*"/gi,
                "",
              );
              return `<svg${safeAttrs} width="1em" height="1em" fill="currentColor" aria-hidden="true" focusable="false">`;
            });
            const className = attributes.match(/\sclass="([^"]*)"/)?.[1];
            return `<span${className ? ` class="${className}"` : ""} aria-hidden="true">${icon}</span>`;
          },
        );
        const content = pdfMode && pdfDesktopView
          ? `<div class="mom-doc__pdf-sheet">${withIcons}</div>`
          : pdfMode
            ? `<div id="pdf-capture" style="box-sizing:border-box;width:210mm;padding:10mm;background:#fff">${withIcons}</div>`
          : withIcons;
        return `<!doctype html><html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width, initial-scale=1"><title>${data.header.title}</title><style>body{margin:0;background:#f8fafc}${css}</style><script src="/html2pdf.bundle.min.js"></script></head><body>${content}</body></html>`;
      };
      fs.copyFileSync(
        path.join(frontendDirectory, "node_modules", "html2pdf.js", "dist", "html2pdf.bundle.min.js"),
        path.join(previewDirectory, "html2pdf.bundle.min.js"),
      );
      fs.writeFileSync(
        path.join(previewDirectory, "product-strategy.html"),
        renderPreview(documentData),
        "utf8",
      );
      fs.writeFileSync(
        path.join(previewDirectory, "product-strategy-pdf.html"),
        renderPreview(documentData, true),
        "utf8",
      );
      fs.writeFileSync(
        path.join(previewDirectory, "product-strategy-pdf-desktop.html"),
        renderPreview(documentData, true, true),
        "utf8",
      );
      const recruitmentData = structuredClone(documentData);
      recruitmentData.meetingType = "hr_recruitment";
      recruitmentData.header = {
        eyebrow: "HR / Recruitment, 07.12.2026",
        title: "Recruitment Platform Review",
        tagline: "A focused review of platform readiness.",
      };
      recruitmentData.greeting =
        "Hi All,\n\nPlease find below the MoM of our Recruitment Platform Review held on 07.12.2026.";
      recruitmentData.summary.keyPoints = [
        "Improve candidate search relevance",
        "Make crawl failures easier to explain",
        "Clarify platform review ownership",
        "Make reviewer handoffs predictable",
      ];
      recruitmentData.summary.next =
        "Next, we will make crawler failures actionable for platform administrators.";
      recruitmentData.sections = recruitmentData.sections.map((section, index) => ({
        ...section,
        title: ["Candidate Search", "Crawler Rules", "Admin Console", "Launch Review"][index],
        subtitle: [
          "Search quality and candidate fit",
          "Configurable rules and failure signals",
          "Visibility for platform administrators",
          "Ownership and launch readiness",
        ][index],
        rows: [
          [
            { label: "Problem", text: "Relevant candidates can be missed when profile terms vary." },
            { label: "Decision", text: "Keep candidate matching criteria visible to reviewers." },
            { label: "Example", text: "Show the profile signals that matched each result." },
          ],
          [
            { label: "Rule", text: "Make robots.txt handling configurable for each source." },
            { label: "Action", text: "_Farhan_ will expose crawl failure reasons." },
            { label: "Risk", text: "Unexplained crawl failures can hide candidate profiles." },
          ],
          [
            { label: "Today", text: "Give admins a clear view of crawl status." },
            { label: "Benefit", text: "Visible failure reasons help teams resolve source issues." },
            { label: "Owner", text: "_Asha_ will review the admin workflow." },
          ],
          [
            { label: "Open question", text: "Confirm how admins retry a failed crawl." },
            { label: "Timeline", text: "Review readiness before the next rollout." },
            { label: "Standard", text: "Keep source status and candidate data together." },
          ],
        ][index],
      }));
      fs.writeFileSync(
        path.join(previewDirectory, "recruitment-review.html"),
        renderPreview(recruitmentData),
        "utf8",
      );
      fs.writeFileSync(
        path.join(previewDirectory, "recruitment-review-pdf.html"),
        renderPreview(recruitmentData, true),
        "utf8",
      );
    }
  } finally {
    restoreLoader();
  }
});
