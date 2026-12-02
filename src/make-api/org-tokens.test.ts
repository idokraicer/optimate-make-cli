import { describe, expect, test } from "bun:test";
import { MakeApiClient } from "./client";
import { OrgTokenStore, candidateTokens, type CredentialSet, type OrgTokenSummary } from "./org-tokens";
import type { SecretsBackend } from "../mcp/grant-store";

function memoryStore() {
  const values = new Map<string, string>();
  const secrets: SecretsBackend = {
    get: async ({ name }) => values.get(name) ?? null,
    set: async ({ name, value }) => void values.set(name, value),
    delete: async ({ name }) => values.delete(name),
  };
  let index: OrgTokenSummary[] = [];
  const store = new OrgTokenStore(secrets, {
    read: async () => index,
    write: async (entries) => void (index = entries),
  });
  return { store, values, index: () => index };
}

/** Fake Make API: each token may read only the scenarios/teams/orgs of its organization. */
function fakeMake(access: Record<string, number>, calls: string[]) {
  const scenarioOrg: Record<number, number> = { 501: 1, 502: 2 };
  return {
    request: async (url: string | URL, init: RequestInit) => {
      const token = new Headers(init.headers).get("Authorization")!.replace("Token ", "");
      const path = new URL(String(url)).pathname;
      calls.push(`${token} ${init.method ?? "GET"} ${path}`);
      const scenario = path.match(/\/scenarios\/(\d+)$/);
      const org = path.match(/\/organizations\/(\d+)$/);
      const owner = scenario ? scenarioOrg[Number(scenario[1])] : org ? Number(org[1]) : undefined;
      const allowed = token === "user" || access[token] === owner;
      if (!allowed) return new Response("forbidden", { status: 403 });
      if (scenario) return Response.json({ scenario: { id: Number(scenario[1]), organizationId: owner, teamId: owner! * 10 } });
      if (org) return Response.json({ organization: { id: owner, name: `Org ${owner}` } });
      return Response.json({});
    },
  };
}

const orgOnly: CredentialSet = {
  orgTokens: [
    { organizationId: 1, baseUrl: "https://eu1.make.com", token: "t1" },
    { organizationId: 2, baseUrl: "https://eu1.make.com", token: "t2" },
    { organizationId: 3, baseUrl: "https://us1.make.com", token: "t3" },
  ],
};

describe("OrgTokenStore", () => {
  test("keeps secrets out of the index and round-trips tokens", async () => {
    const { store, values, index } = memoryStore();
    await store.set({ organizationId: 7, organizationName: "Acme", baseUrl: "https://eu2.make.com", token: "secret", savedAt: 1 });
    expect(JSON.stringify(index())).not.toContain("secret");
    expect(values.get("api-token:org:7")).toBe("secret");
    expect((await store.get(7))?.token).toBe("secret");
    expect(await store.loadAll()).toHaveLength(1);
    expect(await store.delete(7)).toBe(true);
    expect(await store.list()).toEqual([]);
  });
});

describe("candidateTokens", () => {
  test("puts the user-level token first and keeps only org tokens for the zone", () => {
    expect(candidateTokens({ ...orgOnly, defaultToken: "user" }, "https://eu1.make.com/")).toEqual(["user", "t1", "t2"]);
    expect(candidateTokens(orgOnly, "https://us1.make.com")).toEqual(["t3"]);
  });
});

describe("MakeApiClient with org tokens", () => {
  test("finds the right org token for a scenario, then pins it", async () => {
    const calls: string[] = [];
    const client = new MakeApiClient({
      credentials: orgOnly,
      baseUrl: "https://eu1.make.com",
      coordinator: fakeMake({ t1: 1, t2: 2, t3: 3 }, calls),
    });
    expect(await client.discoverOrganizationForScenario(502)).toBe(true);
    calls.length = 0;
    await client.fetchScenario(502);
    expect(calls).toEqual(["t2 GET /api/v2/scenarios/502"]);
  });

  test("uses the org's own token once the org is known, even with a user token set", async () => {
    const calls: string[] = [];
    const client = new MakeApiClient({
      credentials: { ...orgOnly, defaultToken: "user" },
      baseUrl: "https://eu1.make.com",
      coordinator: fakeMake({ t1: 1, t2: 2 }, calls),
    });
    await client.discoverOrganization(1);
    expect(calls[calls.length - 1]).toBe("t1 GET /api/v2/organizations/1");
  });

  test("never retries a mutation with another org's token", async () => {
    const calls: string[] = [];
    const client = new MakeApiClient({
      credentials: orgOnly,
      baseUrl: "https://eu1.make.com",
      coordinator: fakeMake({ t1: 1, t2: 2 }, calls),
    });
    await client.pushBlueprint(502, { name: "x", flow: [], metadata: {} } as any).catch(() => undefined);
    expect(calls).toEqual(["t1 PATCH /api/v2/scenarios/502"]);
  });

  test("a plain token keeps the old single-token behaviour", async () => {
    const calls: string[] = [];
    const client = new MakeApiClient({
      token: "t1",
      baseUrl: "https://eu1.make.com",
      coordinator: fakeMake({ t1: 1 }, calls),
    });
    await client.fetchScenario(502).catch(() => undefined);
    expect(calls).toEqual(["t1 GET /api/v2/scenarios/502"]);
  });

  test("moves to the org token's zone once the org is known", async () => {
    const hosts: string[] = [];
    const client = new MakeApiClient({
      credentials: orgOnly,
      baseUrl: "https://eu1.make.com",
      coordinator: {
        request: async (url: string | URL) => {
          hosts.push(new URL(String(url)).host);
          return Response.json({ organization: { id: 3 } });
        },
      },
    });
    await client.discoverOrganization(3);
    expect(hosts).toEqual(["us1.make.com"]);
    expect(client.getBaseUrl()).toBe("https://us1.make.com");
  });

  test("falls back to an org token in another zone when the current zone refuses (401)", async () => {
    const calls: string[] = [];
    const client = new MakeApiClient({
      credentials: { orgTokens: [{ organizationId: 3, baseUrl: "https://us1.make.com", token: "t3" }] },
      baseUrl: "https://us2.make.com",
      coordinator: {
        request: async (url: string | URL, init: RequestInit) => {
          const token = new Headers(init.headers).get("Authorization");
          const host = new URL(String(url)).host;
          calls.push(`${token} ${host}`);
          return host === "us1.make.com" ? Response.json({ team: { id: 30, organizationId: 3 } }) : new Response("no", { status: 401 });
        },
      },
    });
    expect((await client.fetchTeam(30)).organizationId).toBe(3);
    expect(calls).toEqual(["Token t3 us2.make.com", "Token t3 us1.make.com"]);
    expect(client.getBaseUrl()).toBe("https://us1.make.com");
  });

  test("lists apps through /imt/apps for org-scoped tokens refused on /imt/apps-meta", async () => {
    const paths: string[] = [];
    const client = new MakeApiClient({
      credentials: { orgTokens: [{ organizationId: 1, baseUrl: "https://eu1.make.com", token: "t1" }] },
      baseUrl: "https://eu1.make.com",
      coordinator: {
        request: async (url: string | URL) => {
          const u = new URL(String(url));
          paths.push(u.pathname + u.search);
          if (u.pathname.endsWith("/apps-meta")) {
            return Response.json({ detail: "Organization-bound request can't be used outside of the Organization Context.", code: "SC403" }, { status: 403 });
          }
          return Response.json({ apps: [
            { name: "google-sheets", label: "Google Sheets", version: "1.5.21", public: false },
            { name: "google-sheets", label: "Google Sheets", version: "2.30.5", public: true },
          ] });
        },
      },
    });
    const apps = await client.fetchApps();
    expect(paths).toEqual(["/api/v2/imt/apps-meta", "/api/v2/imt/apps?organizationId=1"]);
    expect(apps.map((a) => [a.name, a.version])).toEqual([["google-sheets", 2]]);
  });
});
