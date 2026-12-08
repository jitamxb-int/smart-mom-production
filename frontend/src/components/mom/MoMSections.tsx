"use client";

import { useEffect, useState } from "react";
import {
  getPhosphorSvg,
  type PhosphorIconName,
  type PhosphorWeight,
} from "./phosphorIcons";

interface PhosphorIconProps {
  name: PhosphorIconName;
  weight?: PhosphorWeight;
  className?: string;
}

export function PhosphorIcon({
  name,
  weight = "regular",
  className,
}: PhosphorIconProps) {
  const [svg, setSvg] = useState("");

  useEffect(() => {
    let active = true;
    getPhosphorSvg(name, weight).then((markup) => {
      if (active) setSvg(markup);
    });
    return () => {
      active = false;
    };
  }, [name, weight]);

  return (
    <span
      className={className}
      aria-hidden="true"
      data-phosphor-icon={name}
      data-phosphor-weight={weight}
      dangerouslySetInnerHTML={{ __html: svg }}
    />
  );
}

interface InlineTextProps {
  text: string;
}

export function InlineText({ text }: InlineTextProps) {
  const parts: Array<{ text: string; emphasized: boolean }> = [];
  const emphasis = /_([^_\r\n]+)_/g;
  let cursor = 0;
  let match: RegExpExecArray | null;

  while ((match = emphasis.exec(text)) !== null) {
    if (match.index > cursor) {
      parts.push({
        text: text.slice(cursor, match.index).replace(/_/g, ""),
        emphasized: false,
      });
    }
    parts.push({ text: match[1], emphasized: true });
    cursor = match.index + match[0].length;
  }
  if (cursor < text.length) {
    parts.push({ text: text.slice(cursor).replace(/_/g, ""), emphasized: false });
  }

  return (
    <>
      {parts.map((part, index) =>
        part.emphasized ? (
          <em key={index}>{part.text}</em>
        ) : (
          <span key={index}>{part.text}</span>
        ),
      )}
    </>
  );
}
