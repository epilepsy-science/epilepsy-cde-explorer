// CDE release ("Publish") backend client.
//
// ⚠️ MOCKED GUESSES. Nothing below has been checked against a real service:
// the release endpoint, the feature-flag key, the management org ID and the
// auth scheme are all placeholders modelled on Pennsieve conventions (org
// feature flags live in `organization.features`, keys end in `_feature`).
// Every guess is in GUESSES, so swapping in the real values touches only this
// object. Search for "GUESS" to find them.
//
// Two backends share one interface:
//   - mock: in-memory and on by default in `vite dev`. It never touches the
//     network. Pick the simulated org with
//     localStorage['cde-release.mock-org'] = 'management' | 'management-no-flag' | 'other'.
//   - http: the guessed real calls. Used in production builds, or in dev with
//     VITE_CDE_RELEASE_MOCK=false. With no Pennsieve token it reports "no org",
//     so the button stays hidden.
//
// The UI check only decides whether to show the button. The release endpoint
// must enforce the same org and flag check itself.

/** GUESS: every unverified assumption, in one place. */
export const GUESSES = {
  /** GUESS: org feature-flag key for "CDE Release". */
  featureFlag: 'cde_release_feature',
  /** GUESS: node ID of the management organization. */
  managementOrgId:
    import.meta.env.VITE_CDE_MANAGEMENT_ORG_ID ?? 'N:organization:00000000-0000-0000-0000-000000000000',
  /** GUESS: Pennsieve API that returns the user and their org (with features). */
  pennsieveApiUrl: import.meta.env.VITE_PENNSIEVE_API_URL ?? 'https://api.pennsieve.io',
  /** GUESS: base URL of the cde-service API that owns the release flow. */
  cdeServiceUrl: import.meta.env.VITE_CDE_SERVICE_URL ?? 'https://api2.pennsieve.io/cde',
  /** GUESS: where a Pennsieve session token would be stored. This app has no Pennsieve sign-in yet. */
  pennsieveTokenStorageKey: 'cde-release.pennsieve-token',
} as const;

export interface ReleaseOrg {
  id: string;
  name: string;
  /** Server-side feature flags set on the org. */
  features: string[];
}

export type ReleaseStatus = 'queued' | 'running' | 'published' | 'failed';

/** GUESS: shape of the release endpoint's response. */
export interface ReleaseResult {
  release_id: string;
  status: ReleaseStatus;
  /** Present once the catalog version is assigned. */
  catalog_version?: string;
}

export interface CdeReleaseBackend {
  readonly kind: 'mock' | 'http';
  /** The caller's active org, or null if signed out or unknown. */
  getActiveOrg(): Promise<ReleaseOrg | null>;
  /** Start a CDE release. */
  publish(orgId: string): Promise<ReleaseResult>;
}

export class ReleaseError extends Error {
  constructor(public status: number, message: string) {
    super(message);
  }
}

// ── mock ────────────────────────────────────────────────────────────────────

type MockOrgKey = 'management' | 'management-no-flag' | 'other';

const MOCK_ORGS: Record<MockOrgKey, ReleaseOrg> = {
  management: {
    id: GUESSES.managementOrgId,
    name: 'CDE Management (mock)',
    features: [GUESSES.featureFlag],
  },
  'management-no-flag': {
    id: GUESSES.managementOrgId,
    name: 'CDE Management, flag off (mock)',
    features: [],
  },
  other: {
    id: 'N:organization:mock-other',
    name: 'Some Lab (mock)',
    features: [GUESSES.featureFlag],
  },
};

function readMockOrgKey(): MockOrgKey {
  try {
    const v = localStorage.getItem('cde-release.mock-org');
    if (v && v in MOCK_ORGS) return v as MockOrgKey;
  } catch {}
  return 'management';
}

const delay = (ms: number) => new Promise((r) => setTimeout(r, ms));

const mockBackend: CdeReleaseBackend = {
  kind: 'mock',
  async getActiveOrg() {
    await delay(150);
    return MOCK_ORGS[readMockOrgKey()];
  },
  async publish(orgId) {
    await delay(1200);
    // The mock enforces the same check the real server should.
    const org = MOCK_ORGS[readMockOrgKey()];
    if (org.id !== orgId || orgId !== GUESSES.managementOrgId || !org.features.includes(GUESSES.featureFlag)) {
      throw new ReleaseError(403, 'This organization is not allowed to release CDEs.');
    }
    return {
      release_id: `mock-${Date.now().toString(36)}`,
      status: 'queued',
    };
  },
};

// ── http (guessed) ──────────────────────────────────────────────────────────

function pennsieveToken(): string | null {
  try {
    return localStorage.getItem(GUESSES.pennsieveTokenStorageKey);
  } catch {
    return null;
  }
}

async function request<T>(url: string, init: RequestInit = {}): Promise<T> {
  const token = pennsieveToken();
  if (!token) throw new ReleaseError(401, 'Not signed in to Pennsieve.');
  const res = await fetch(url, {
    ...init,
    headers: {
      'content-type': 'application/json',
      authorization: `Bearer ${token}`,
      ...init.headers,
    },
  });
  if (!res.ok) {
    let message = `HTTP ${res.status}`;
    try {
      const body = await res.json();
      message = body?.message ?? body?.error?.message ?? message;
    } catch {}
    throw new ReleaseError(res.status, message);
  }
  return (await res.json()) as T;
}

const httpBackend: CdeReleaseBackend = {
  kind: 'http',
  async getActiveOrg() {
    if (!pennsieveToken()) return null;
    // GUESS: Pennsieve-style calls. GET /user gives the preferred org, and
    // GET /organizations/{id} gives { organization: { id, name, features } }.
    const user = await request<{ preferredOrganization?: string }>(`${GUESSES.pennsieveApiUrl}/user`);
    if (!user.preferredOrganization) return null;
    const { organization } = await request<{ organization: ReleaseOrg }>(
      `${GUESSES.pennsieveApiUrl}/organizations/${encodeURIComponent(user.preferredOrganization)}`,
    );
    return { id: organization.id, name: organization.name, features: organization.features ?? [] };
  },
  async publish(orgId) {
    // GUESS: POST {cde-service}/releases with the org ID. Returns 202 + ReleaseResult.
    return request<ReleaseResult>(`${GUESSES.cdeServiceUrl}/releases`, {
      method: 'POST',
      body: JSON.stringify({ organization_id: orgId }),
    });
  },
};

// The mock is on by default only in dev, so a production build never shows a fake button.
const useMock =
  import.meta.env.VITE_CDE_RELEASE_MOCK !== undefined
    ? import.meta.env.VITE_CDE_RELEASE_MOCK === 'true'
    : import.meta.env.DEV;

export const cdeReleaseBackend: CdeReleaseBackend = useMock ? mockBackend : httpBackend;

/** UI gate: is this the management org, and is the "CDE Release" flag on for it? */
export function canReleaseCdes(org: ReleaseOrg | null): boolean {
  return !!org && org.id === GUESSES.managementOrgId && org.features.includes(GUESSES.featureFlag);
}
