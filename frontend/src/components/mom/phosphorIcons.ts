export type PhosphorWeight = "bold" | "duotone" | "regular";
export type PhosphorIconName =
  | "arrow-right"
  | "calendar-blank"
  | "calendar-dots"
  | "circle"
  | "clock"
  | "compass"
  | "file-text"
  | "lightbulb"
  | "lightning"
  | "question"
  | "ruler"
  | "scales"
  | "seal-check"
  | "target"
  | "trend-up"
  | "user-circle"
  | "users"
  | "warning"
  | "warning-circle";

const iconByLabel: Record<string, PhosphorIconName> = {
  action: "lightning",
  benefit: "trend-up",
  brand: "file-text",
  date: "calendar-blank",
  decision: "seal-check",
  example: "lightbulb",
  "key point": "target",
  next: "arrow-right",
  "open question": "question",
  owner: "user-circle",
  people: "users",
  problem: "warning-circle",
  principle: "compass",
  risk: "warning",
  rule: "scales",
  standard: "ruler",
  timeline: "calendar-dots",
  today: "clock",
};

export const PHOSPHOR_ICON_NAMES: PhosphorIconName[] = [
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

const assets: Record<PhosphorWeight, Record<PhosphorIconName, string>> = {
  regular: {
    "arrow-right": new URL("./icons/regular/arrow-right.svg", import.meta.url).toString(),
    "calendar-blank": new URL("./icons/regular/calendar-blank.svg", import.meta.url).toString(),
    "calendar-dots": new URL("./icons/regular/calendar-dots.svg", import.meta.url).toString(),
    circle: new URL("./icons/regular/circle.svg", import.meta.url).toString(),
    clock: new URL("./icons/regular/clock.svg", import.meta.url).toString(),
    compass: new URL("./icons/regular/compass.svg", import.meta.url).toString(),
    "file-text": new URL("./icons/regular/file-text.svg", import.meta.url).toString(),
    lightbulb: new URL("./icons/regular/lightbulb.svg", import.meta.url).toString(),
    lightning: new URL("./icons/regular/lightning.svg", import.meta.url).toString(),
    question: new URL("./icons/regular/question.svg", import.meta.url).toString(),
    ruler: new URL("./icons/regular/ruler.svg", import.meta.url).toString(),
    scales: new URL("./icons/regular/scales.svg", import.meta.url).toString(),
    "seal-check": new URL("./icons/regular/seal-check.svg", import.meta.url).toString(),
    target: new URL("./icons/regular/target.svg", import.meta.url).toString(),
    "trend-up": new URL("./icons/regular/trend-up.svg", import.meta.url).toString(),
    "user-circle": new URL("./icons/regular/user-circle.svg", import.meta.url).toString(),
    users: new URL("./icons/regular/users.svg", import.meta.url).toString(),
    warning: new URL("./icons/regular/warning.svg", import.meta.url).toString(),
    "warning-circle": new URL("./icons/regular/warning-circle.svg", import.meta.url).toString(),
  },
  bold: {
    "arrow-right": new URL("./icons/bold/arrow-right-bold.svg", import.meta.url).toString(),
    "calendar-blank": new URL("./icons/bold/calendar-blank-bold.svg", import.meta.url).toString(),
    "calendar-dots": new URL("./icons/bold/calendar-dots-bold.svg", import.meta.url).toString(),
    circle: new URL("./icons/bold/circle-bold.svg", import.meta.url).toString(),
    clock: new URL("./icons/bold/clock-bold.svg", import.meta.url).toString(),
    compass: new URL("./icons/bold/compass-bold.svg", import.meta.url).toString(),
    "file-text": new URL("./icons/bold/file-text-bold.svg", import.meta.url).toString(),
    lightbulb: new URL("./icons/bold/lightbulb-bold.svg", import.meta.url).toString(),
    lightning: new URL("./icons/bold/lightning-bold.svg", import.meta.url).toString(),
    question: new URL("./icons/bold/question-bold.svg", import.meta.url).toString(),
    ruler: new URL("./icons/bold/ruler-bold.svg", import.meta.url).toString(),
    scales: new URL("./icons/bold/scales-bold.svg", import.meta.url).toString(),
    "seal-check": new URL("./icons/bold/seal-check-bold.svg", import.meta.url).toString(),
    target: new URL("./icons/bold/target-bold.svg", import.meta.url).toString(),
    "trend-up": new URL("./icons/bold/trend-up-bold.svg", import.meta.url).toString(),
    "user-circle": new URL("./icons/bold/user-circle-bold.svg", import.meta.url).toString(),
    users: new URL("./icons/bold/users-bold.svg", import.meta.url).toString(),
    warning: new URL("./icons/bold/warning-bold.svg", import.meta.url).toString(),
    "warning-circle": new URL("./icons/bold/warning-circle-bold.svg", import.meta.url).toString(),
  },
  duotone: {
    "arrow-right": new URL("./icons/duotone/arrow-right-duotone.svg", import.meta.url).toString(),
    "calendar-blank": new URL("./icons/duotone/calendar-blank-duotone.svg", import.meta.url).toString(),
    "calendar-dots": new URL("./icons/duotone/calendar-dots-duotone.svg", import.meta.url).toString(),
    circle: new URL("./icons/duotone/circle-duotone.svg", import.meta.url).toString(),
    clock: new URL("./icons/duotone/clock-duotone.svg", import.meta.url).toString(),
    compass: new URL("./icons/duotone/compass-duotone.svg", import.meta.url).toString(),
    "file-text": new URL("./icons/duotone/file-text-duotone.svg", import.meta.url).toString(),
    lightbulb: new URL("./icons/duotone/lightbulb-duotone.svg", import.meta.url).toString(),
    lightning: new URL("./icons/duotone/lightning-duotone.svg", import.meta.url).toString(),
    question: new URL("./icons/duotone/question-duotone.svg", import.meta.url).toString(),
    ruler: new URL("./icons/duotone/ruler-duotone.svg", import.meta.url).toString(),
    scales: new URL("./icons/duotone/scales-duotone.svg", import.meta.url).toString(),
    "seal-check": new URL("./icons/duotone/seal-check-duotone.svg", import.meta.url).toString(),
    target: new URL("./icons/duotone/target-duotone.svg", import.meta.url).toString(),
    "trend-up": new URL("./icons/duotone/trend-up-duotone.svg", import.meta.url).toString(),
    "user-circle": new URL("./icons/duotone/user-circle-duotone.svg", import.meta.url).toString(),
    users: new URL("./icons/duotone/users-duotone.svg", import.meta.url).toString(),
    warning: new URL("./icons/duotone/warning-duotone.svg", import.meta.url).toString(),
    "warning-circle": new URL("./icons/duotone/warning-circle-duotone.svg", import.meta.url).toString(),
  },
};

const iconCache = new Map<string, Promise<string>>();
const fallbackIcon =
  '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 256 256" width="1em" height="1em" fill="currentColor" aria-hidden="true" focusable="false"><circle cx="128" cy="128" r="80" fill="currentColor"/></svg>';

export function getPhosphorIconForLabel(label: string): PhosphorIconName {
  return iconByLabel[label.trim().toLowerCase()] ?? "circle";
}

function isPhosphorIconName(name: string): name is PhosphorIconName {
  return Object.prototype.hasOwnProperty.call(assets.regular, name);
}

function normalizeSvg(svg: string): string {
  const openingTag = svg.match(/<svg\b[^>]*>/i)?.[0];
  if (!openingTag || /<script\b|<foreignObject\b|\son[a-z]+\s*=/i.test(svg)) {
    throw new Error("Vendored icon is not a safe Phosphor SVG.");
  }
  const attributes = openingTag
    .slice(4, -1)
    .replace(/\s+(?:width|height|fill|aria-hidden|focusable)="[^"]*"/gi, "");
  const normalizedOpeningTag =
    `<svg${attributes} width="1em" height="1em" fill="currentColor" aria-hidden="true" focusable="false">`;
  return svg.replace(openingTag, normalizedOpeningTag);
}

export function getPhosphorSvg(
  name: string,
  weight: PhosphorWeight = "regular",
): Promise<string> {
  const iconName = isPhosphorIconName(name) ? name : "circle";
  if (!isPhosphorIconName(name)) {
    console.warn(`Unknown Phosphor icon "${name}"; using circle.`);
  }
  const cacheKey = `${weight}:${iconName}`;
  const cached = iconCache.get(cacheKey);
  if (cached) return cached;

  const request = fetch(assets[weight][iconName])
    .then((response) => {
      if (!response.ok) throw new Error(`Icon request failed with ${response.status}.`);
      return response.text();
    })
    .then(normalizeSvg)
    .catch((error: unknown) => {
      console.warn(`Could not load Phosphor icon "${iconName}".`, error);
      return fallbackIcon;
    });
  iconCache.set(cacheKey, request);
  return request;
}

export function preloadPhosphorIcons(
  icons: Array<{ name: PhosphorIconName; weight: PhosphorWeight }>,
): Promise<string[]> {
  return Promise.all(icons.map(({ name, weight }) => getPhosphorSvg(name, weight)));
}
