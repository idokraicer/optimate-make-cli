// Organization-scoped Make API tokens in the OS credential store (macOS Keychain, libsecret,
// Windows Credential Manager) via Bun.secrets, under the "make-fixer" service, one entry per
// organization: api-token:org:<id>. A non-secret index file lists which organizations have
// tokens (and their zone), since Bun.secrets cannot enumerate. Mirrors the MCP GrantStore.
//
// Make now issues API tokens bound to a single organization. A user-level token (the legacy
// MAKE_API_TOKEN) still reaches every organization the user belongs to and stays supported as
// the fallback.

import { homedir } from "node:os";
import { join } from "node:path";
import { fileIndex, SECRET_SERVICE, type SecretsBackend } from "../mcp/grant-store";

export const ORG_TOKEN_INDEX_PATH = join(homedir(), ".make-fixer", "api-tokens.json");

export interface OrgTokenSummary {
  organizationId: number;
  organizationName: string | null;
  /** Zone base URL, e.g. https://eu1.make.com */
  baseUrl: string;
  savedAt: number;
}

export interface OrgToken extends OrgTokenSummary {
  token: string;
}

interface OrgTokenIndexBackend {
  read(): Promise<OrgTokenSummary[]>;
  write(entries: OrgTokenSummary[]): Promise<void>;
}

export class OrgTokenStore {
  constructor(
    private readonly secrets: SecretsBackend = Bun.secrets,
    private readonly index: OrgTokenIndexBackend = fileIndex<OrgTokenSummary>(ORG_TOKEN_INDEX_PATH),
  ) {}

  async set(entry: OrgToken): Promise<void> {
    await this.secrets.set({ service: SECRET_SERVICE, name: orgTokenName(entry.organizationId), value: entry.token });
    const { token: _t, ...summary } = entry;
    const entries = (await this.index.read()).filter((e) => e.organizationId !== entry.organizationId);
    entries.push(summary);
    entries.sort((a, b) => a.organizationId - b.organizationId);
    await this.index.write(entries);
  }

  async get(organizationId: number): Promise<OrgToken | null> {
    const summary = (await this.index.read()).find((e) => e.organizationId === organizationId);
    if (!summary) return null;
    const token = await this.secrets.get({ service: SECRET_SERVICE, name: orgTokenName(organizationId) });
    return token ? { ...summary, token } : null;
  }

  /** Every stored token whose secret is still present. */
  async loadAll(): Promise<OrgToken[]> {
    const out: OrgToken[] = [];
    for (const summary of await this.index.read()) {
      const token = await this.secrets.get({ service: SECRET_SERVICE, name: orgTokenName(summary.organizationId) });
      if (token) out.push({ ...summary, token });
    }
    return out;
  }

  async list(): Promise<OrgTokenSummary[]> {
    return await this.index.read();
  }

  async delete(organizationId: number): Promise<boolean> {
    const deleted = await this.secrets.delete({ service: SECRET_SERVICE, name: orgTokenName(organizationId) });
    const entries = await this.index.read();
    await this.index.write(entries.filter((e) => e.organizationId !== organizationId));
    return deleted;
  }
}

export function orgTokenName(organizationId: number): string {
  return `api-token:org:${organizationId}`;
}

/**
 * The tokens a client may use: per-organization tokens plus an optional user-level
 * fallback token that reaches every organization.
 */
export interface CredentialSet {
  defaultToken?: string;
  orgTokens: Array<{ organizationId: number; baseUrl: string; token: string }>;
}

export function tokenForOrganization(credentials: CredentialSet, organizationId: number): string | undefined {
  return credentials.orgTokens.find((t) => t.organizationId === organizationId)?.token ?? credentials.defaultToken;
}

/**
 * Tokens worth trying in a zone when the organization is not known yet: the user-level
 * token first (it reaches everything), then org tokens stored for that zone.
 */
export function candidateTokens(credentials: CredentialSet, baseUrl: string): string[] {
  const zone = normalizeZone(baseUrl);
  const tokens: string[] = [];
  if (credentials.defaultToken) tokens.push(credentials.defaultToken);
  for (const t of credentials.orgTokens) {
    if (normalizeZone(t.baseUrl) === zone && !tokens.includes(t.token)) tokens.push(t.token);
  }
  return tokens;
}

/**
 * Retry order for a request refused while the organization is unknown: the user-level
 * token in the current zone, then org tokens in the current zone, then org tokens in
 * other zones (each paired with its own zone).
 */
export function fallbackCandidates(
  credentials: CredentialSet,
  baseUrl: string,
): Array<{ token: string; baseUrl: string }> {
  const zone = normalizeZone(baseUrl);
  const out: Array<{ token: string; baseUrl: string }> = [];
  if (credentials.defaultToken) out.push({ token: credentials.defaultToken, baseUrl: zone });
  const sameZone = credentials.orgTokens.filter((t) => normalizeZone(t.baseUrl) === zone);
  const otherZones = credentials.orgTokens.filter((t) => normalizeZone(t.baseUrl) !== zone);
  for (const t of [...sameZone, ...otherZones]) out.push({ token: t.token, baseUrl: normalizeZone(t.baseUrl) });
  return out;
}

export function normalizeZone(baseUrl: string): string {
  return baseUrl.replace(/\/+$/, "").toLowerCase();
}
