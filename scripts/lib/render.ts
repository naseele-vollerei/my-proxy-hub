import { formatCidr, mergeCidrs } from "./cidr.ts";
import { dedupDomains, sortDomains } from "./domain.ts";
import type { DomainEntry, Platform, TopicData } from "./types.ts";

/** Lines of each output file. An empty array means the file is not written. */
export interface RenderedTopic {
  mihomoDomain: string[];
  mihomoIpcidr: string[];
  /** What a domain rule set cannot hold: DOMAIN-KEYWORD, DOMAIN-WILDCARD, DOMAIN-REGEX, PROCESS-NAME. Text only, no `.mrs`. */
  mihomoClassical: string[];
}

function mihomoDomainLines(entries: DomainEntry[]): string[] {
  const lines: string[] = [];
  for (const e of sortDomains(entries)) {
    switch (e.kind) {
      case "exact":
      case "single":
        lines.push(e.value);
        break;
      case "suffix":
        lines.push(`+.${e.value}`);
        break;
      case "sub":
        lines.push(`.${e.value}`);
        break;
      // No domain rule-set form; they go to the classical list.
      case "keyword":
      case "wildcard":
        break;
    }
  }
  return lines;
}

const CLASSICAL_ORDER = ["DOMAIN-KEYWORD", "DOMAIN-WILDCARD", "DOMAIN-REGEX", "PROCESS-NAME"] as const;

/**
 * Mihomo classical rule set: the rules a domain/ipcidr set cannot express. Taken from the raw entries, not the
 * de-duplicated ones, so a keyword or wildcard is never dropped for being covered by a suffix in the domain set.
 * Only identical lines are merged.
 */
function mihomoClassicalLines(data: TopicData): string[] {
  const found: { type: (typeof CLASSICAL_ORDER)[number]; value: string }[] = [];
  for (const e of data.domain) {
    if (e.kind === "keyword") found.push({ type: "DOMAIN-KEYWORD", value: e.value });
    else if (e.kind === "wildcard") found.push({ type: "DOMAIN-WILDCARD", value: e.value });
  }
  for (const e of data.classical) found.push({ type: e.type, value: e.value });

  const lines = new Map<string, { rank: number; value: string }>();
  for (const f of found) lines.set(`${f.type},${f.value}`, { rank: CLASSICAL_ORDER.indexOf(f.type), value: f.value });
  return [...lines.entries()]
    .sort(([, a], [, b]) => a.rank - b.rank || (a.value < b.value ? -1 : a.value > b.value ? 1 : 0))
    .map(([line]) => line);
}

/**
 * Renders one topic for the platforms in `enabled`; disabled platforms get empty output.
 * Normalization and de-duplication happen once before mapping.
 */
export function renderTopic(
  _topic: string,
  data: TopicData,
  enabled: Record<Platform, boolean> = { mihomo: true },
): RenderedTopic {
  const out: RenderedTopic = {
    mihomoDomain: [],
    mihomoIpcidr: [],
    mihomoClassical: [],
  };
  if (!enabled.mihomo) return out;

  const domains = dedupDomains(data.domain);
  const cidrs = mergeCidrs(data.cidr);

  out.mihomoDomain = mihomoDomainLines(domains);
  out.mihomoIpcidr = cidrs.map(formatCidr);
  out.mihomoClassical = mihomoClassicalLines(data);
  return out;
}
