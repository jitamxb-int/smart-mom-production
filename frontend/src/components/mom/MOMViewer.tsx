"use client";

import { Meeting } from "@/types";
import { formatIST } from "@/lib/dateUtils";
import { Download, FileText, Loader2 } from "lucide-react";
import { useCallback, useEffect, useRef, useState } from "react";
import toast from "react-hot-toast";
import {
  MoMDocument,
  resolveParticipantNames,
  type MoMDocumentData,
  type MoMRow,
} from "./MoMDocument";
import {
  getPhosphorIconForLabel,
  preloadPhosphorIcons,
  type PhosphorIconName,
  type PhosphorWeight,
} from "./phosphorIcons";
import "./mom-document.css";

interface MOMViewerProps {
  meeting: Meeting;
  authorName?: string;
  onRegenerate?: () => void;
  regenerating?: boolean;
}

interface LegacyCommitment {
  label: string;
  text: string;
}

function isMoMDocument(value: unknown): value is MoMDocumentData {
  if (!value || typeof value !== "object") return false;
  const document = value as Partial<MoMDocumentData>;
  return (
    typeof document.meetingType === "string" &&
    typeof document.header?.title === "string" &&
    typeof document.header?.eyebrow === "string" &&
    typeof document.header?.tagline === "string" &&
    typeof document.meta?.date === "string" &&
    typeof document.summary?.intro === "string" &&
    Array.isArray(document.summary?.keyPoints) &&
    typeof document.summary?.next === "string" &&
    Array.isArray(document.sections) &&
    document.sections.every(
      (section) =>
        typeof section?.title === "string" &&
        typeof section?.subtitle === "string" &&
        Array.isArray(section?.rows) &&
        section.rows.every(
          (row) => typeof row?.label === "string" && typeof row?.text === "string",
        ),
    ) &&
    typeof document.signoff?.closing === "string" &&
    typeof document.signoff?.generator === "string"
  );
}

function cleanLegacyText(text: string): string {
  return text
    .replace(/^\s*[-•*]\s*/, "")
    .replace(/\*\*/g, "")
    .replace(/^\s*\|\s*|\s*\|\s*$/g, "")
    .trim();
}

function parseLegacyMoM(content: string, meeting: Meeting): MoMDocumentData | null {
  const topics: Array<{ title: string; subtitle: string; rows: MoMRow[] }> = [];
  const commitments: LegacyCommitment[] = [];
  const lines = content.split(/\r?\n/);
  let currentTopic: (typeof topics)[number] | null = null;
  let currentArea = "";
  let inDiscussion = false;
  let legacyDate = "";

  for (const rawLine of lines) {
    const line = rawLine.trim();
    const headerDate = line.match(/^MOM\s+[—-].*?\|\s*([^|]+)\|/i);
    if (headerDate) legacyDate = headerDate[1].trim();

    const topicHeading = line.match(/^###\s+\d+\.\d+\s+(.+)$/);
    if (topicHeading && inDiscussion) {
      if (topics.length < 6) {
        currentTopic = {
          title: topicHeading[1].trim(),
          subtitle: "Discussion points and decisions",
          rows: [],
        };
        topics.push(currentTopic);
      } else {
        currentTopic = null;
      }
      continue;
    }

    const sectionHeading = line.match(/^##\s+(.*)$/);
    if (sectionHeading) {
      currentArea = sectionHeading[1].toLowerCase();
      inDiscussion = currentArea.includes("discussion summary");
      currentTopic = null;
      continue;
    }

    if (!line || line === "---" || /^\|[\s:-]+\|?$/.test(line) || /^\*?(note:|end of)/i.test(line)) {
      continue;
    }

    if (inDiscussion && currentTopic) {
      const text = cleanLegacyText(line);
      if (text && currentTopic.rows.length < 4) {
        currentTopic.rows.push({
          label: currentTopic.rows.length === 0 ? "Principle" : "Today",
          text,
        });
      }
      continue;
    }

    const cells = line.startsWith("|")
      ? line.split("|").map((cell) => cell.trim()).filter(Boolean)
      : [];
    if (cells.length > 0) {
      if (cells[0] === "#" || /^\d+$/.test(cells[0]) && /action|issue/i.test(cells[1] || "")) {
        continue;
      }
      if (/^\d+$/.test(cells[0]) && currentArea.includes("action")) {
        const owner = cells[2] && !/^owner$/i.test(cells[2]) ? ` Owner: _${cells[2]}_.` : "";
        commitments.push({ label: "Action", text: `${cleanLegacyText(cells[1] || "")}${owner}`.trim() });
      } else if (/^\d+$/.test(cells[0]) && currentArea.includes("open issue")) {
        commitments.push({
          label: "Risk",
          text: `${cleanLegacyText(cells[1] || "")}: ${cleanLegacyText(cells[2] || "")}`,
        });
      }
      continue;
    }

    if (line.startsWith("-") || line.startsWith("•") || line.startsWith("*")) {
      const text = cleanLegacyText(line);
      if (currentArea.includes("decision")) commitments.push({ label: "Decision", text });
      else if (currentArea.includes("action") || currentArea.includes("next step")) {
        commitments.push({ label: "Action", text });
      } else if (currentArea.includes("open issue")) commitments.push({ label: "Risk", text });
    }
  }

  if (!topics.length) return null;

  const topicTokens = topics.map((topic) =>
    new Set(topic.title.toLowerCase().split(/\W+/).filter((word) => word.length > 2)),
  );
  for (const commitment of commitments) {
    const commitmentTokens = commitment.text.toLowerCase().split(/\W+/);
    let bestIndex = 0;
    let bestScore = -1;
    topicTokens.forEach((tokens, index) => {
      const score = commitmentTokens.reduce(
        (total, word) => total + (tokens.has(word) ? 1 : 0),
        0,
      );
      if (score > bestScore && topics[index].rows.length < 6) {
        bestIndex = index;
        bestScore = score;
      }
    });
    if (topics[bestIndex].rows.length < 6 && commitment.text) {
      topics[bestIndex].rows.push(commitment);
    }
  }

  const sections = topics.filter((topic) => topic.rows.length > 0);
  if (!sections.length) return null;

  const title = meeting.context?.trim() || "Meeting Minutes";
  const date = legacyDate || formatIST(meeting.date_time, "longDate");
  const firstAction = sections.flatMap((section) => section.rows)
    .find((row) => row.label === "Action");
  return {
    meetingType: "other",
    header: {
      eyebrow: `Meeting, ${date}`,
      title,
      tagline: "Discussion, decisions and next moves.",
    },
    meta: {
      date,
      ...(meeting.attendees?.length
        ? { participants: meeting.attendees.join(", ") }
        : {}),
    },
    greeting: `Hi All,\n\nPlease find below the MoM of our ${title} held on ${date}.`,
    summary: {
      intro: "The main points from our review are:",
      keyPoints: sections.slice(0, 4).map((section) => section.title),
      next: firstAction ? `Next, we will ${firstAction.text}` : "",
    },
    sections,
    signoff: { closing: "Regards,", generator: "Smart MoM" },
  };
}

function parseMoMContent(content: string, meeting: Meeting): MoMDocumentData | null {
  try {
    const parsed: unknown = JSON.parse(content);
    if (isMoMDocument(parsed)) return parsed;
  } catch {
    return parseLegacyMoM(content, meeting);
  }
  return parseLegacyMoM(content, meeting);
}

function iconReferences(document: MoMDocumentData) {
  const icons: Array<{ name: PhosphorIconName; weight: PhosphorWeight }> = [
    { name: "file-text", weight: "regular" },
    { name: "calendar-blank", weight: "regular" },
    { name: "user-circle", weight: "regular" },
    { name: "users", weight: "regular" },
    { name: "clock", weight: "regular" },
    { name: "target", weight: "duotone" },
    { name: "arrow-right", weight: "bold" },
  ];
  const sectionIcons = document.sections.flatMap((section) =>
    section.rows.map((row) => ({
      name: getPhosphorIconForLabel(row.label),
      weight: "regular" as const,
    })),
  );
  for (const icon of sectionIcons) {
    if (!icons.some((existing) => existing.name === icon.name && existing.weight === icon.weight)) {
      icons.push(icon);
    }
  }
  return icons;
}

interface PdfExportPage {
  page: HTMLDivElement;
  main: HTMLElement;
  topics: HTMLDivElement;
}

function getRequiredElement(root: ParentNode, selector: string): HTMLElement {
  const element = root.querySelector<HTMLElement>(selector);
  if (!element) throw new Error(`PDF export could not find ${selector}.`);
  return element;
}

function buildPdfPages(sheet: HTMLElement): {
  element: HTMLDivElement;
  width: number;
  height: number;
} {
  const sourceDocument = getRequiredElement(
    sheet,
    ".mom-doc--pdf:not(.mom-doc--pdf-desktop)",
  );
  const sourceMain = getRequiredElement(sourceDocument, ".mom-doc__main");
  const sourceSummary = getRequiredElement(sourceMain, ".mom-doc__summary");
  const sourceTopics = getRequiredElement(sourceMain, ".mom-doc__topics");
  const sourceFooter = getRequiredElement(sourceMain, ".mom-doc__footer");
  const topicElements = Array.from(sourceTopics.children).filter(
    (child): child is HTMLElement => child instanceof HTMLElement,
  );
  const headerSelectors = [
    ".mom-doc__topbar",
    ".mom-doc__hero",
    ".mom-doc__meeting-details",
    ".mom-doc__greeting",
  ];
  const headerElements = headerSelectors.map((selector) =>
    getRequiredElement(sourceDocument, selector),
  );
  const exportRoot = document.createElement("div");
  exportRoot.className = "mom-doc__pdf-pages";
  exportRoot.style.position = "fixed";
  exportRoot.style.left = "-10000px";
  exportRoot.style.top = "0";
  document.body.appendChild(exportRoot);

  const createPage = (includeHeader: boolean): PdfExportPage => {
    const page = document.createElement("div");
    page.className = "mom-doc__pdf-page";

    const pageDocument = sourceDocument.cloneNode(false) as HTMLElement;
    pageDocument.classList.remove("mom-doc--pdf-desktop");
    if (includeHeader) {
      headerElements.forEach((header) =>
        pageDocument.appendChild(header.cloneNode(true)),
      );
    }

    const layout = document.createElement("div");
    layout.className = "mom-doc__layout";
    const main = document.createElement("main");
    main.className = "mom-doc__main";
    const topics = document.createElement("div");
    topics.className = "mom-doc__topics";
    main.appendChild(topics);
    layout.appendChild(main);
    pageDocument.appendChild(layout);
    page.appendChild(pageDocument);
    exportRoot.appendChild(page);
    return { page, main, topics };
  };

  const fitsPage = (page: HTMLDivElement, content: HTMLElement) => {
    const pageRect = page.getBoundingClientRect();
    const bottomPadding = Number.parseFloat(
      window.getComputedStyle(page).paddingBottom,
    );
    return (
      content.getBoundingClientRect().bottom <=
      pageRect.bottom - bottomPadding + 1
    );
  };

  try {
    let currentPage = createPage(true);
    const summary = sourceSummary.cloneNode(true) as HTMLElement;
    currentPage.main.insertBefore(summary, currentPage.topics);
    if (!fitsPage(currentPage.page, summary)) {
      summary.remove();
      currentPage = createPage(false);
      currentPage.main.insertBefore(summary, currentPage.topics);
      if (!fitsPage(currentPage.page, summary)) {
        throw new Error("The meeting summary is too large to fit on one PDF page.");
      }
    }

    for (const sourceTopic of topicElements) {
      const topic = sourceTopic.cloneNode(true) as HTMLElement;
      currentPage.topics.appendChild(topic);
      if (fitsPage(currentPage.page, topic)) continue;

      topic.remove();
      currentPage = createPage(false);
      currentPage.topics.appendChild(topic);
      if (!fitsPage(currentPage.page, topic)) {
        topic.classList.add("mom-doc__topic--pdf-compact");
        if (!fitsPage(currentPage.page, topic)) {
          const title = topic.querySelector("h2")?.textContent?.trim();
          throw new Error(
            `The section${title ? ` "${title}"` : ""} is too long to fit on one PDF page.`,
          );
        }
      }
    }

    const footer = sourceFooter.cloneNode(true) as HTMLElement;
    currentPage.main.appendChild(footer);
    if (!fitsPage(currentPage.page, footer)) {
      footer.remove();
      currentPage = createPage(false);
      currentPage.main.appendChild(footer);
      if (!fitsPage(currentPage.page, footer)) {
        throw new Error("The meeting sign-off is too large to fit on one PDF page.");
      }
    }

    const width = exportRoot.scrollWidth;
    const height = exportRoot.scrollHeight;
    exportRoot.style.removeProperty("position");
    exportRoot.style.removeProperty("left");
    exportRoot.style.removeProperty("top");
    exportRoot.remove();
    return { element: exportRoot, width, height };
  } catch (error) {
    exportRoot.remove();
    throw error;
  }
}

export function MOMViewer({
  meeting,
  authorName,
  onRegenerate,
  regenerating,
}: MOMViewerProps) {
  const [isGeneratingPDF, setIsGeneratingPDF] = useState(false);
  const [isExportingPDF, setIsExportingPDF] = useState(false);
  const [activeTab, setActiveTab] = useState<"web" | "pdf">("web");
  const [pendingDownload, setPendingDownload] = useState(false);
  const webContentRef = useRef<HTMLDivElement>(null);
  const pdfContentRef = useRef<HTMLDivElement>(null);
  const parsedDocument = meeting.mom ? parseMoMContent(meeting.mom, meeting) : null;
  const fallbackParticipants =
    meeting.attendees?.filter((name) => name.trim()).join(", ") ||
    parsedDocument?.meta.participants;
  const participants = resolveParticipantNames(
    fallbackParticipants,
    meeting.transcript?.segments,
  );
  const parsed = parsedDocument
    ? {
        ...parsedDocument,
        meta: { ...parsedDocument.meta, participants },
      }
    : null;

  const exportPDF = useCallback(async () => {
    const element = pdfContentRef.current;
    if (!element || !parsed) return;
    let exportLayout: ReturnType<typeof buildPdfPages> | undefined;
    setIsGeneratingPDF(true);
    setIsExportingPDF(true);
    try {
      const { default: html2pdf } = await import("html2pdf.js");
      await preloadPhosphorIcons(iconReferences(parsed));
      await new Promise<void>((resolve, reject) => {
        let attempts = 0;
        const waitForExportLayout = () => {
          if (
            element.classList.contains("mom-doc__pdf-sheet--export") &&
            element.querySelector(".mom-doc--pdf:not(.mom-doc--pdf-desktop)")
          ) {
            resolve();
          } else if (attempts++ >= 60) {
            reject(new Error("PDF export layout did not become ready."));
          } else {
            requestAnimationFrame(waitForExportLayout);
          }
        };
        waitForExportLayout();
      });
      await document.fonts.ready;
      exportLayout = buildPdfPages(element);
      const options = {
        margin: 0,
        filename: `${meeting.context || "Meeting"}-${formatIST(meeting.date_time, "filename")}.pdf`,
        image: { type: "jpeg", quality: 0.98 },
        html2canvas: {
          scale: 2.5,
          useCORS: true,
          letterRendering: true,
          logging: false,
          scrollY: 0,
          scrollX: 0,
          windowHeight: exportLayout.height,
          windowWidth: exportLayout.width,
        },
        jsPDF: { unit: "mm", format: "a4", orientation: "portrait" },
        pagebreak: { mode: [] },
      };
      await html2pdf()
        .set(options)
        .from(exportLayout.element)
        .save();
    } catch (error) {
      console.error("PDF generation error:", error);
      toast.error(
        error instanceof Error
          ? error.message
          : "Could not export this MoM as a PDF. Please try again.",
      );
    } finally {
      exportLayout?.element.remove();
      setIsExportingPDF(false);
      setIsGeneratingPDF(false);
    }
  }, [meeting.context, meeting.date_time, parsed]);

  useEffect(() => {
    if (pendingDownload && activeTab === "pdf" && pdfContentRef.current) {
      setPendingDownload(false);
      void exportPDF();
    }
  }, [activeTab, exportPDF, pendingDownload]);

  const handleDownloadPDF = () => {
    if (isGeneratingPDF) return;
    if (!pdfContentRef.current) {
      setPendingDownload(true);
      setActiveTab("pdf");
      return;
    }
    void exportPDF();
  };

  if (!meeting.mom || !parsed) {
    return (
      <div className="flex flex-col items-center justify-center py-16 text-center">
        <div className="relative mb-6">
          <div className="absolute inset-0 rounded-full bg-blue-100 opacity-40 blur-3xl" />
          <FileText className="relative h-16 w-16 text-gray-300" strokeWidth={1} />
        </div>
        <p className="mb-6 text-sm font-medium text-gray-500">
          No Minutes of Meeting generated yet.
        </p>
        {onRegenerate && (
          <button
            onClick={onRegenerate}
            disabled={regenerating}
            className="flex items-center gap-2 rounded-xl bg-[#4169E1] px-6 py-3 text-sm font-semibold text-white shadow-lg transition-all hover:bg-[#3454B4] disabled:opacity-50"
          >
            <Loader2 className={`h-4 w-4 ${regenerating ? "animate-spin" : ""}`} />
            Generate Minutes
          </button>
        )}
      </div>
    );
  }

  return (
    <div className="mx-auto w-full max-w-screen-2xl">
      <div className="mb-1 flex items-center justify-between gap-4">
        <div>
          <h1 className="text-xl font-semibold text-gray-900">Minutes of Meeting</h1>
          <p className="mt-0.5 text-sm text-gray-500">
            {formatIST(meeting.date_time, "longDate")}
          </p>
        </div>
        <div className="flex items-center gap-2">
          <button
            onClick={() => setActiveTab("web")}
            aria-pressed={activeTab === "web"}
            className={`rounded-md px-3 py-2 text-sm font-medium transition-colors ${
              activeTab === "web"
                ? "bg-gray-900 text-white"
                : "border border-gray-200 bg-white text-gray-600 hover:bg-gray-50"
            }`}
          >
            Web View
          </button>
          <button
            onClick={() => setActiveTab("pdf")}
            aria-pressed={activeTab === "pdf"}
            className={`rounded-md px-3 py-2 text-sm font-medium transition-colors ${
              activeTab === "pdf"
                ? "bg-gray-900 text-white"
                : "border border-gray-200 bg-white text-gray-600 hover:bg-gray-50"
            }`}
          >
            PDF Preview
          </button>
          <button
            onClick={handleDownloadPDF}
            disabled={isGeneratingPDF}
            className="flex items-center gap-2 rounded-md bg-[#4169E1] px-4 py-2 text-sm font-medium text-white transition-colors hover:bg-[#3454B4] disabled:opacity-50"
          >
            {isGeneratingPDF ? (
              <>
                <Loader2 className="h-4 w-4 animate-spin" />
                Generating...
              </>
            ) : (
              <>
                <Download className="h-4 w-4" />
                Download PDF
              </>
            )}
          </button>
        </div>
      </div>

      {activeTab === "web" && (
        <div ref={webContentRef} className="mb-20">
          <MoMDocument document={parsed} authorName={authorName} />
          {onRegenerate && (
            <div className="mt-4">
              <button
                onClick={onRegenerate}
                disabled={regenerating}
                className="text-sm text-slate-500 transition-colors hover:text-slate-900"
              >
                {regenerating ? (
                  <span className="flex items-center gap-2">
                    <Loader2 className="h-3.5 w-3.5 animate-spin" />
                    Regenerating...
                  </span>
                ) : (
                  "Regenerate Minutes"
                )}
              </button>
            </div>
          )}
        </div>
      )}

      {activeTab === "pdf" && (
        <div className="mom-doc__pdf-preview-wrap">
          <div
            ref={pdfContentRef}
            className={`mom-doc__pdf-sheet${isExportingPDF ? " mom-doc__pdf-sheet--export" : ""}`}
          >
            <MoMDocument
              document={parsed}
              authorName={authorName}
              pdfMode
              pdfDesktopView={!isExportingPDF}
            />
          </div>
        </div>
      )}
    </div>
  );
}
