import { describe, expect, test } from "bun:test";
import { parseFile } from "./parse.ts";
import { renderTopic } from "./render.ts";
import type { SourceType, TopicData } from "./types.ts";
import { Warnings } from "./warnings.ts";

function topic(files: { name: string; type: SourceType; text: string }[]): { data: TopicData; warnings: Warnings } {
  const data: TopicData = { domain: [], cidr: [], classical: [] };
  const warnings = new Warnings();
  for (const f of files) parseFile(data, f.text, f.name, ".list", f.type, warnings);
  return { data, warnings };
}

describe("renderTopic", () => {
  test("domains: normalized and split into mihomo domain and classical outputs", () => {
    const { data, warnings } = topic([
      {
        name: "a/classical/t.list",
        type: "classical",
        text: [
          "DOMAIN,x.com", // covered by +.x.com from the other file
          "DOMAIN-SUFFIX,suffix.com",
          "DOMAIN,deep.suffix.com", // covered by suffix.com
          "DOMAIN-WILDCARD,*.sub.com", // lossless: same as .sub.com
          "DOMAIN-WILDCARD,cdn?.glob.com",
          "DOMAIN-KEYWORD,ads",
          "DOMAIN,ads.example.com", // kept for mihomo (no keyword there)
        ].join("\n"),
      },
      { name: "b/domain/t.list", type: "domain", text: "+.x.com\n*.one.com\n.sub.com\n" },
    ]);
    const r = renderTopic("t", data);

    expect(r.mihomoDomain).toEqual(["ads.example.com", "*.one.com", ".sub.com", "+.suffix.com", "+.x.com"]);
    expect(r.mihomoClassical).toEqual(["DOMAIN-KEYWORD,ads", "DOMAIN-WILDCARD,cdn?.glob.com"]);
    expect(warnings.total).toBe(0);
  });

  test("mihomo's one-label `*` patterns are copied as written", () => {
    const { data } = topic([
      {
        name: "a/domain/f.list",
        type: "domain",
        text: [
          "*",
          "*.*",
          "*.lan",
          "time.*.com",
          "+.stun.*.*",
          ".turn.*.*",
          "xbox.*.*.microsoft.com",
          "+.plain.com",
          ".plain2.com",
        ].join("\n"),
      },
    ]);
    const r = renderTopic("f", data);

    expect(r.mihomoDomain).toEqual([
      "*",
      "*.*",
      "+.stun.*.*",
      ".turn.*.*",
      "time.*.com",
      "xbox.*.*.microsoft.com",
      "+.plain.com",
      ".plain2.com",
      "*.lan",
    ]);
  });

  test("classical DOMAIN-WILDCARD goes to classical while the same pattern from a domain file stays in domain", () => {
    const { data } = topic([
      { name: "a/classical/t.list", type: "classical", text: "DOMAIN-WILDCARD,time.*.com\n" },
      { name: "b/domain/t.list", type: "domain", text: "time.*.com\n" },
    ]);
    const r = renderTopic("t", data);
    expect(r.mihomoDomain).toEqual(["time.*.com"]);
    expect(r.mihomoClassical).toEqual(["DOMAIN-WILDCARD,time.*.com"]);
  });

  test("ipcidr: bare and merged, v4 before v6", () => {
    const { data } = topic([
      {
        name: "c/classical/t.list",
        type: "classical",
        text: "IP-CIDR6,2001:db8::/33,no-resolve\nIP-CIDR,10.0.0.0/25\nIP-CIDR,10.0.0.128/25\nIP-CIDR6,2001:db8:8000::/33",
      },
    ]);
    const r = renderTopic("t", data);
    expect(r.mihomoIpcidr).toEqual(["10.0.0.0/24", "2001:db8::/32"]);
  });

  test("a category with nothing to write yields no lines at all", () => {
    const { data } = topic([{ name: "a/ipcidr/t.list", type: "ipcidr", text: "1.1.1.1\n" }]);
    const r = renderTopic("t", data);
    expect(r.mihomoDomain).toEqual([]);
    expect(r.mihomoClassical).toEqual([]);
    expect(r.mihomoIpcidr).toEqual(["1.1.1.1/32"]);
  });

  test("a keyword-only topic is a classical rule for mihomo with no warnings", () => {
    const { data, warnings } = topic([{ name: "a/classical/t.list", type: "classical", text: "DOMAIN-KEYWORD,tracker" }]);
    const r = renderTopic("t", data);
    expect(r.mihomoDomain).toEqual([]);
    expect(r.mihomoClassical).toEqual(["DOMAIN-KEYWORD,tracker"]);
    expect(warnings.total).toBe(0);
  });
});

describe("mihomo classical rule set", () => {
  test("holds keyword, wildcard, regex and process rules, grouped by type, sorted, identical lines once", () => {
    const { data } = topic([
      {
        name: "a/classical/t.list",
        type: "classical",
        text: [
          "PROCESS-NAME,curl",
          "DOMAIN-REGEX,^ad[0-9]+\\.example\\.com$",
          "DOMAIN-KEYWORD,zzz",
          "DOMAIN-KEYWORD,aaa",
          "DOMAIN-WILDCARD,cdn?.x.org",
          "PROCESS-NAME,curl",
          "DOMAIN-SUFFIX,plain.com",
          "IP-CIDR,1.1.1.0/24",
        ].join("\n"),
      },
      { name: "b/classical/t.list", type: "classical", text: "DOMAIN-KEYWORD,aaa\nPROCESS-NAME,Another App.exe\n" },
    ]);
    const r = renderTopic("t", data);
    expect(r.mihomoClassical).toEqual([
      "DOMAIN-KEYWORD,aaa",
      "DOMAIN-KEYWORD,zzz",
      "DOMAIN-WILDCARD,cdn?.x.org",
      "DOMAIN-REGEX,^ad[0-9]+\\.example\\.com$",
      "PROCESS-NAME,Another App.exe",
      "PROCESS-NAME,curl",
    ]);
    expect(r.mihomoDomain).toEqual(["+.plain.com"]);
    expect(r.mihomoIpcidr).toEqual(["1.1.1.0/24"]);
  });

  test("keeps a keyword or wildcard that a suffix in the domain set covers", () => {
    const { data } = topic([
      {
        name: "a/classical/t.list",
        type: "classical",
        text: "DOMAIN-SUFFIX,x.com\nDOMAIN-WILDCARD,a?.x.com\nDOMAIN-KEYWORD,x.com",
      },
    ]);
    const r = renderTopic("t", data);
    expect(r.mihomoDomain).toEqual(["+.x.com"]);
    expect(r.mihomoClassical).toEqual(["DOMAIN-KEYWORD,x.com", "DOMAIN-WILDCARD,a?.x.com"]);
  });
});

describe("renderTopic platforms", () => {
  const input = () =>
    topic([
      {
        name: "a/classical/t.list",
        type: "classical",
        text: "PROCESS-NAME,curl\nDOMAIN-KEYWORD,k\nDOMAIN,a.com\nIP-CIDR,1.1.1.0/24",
      },
      { name: "b/domain/t.list", type: "domain", text: "*.lan\n" },
    ]);

  test("disabled mihomo yields empty output", () => {
    const { data } = input();
    const r = renderTopic("t", data, { mihomo: false });
    expect(r.mihomoDomain).toEqual([]);
    expect(r.mihomoIpcidr).toEqual([]);
    expect(r.mihomoClassical).toEqual([]);
  });

  test("mihomo is rendered by default", () => {
    const { data } = input();
    const r = renderTopic("t", data);
    expect(r.mihomoDomain.length).toBeGreaterThan(0);
    expect(r.mihomoIpcidr.length).toBeGreaterThan(0);
    expect(r.mihomoClassical.length).toBeGreaterThan(0);
  });
});
