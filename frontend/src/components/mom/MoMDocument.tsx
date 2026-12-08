"use client";

import { useEffect, useState } from "react";
import { getPhosphorIconForLabel } from "./phosphorIcons";
import { InlineText, PhosphorIcon } from "./MoMSections";

export interface MoMRow {
  label: string;
  text: string;
}

export interface MoMTopic {
  title: string;
  subtitle: string;
  rows: MoMRow[];
}

export interface MoMDocumentData {
  meetingType: string;
  header: {
    eyebrow: string;
    title: string;
    tagline: string;
  };
  meta: {
    date: string;
    participants?: string;
    time?: string;
  };
  greeting: string;
  summary: {
    intro: string;
    keyPoints: string[];
    next: string;
  };
  sections: MoMTopic[];
  signoff: {
    closing: string;
    generator: string;
  };
}

interface MoMPointGroup {
  title: string;
  rows: MoMRow[];
}

interface MoMDocumentProps {
  document: MoMDocumentData;
  authorName?: string;
  pdfMode?: boolean;
  pdfDesktopView?: boolean;
}

export function resolveParticipantNames(
  fallback: string | undefined,
  segments: Array<{ speaker?: string; speaker_name?: string }> | undefined,
): string | undefined {
  const speakers: string[] = [];
  const namesBySpeaker = new Map<string, string>();

  for (const segment of segments || []) {
    const speaker = segment.speaker?.trim();
    if (!speaker) continue;
    if (!speakers.includes(speaker)) speakers.push(speaker);

    const name = segment.speaker_name?.trim();
    if (
      name &&
      name.length > 1 &&
      name.toLowerCase() !== speaker.toLowerCase() &&
      !/^speaker_\d+$/i.test(name)
    ) {
      namesBySpeaker.set(speaker, name);
    }
  }

  if (speakers.length > 0 && speakers.every((speaker) => namesBySpeaker.has(speaker))) {
    return [...new Set(speakers.map((speaker) => namesBySpeaker.get(speaker)))].join(", ");
  }

  return fallback?.trim() || undefined;
}

const meetingTypes = new Set([
  "product",
  "sales_client",
  "engineering",
  "hr_recruitment",
  "finance_legal",
  "review_retro",
  "internal_sync",
  "other",
]);

const meetingTypeLabels: Record<string, string> = {
  product: "Product strategy",
  sales_client: "Sales / client",
  engineering: "Engineering",
  hr_recruitment: "Recruitment",
  finance_legal: "Finance / legal",
  review_retro: "Review / retrospective",
  internal_sync: "Internal meeting",
  other: "General meeting",
};

export function getSidebarSectionTitle(title: string): string {
  const words = title.trim().split(/\s+/).slice(0, 3);
  while (words.length > 1 && /^(and|or|&)$/i.test(words[words.length - 1].replace(/[.,;:]$/, ""))) {
    words.pop();
  }
  return words.join(" ").replace(/[,\s;:]+$/, "");
}

function groupMoMRows(rows: MoMRow[]): MoMPointGroup[] {
  const groups: MoMPointGroup[] = [];
  const groupsByTitle = new Map<string, MoMPointGroup>();

  for (const row of rows) {
    const label = row.label.trim();
    const title = !label || label.toLowerCase() === "today" ? "Discussion" : label;
    const key = title.toLowerCase();
    let group = groupsByTitle.get(key);
    if (!group) {
      group = { title, rows: [] };
      groupsByTitle.set(key, group);
      groups.push(group);
    }
    group.rows.push(row);
  }

  return groups;
}

function formatPdfDate(date: string): string {
  const match = /^(\d{1,2})\.(\d{1,2})\.(\d{4})$/.exec(date.trim());
  if (!match) return date;

  const day = Number(match[1]);
  const month = Number(match[2]);
  const year = Number(match[3]);
  const parsed = new Date(Date.UTC(year, month - 1, day));
  if (
    parsed.getUTCFullYear() !== year ||
    parsed.getUTCMonth() !== month - 1 ||
    parsed.getUTCDate() !== day
  ) {
    return date;
  }

  const monthName = new Intl.DateTimeFormat("en", {
    month: "long",
    timeZone: "UTC",
  }).format(parsed);
  return `${monthName} ${day}, ${year}`;
}

export function MoMDocument({
  document,
  authorName,
  pdfMode = false,
  pdfDesktopView = false,
}: MoMDocumentProps) {
  const [activeSection, setActiveSection] = useState("mom-summary");
  const [showSectionsSidebar, setShowSectionsSidebar] = useState(true);
  const meetingType = meetingTypes.has(document.meetingType)
    ? document.meetingType
    : "other";

  useEffect(() => {
    if (pdfMode || !("IntersectionObserver" in window)) return;
    const targets = Array.from(
      window.document.querySelectorAll<HTMLElement>(".mom-doc [data-mom-section]"),
    );
    const observer = new IntersectionObserver(
      (entries) => {
        const visible = entries
          .filter((entry) => entry.isIntersecting)
          .sort((left, right) => left.boundingClientRect.top - right.boundingClientRect.top)[0];
        if (visible) setActiveSection(visible.target.id);
      },
      { rootMargin: "-18% 0px -68% 0px", threshold: 0 },
    );
    targets.forEach((target) => observer.observe(target));
    return () => observer.disconnect();
  }, [document.sections.length, pdfMode]);

  return (
    <article
      className={`mom-doc${pdfMode ? " mom-doc--pdf" : ""}${pdfDesktopView ? " mom-doc--pdf-desktop" : ""}`}
      data-meeting-type={meetingType}
      lang="en"
    >
      <header className="mom-doc__topbar">
        <div className="mom-doc__brand">
          <span className="mom-doc__brand-mark">
            <PhosphorIcon name="file-text" weight="regular" />
          </span>
          <span>{document.signoff.generator}</span>
          <span className="mom-doc__brand-separator" aria-hidden="true">/</span>
          <span className="mom-doc__brand-caption">Meeting notes</span>
        </div>
        <div className="mom-doc__topbar-meta">
          {!pdfMode && (
            <button
              type="button"
              className="mom-doc__rail-toggle"
              aria-controls="mom-section-nav"
              aria-expanded={showSectionsSidebar}
              onClick={() => setShowSectionsSidebar((visible) => !visible)}
            >
              {showSectionsSidebar ? "Hide sections" : "Show sections"}
            </button>
          )}
          <span className="mom-doc__type-chip">{meetingType.replace("_", " ")}</span>
          <span className="mom-doc__topbar-date">{document.meta.date}</span>
        </div>
      </header>

      <div className={`mom-doc__layout${showSectionsSidebar ? "" : " mom-doc__layout--no-rail"}`}>
        <nav
          id="mom-section-nav"
          className="mom-doc__rail"
          aria-label="On this page"
          hidden={!showSectionsSidebar}
        >
          <p className="mom-doc__rail-title">On this page</p>
          <a
            href="#mom-summary"
            className={activeSection === "mom-summary" ? "is-active" : ""}
            aria-current={activeSection === "mom-summary" ? "location" : undefined}
          >
            <span className="mom-doc__rail-dot" />
            Summary
          </a>
          {document.sections.map((section, index) => {
            const id = `mom-section-${index + 1}`;
            return (
              <a
                href={`#${id}`}
                key={id}
                className={activeSection === id ? "is-active" : ""}
                aria-label={section.title}
                aria-current={activeSection === id ? "location" : undefined}
                title={section.title}
              >
                <span className="mom-doc__rail-dot" />
                {getSidebarSectionTitle(section.title)}
              </a>
            );
          })}
        </nav>

        <main className="mom-doc__main">
          {pdfMode && (
            <header className="mom-doc__pdf-heading">
              <p className="mom-doc__pdf-eyebrow">
                Meeting | {formatPdfDate(document.meta.date)}
                {document.meta.time ? ` at ${document.meta.time}` : ""} | {document.signoff.generator}
              </p>
              <h1>Minutes of Meeting</h1>
              <p><strong><em>{document.header.title}</em></strong></p>
              <div className="mom-doc__pdf-rule" aria-hidden="true" />
              <dl className="mom-doc__pdf-meta" aria-label="Meeting details">
                <div>
                  <dt>Date &amp; Time</dt>
                  <dd>
                    {formatPdfDate(document.meta.date)}
                    {document.meta.time ? ` at ${document.meta.time}` : ""}
                  </dd>
                </div>
                <div>
                  <dt>Project / Meeting Type</dt>
                  <dd>{meetingTypeLabels[meetingType]}</dd>
                </div>
                {document.meta.participants && (
                  <div>
                    <dt>Participants</dt>
                    <dd>{document.meta.participants}</dd>
                  </div>
                )}
              </dl>
            </header>
          )}
          <header className="mom-doc__hero">
            <div className="mom-doc__hero-content">
              <h1>{document.header.title}</h1>
              <p className="mom-doc__tagline">{document.header.tagline}</p>
              <div className="mom-doc__meta-chips" aria-label="Meeting details">
                <span className="mom-doc__meta-chip">
                  <PhosphorIcon name="calendar-blank" weight="regular" />
                  {document.meta.date}
                </span>
                {document.meta.time && (
                  <span className="mom-doc__meta-chip">
                    <PhosphorIcon name="clock" weight="regular" />
                    {document.meta.time}
                  </span>
                )}
                {document.meta.participants && (
                  <span className="mom-doc__meta-chip">
                    <PhosphorIcon name="users" weight="regular" />
                    {document.meta.participants}
                  </span>
                )}
              </div>
            </div>
          </header>

          <p className="mom-doc__greeting">
            <InlineText text={document.greeting} />
          </p>

          <section
            className="mom-doc__summary"
            id="mom-summary"
            data-mom-section
            aria-labelledby="mom-summary-title"
          >
            <div className="mom-doc__section-heading">
              <div>
                <h2 id="mom-summary-title">Summary</h2>
              </div>
            </div>
            <p className="mom-doc__summary-intro">
              <InlineText text={document.summary.intro} />
            </p>
            <div className="mom-doc__keypoints">
              {document.summary.keyPoints.map((point, index) => (
                <article
                  className="mom-doc__keypoint"
                  key={`${index}-${point}`}
                >
                  <span className="mom-doc__icon-tile mom-doc__icon-tile--large">
                    <PhosphorIcon
                      name="target"
                      weight="duotone"
                      className="mom-doc__icon"
                    />
                  </span>
                  <span className="mom-doc__keypoint-label">
                    Key point {index + 1}
                  </span>
                  <h3><InlineText text={point} /></h3>
                </article>
              ))}
            </div>
            {document.summary.next && (
              <div className="mom-doc__next">
                <span className="mom-doc__icon-tile mom-doc__icon-tile--next">
                  <PhosphorIcon name="arrow-right" weight="bold" />
                </span>
                <p><InlineText text={document.summary.next} /></p>
              </div>
            )}
          </section>

          <div className="mom-doc__topics">
            {document.sections.map((section, index) => (
              <section
                className="mom-doc__topic"
                data-mom-section
                id={`mom-section-${index + 1}`}
                key={`${index}-${section.title}`}
                aria-labelledby={`mom-section-title-${index + 1}`}
              >
                <header className="mom-doc__topic-header">
                  <div>
                    <h2 id={`mom-section-title-${index + 1}`}>{section.title}</h2>
                    <p>{section.subtitle}</p>
                  </div>
                </header>
                <div className="mom-doc__today-box">
                  <div className="mom-doc__point-groups">
                    {groupMoMRows(section.rows).map((group) => (
                      <div className="mom-doc__point-group" key={group.title}>
                        <h3 className="mom-doc__points-heading">{group.title}</h3>
                        <ul className="mom-doc__today-list">
                          {group.rows.map((row, rowIndex) => (
                            <li
                              className="mom-doc__today-point"
                              key={`${rowIndex}-${row.label}`}
                            >
                              <span className="mom-doc__icon-tile mom-doc__today-icon">
                                <PhosphorIcon
                                  name={getPhosphorIconForLabel(row.label)}
                                  weight="regular"
                                />
                              </span>
                              <span className="mom-doc__today-point-text">
                                <InlineText text={row.text} />
                              </span>
                            </li>
                          ))}
                        </ul>
                      </div>
                    ))}
                  </div>
                </div>
              </section>
            ))}
          </div>

          <footer className="mom-doc__footer">
            <div className="mom-doc__signoff">
              <p>{document.signoff.closing}</p>
              <strong>{authorName?.trim() || document.signoff.generator}</strong>
            </div>
            <p className="mom-doc__confidential">
              Generated by {document.signoff.generator}
              <span aria-hidden="true"> · </span>
              {document.meta.date}
              <span aria-hidden="true"> · </span>
              Confidential
            </p>
          </footer>
        </main>
      </div>
    </article>
  );
}
