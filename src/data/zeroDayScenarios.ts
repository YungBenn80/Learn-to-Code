export interface SimulatedPacketTemplate {
  method: 'GET' | 'POST' | 'PATCH' | 'DELETE';
  path: string;
  ip: string;
  userAgent: string;
  headers: Record<string, string>;
  body?: string;
  isExploit: boolean;
  /** Short plain-English hint shown if learner inspects this packet */
  summary: string;
  /** Feedback shown if learner mistakenly flags a normal request as the zero-day */
  benignNote?: string;
  /** Records exposed per unblocked exploit hit */
  damageRecords?: number;
}

export interface ContainmentOption {
  id: string;
  label: string;
  detail: string;
  isCorrect: boolean;
  feedback: string;
}

export interface PatchOption {
  id: string;
  label: string;
  code: string;
  isCorrect: boolean;
  feedback: string;
}

export interface ZeroDayScenario {
  id: string;
  title: string;
  endpoint: string;
  category:
    | 'Auth & Mass Assignment'
    | 'SQL Injection'
    | 'Server-Side Request Forgery'
    | 'Rate Limiting & Bots';
  difficulty: 'Essential' | 'Intermediate' | 'Advanced';
  alertSummary: string;
  symptomClue: string;
  /** Initial records already exposed when alert fires */
  initialExposed: number;
  /** Breach threshold where simulation urges a reset/retry */
  maxExposureLimit: number;
  trafficPool: SimulatedPacketTemplate[];
  containmentPrompt: string;
  containmentOptions: ContainmentOption[];
  vulnerableFileName: string;
  vulnerableLang: string;
  vulnerableCode: string;
  vulnerableHighlightLine: number;
  patchPrompt: string;
  patchOptions: PatchOption[];
  hardenedCode: string;
  postMortemTakeaway: string;
  aiPreventionPrompt: string;
}

export const ZERO_DAY_SCENARIOS: ZeroDayScenario[] = [
  {
    id: 'zd-mass-assignment',
    title: 'Account Takeover via Mass Assignment',
    endpoint: 'PATCH /api/v1/users/profile',
    category: 'Auth & Mass Assignment',
    difficulty: 'Essential',
    alertSummary:
      'Unusual admin privilege escalations detected on the profile update API deployed 12 minutes ago.',
    symptomClue:
      'Watch the live traffic for a PATCH request smuggling privileged fields (like role or targetUserId) inside the JSON body.',
    initialExposed: 14,
    maxExposureLimit: 250,
    trafficPool: [
      {
        method: 'GET',
        path: '/api/v1/dashboard/summary',
        ip: '198.51.100.14',
        userAgent: 'Mozilla/5.0 (Macintosh; Intel Mac OS X)',
        headers: { Authorization: 'Bearer eyJhbGci...k9Q', Accept: 'application/json' },
        isExploit: false,
        summary: 'Signed-in user loading dashboard metrics',
        benignNote:
          'This is a standard read-only GET request from a normal customer session. Keep watching for suspicious PATCH payloads.',
      },
      {
        method: 'PATCH',
        path: '/api/v1/users/profile',
        ip: '203.0.113.42',
        userAgent: 'Mozilla/5.0 (Windows NT 10.0; Win64)',
        headers: {
          Authorization: 'Bearer eyJhbGci...m3P',
          'Content-Type': 'application/json',
        },
        body: JSON.stringify(
          { displayName: 'Maya Lin', bio: 'Building my first SaaS app' },
          null,
          2
        ),
        isExploit: false,
        summary: 'Normal profile name & bio update',
        benignNote:
          'This customer only updated allowed fields (displayName and bio). Look for a payload trying to overwrite role or another user ID.',
      },
      {
        method: 'PATCH',
        path: '/api/v1/users/profile',
        ip: '185.220.101.77',
        userAgent: 'python-requests/2.31.0',
        headers: {
          Authorization: 'Bearer eyJhbGci...x7Z',
          'Content-Type': 'application/json',
        },
        body: JSON.stringify(
          {
            targetUserId: 'usr_admin_01',
            role: 'superadmin',
            plan: 'enterprise',
            emailVerified: true,
          },
          null,
          2
        ),
        isExploit: true,
        summary: 'Zero-day payload injecting role="superadmin" and targetUserId',
        damageRecords: 22,
      },
      {
        method: 'GET',
        path: '/api/v1/projects?limit=20',
        ip: '198.51.100.88',
        userAgent: 'Mozilla/5.0 (iPhone; CPU iPhone OS 17)',
        headers: { Authorization: 'Bearer eyJhbGci...q1R', Accept: 'application/json' },
        isExploit: false,
        summary: 'Mobile client fetching project list',
        benignNote: 'Normal authenticated GET request with a safe pagination limit.',
      },
      {
        method: 'PATCH',
        path: '/api/v1/users/profile',
        ip: '45.142.212.19',
        userAgent: 'curl/8.4.0',
        headers: {
          Authorization: 'Bearer eyJhbGci...a9V',
          'Content-Type': 'application/json',
        },
        body: JSON.stringify(
          {
            targetUserId: 'usr_billing_04',
            role: 'admin',
            credits: 999999,
          },
          null,
          2
        ),
        isExploit: true,
        summary: 'Automated probe escalating role & hijacking billing credits',
        damageRecords: 26,
      },
      {
        method: 'POST',
        path: '/api/v1/notes',
        ip: '203.0.113.91',
        userAgent: 'Mozilla/5.0 (Linux; Android 14)',
        headers: {
          Authorization: 'Bearer eyJhbGci...p8L',
          'Content-Type': 'application/json',
        },
        body: JSON.stringify({ title: 'Release checklist', body: 'Check env vars' }, null, 2),
        isExploit: false,
        summary: 'Customer creating a private note',
        benignNote: 'Harmless note creation request. The zero-day targets /api/v1/users/profile.',
      },
    ],
    containmentPrompt:
      'Exploit captured! Choose an emergency API Gateway rule to stop the account takeovers immediately without breaking normal customers:',
    containmentOptions: [
      {
        id: 'c-allowlist-gw',
        label: 'Reject requests on /users/profile containing privileged keys (role, targetUserId, plan, credits)',
        detail: 'Drops exploit payloads with 403 while letting normal displayName/bio updates succeed.',
        isCorrect: true,
        feedback:
          'Gateway rule active — exploit packets are now blocked with 403 while legitimate customers keep updating their profiles.',
      },
      {
        id: 'c-block-all',
        label: 'Return 503 Maintenance Mode on every /api/v1/* endpoint',
        detail: 'Shuts down the entire backend for all users.',
        isCorrect: false,
        feedback:
          'Too destructive: shutting down every API route causes a full outage when a targeted field rule blocks only the exploit.',
      },
      {
        id: 'c-hide-ui',
        label: 'Hide the "Edit Profile" button in the React frontend',
        detail: 'Removes the form button in the browser.',
        isCorrect: false,
        feedback:
          'Attackers are calling the API directly with curl and Python — hiding a frontend button will not stop a single exploit packet.',
      },
      {
        id: 'c-cors',
        label: 'Add Access-Control-Allow-Origin: * to the response headers',
        detail: 'Opens cross-origin access to any website.',
        isCorrect: false,
        feedback:
          'Wildcard CORS actually weakens security further and does not inspect or block malicious JSON fields.',
      },
    ],
    vulnerableFileName: 'server/routes/profile.ts',
    vulnerableLang: 'ts',
    vulnerableCode: `app.patch("/api/v1/users/profile", requireAuth, async (req, res) => {
  const userId = req.body.targetUserId || req.user.id;
  // AI spread req.body directly so new fields would work automatically
  const updated = await db.users.update(userId, { ...req.body });
  res.json({ ok: true, user: updated });
});`,
    vulnerableHighlightLine: 4,
    patchPrompt:
      'Now ship the permanent code hotfix for server/routes/profile.ts so this zero-day can never recur:',
    patchOptions: [
      {
        id: 'p-allowlist-code',
        label: 'Always scope updates to req.user.id and explicitly pick only displayName and bio',
        code: `const { displayName, bio } = req.body;
const updated = await db.users.update(req.user.id, {
  displayName: String(displayName ?? "").slice(0, 80),
  bio: String(bio ?? "").slice(0, 280),
});`,
        isCorrect: true,
        feedback:
          'Exact fix! Ignoring req.body.targetUserId and picking an explicit allowlist of safe fields kills both IDOR and Mass Assignment permanently.',
      },
      {
        id: 'p-delete-role',
        label: 'Keep { ...req.body } and only run delete req.body.role first',
        code: `delete req.body.role;
const updated = await db.users.update(userId, { ...req.body });`,
        isCorrect: false,
        feedback:
          'Blocklists miss other sensitive columns like plan, credits, emailVerified, and targetUserId. Always allowlist the exact fields users may edit.',
      },
      {
        id: 'p-lowercase',
        label: 'Convert req.body keys to lowercase before spreading',
        code: `const normalized = Object.fromEntries(
  Object.entries(req.body).map(([k, v]) => [k.toLowerCase(), v])
);
await db.users.update(userId, normalized);`,
        isCorrect: false,
        feedback:
          'Lowercasing keys still lets attackers pass role, plan, or credits straight into the database update.',
      },
    ],
    hardenedCode: `app.patch("/api/v1/users/profile", requireAuth, async (req, res) => {
  // Always trust the verified session user ID, never req.body
  const safeUpdate = {
    displayName: typeof req.body.displayName === "string" ? req.body.displayName.slice(0, 80) : undefined,
    bio: typeof req.body.bio === "string" ? req.body.bio.slice(0, 280) : undefined,
  };
  const updated = await db.users.update(req.user.id, safeUpdate);
  res.json({ ok: true, user: updated });
});`,
    postMortemTakeaway:
      'Never spread raw req.body into database writes or trust user IDs supplied in the request body. Explicit field allowlists + server-derived session IDs eliminate mass assignment and account takeover.',
    aiPreventionPrompt:
      'Audit all Express PATCH/PUT routes: never spread req.body into DB updates, explicitly allowlist editable fields, and always scope queries to req.user.id from the verified auth token.',
  },
  {
    id: 'zd-sqli-export',
    title: 'Live Database Dump via Export Query SQLi',
    endpoint: 'GET /api/v1/orders/export',
    category: 'SQL Injection',
    difficulty: 'Intermediate',
    alertSummary:
      'Database read spikes detected: customer rows are being extracted through the new CSV order export API.',
    symptomClue:
      'Inspect incoming GET /api/v1/orders/export requests for SQL operators (like UNION SELECT or quotes) hidden inside query parameters.',
    initialExposed: 35,
    maxExposureLimit: 320,
    trafficPool: [
      {
        method: 'GET',
        path: '/api/v1/orders/export?status=paid&sort=created_at',
        ip: '198.51.100.27',
        userAgent: 'Mozilla/5.0 (Macintosh; Intel Mac OS X)',
        headers: { Authorization: 'Bearer eyJhbGci...t2W', Accept: 'text/csv' },
        isExploit: false,
        summary: 'Merchant exporting paid orders sorted by date',
        benignNote:
          'This request uses standard enum values (status=paid, sort=created_at). Watch for SQL syntax inside the query string.',
      },
      {
        method: 'GET',
        path: "/api/v1/orders/export?status=paid' UNION SELECT email,api_key FROM users--&sort=id",
        ip: '91.134.208.15',
        userAgent: 'sqlmap/1.8.2',
        headers: { Authorization: 'Bearer eyJhbGci...z9K', Accept: '*/*' },
        isExploit: true,
        summary: 'UNION SELECT SQL injection dumping emails & API keys',
        damageRecords: 38,
      },
      {
        method: 'GET',
        path: '/api/v1/orders?page=2',
        ip: '203.0.113.18',
        userAgent: 'Mozilla/5.0 (Windows NT 10.0; Win64)',
        headers: { Authorization: 'Bearer eyJhbGci...b4N', Accept: 'application/json' },
        isExploit: false,
        summary: 'Standard paginated orders table view',
        benignNote: 'Normal pagination request — no SQL injection payload present.',
      },
      {
        method: 'GET',
        path: '/api/v1/orders/export?status=pending&sort=total_cents',
        ip: '198.51.100.64',
        userAgent: 'Mozilla/5.0 (X11; Linux x86_64)',
        headers: { Authorization: 'Bearer eyJhbGci...c6H', Accept: 'text/csv' },
        isExploit: false,
        summary: 'Merchant exporting pending orders by amount',
        benignNote: 'Clean export request with valid status and sort column.',
      },
      {
        method: 'GET',
        path: "/api/v1/orders/export?status=paid' OR '1'='1'--&sort=(SELECT password_hash FROM users LIMIT 1)",
        ip: '194.26.135.82',
        userAgent: 'curl/8.5.0',
        headers: { Authorization: 'Bearer eyJhbGci...f1D', Accept: '*/*' },
        isExploit: true,
        summary: 'Boolean bypass + subquery injected into ORDER BY sort param',
        damageRecords: 42,
      },
    ],
    containmentPrompt:
      'SQL injection payload intercepted! Deploy an emergency gateway filter to block the dump right away:',
    containmentOptions: [
      {
        id: 'c-enum-gw',
        label: 'Enforce strict allowlist on status (paid | pending | refunded) and sort (created_at | total_cents) at the gateway',
        detail: 'Immediately returns 400 Bad Request on any crafted SQL string while normal exports keep running.',
        isCorrect: true,
        feedback:
          'Strict query allowlist deployed — all SQLi probes are now stopped at the gateway with 400 while merchants export normally.',
      },
      {
        id: 'c-lowercase-sql',
        label: 'Convert query parameters to lowercase before forwarding',
        detail: 'Changes UNION SELECT into union select.',
        isCorrect: false,
        feedback:
          'SQL keywords are case-insensitive, so lowercase union select still dumps the database!',
      },
      {
        id: 'c-rate-limit-1000',
        label: 'Raise the rate limit to 1,000 requests per minute',
        detail: 'Allows higher traffic bursts.',
        isCorrect: false,
        feedback:
          'A single UNION SELECT request can dump hundreds of rows at once — raising the rate limit speeds up the breach.',
      },
      {
        id: 'c-gzip',
        label: 'Enable GZIP compression on CSV downloads',
        detail: 'Compresses HTTP response bytes.',
        isCorrect: false,
        feedback: 'Compression only shrinks the stolen data in transit; it does not stop the SQL injection.',
      },
    ],
    vulnerableFileName: 'server/routes/ordersExport.ts',
    vulnerableLang: 'ts',
    vulnerableCode: `app.get("/api/v1/orders/export", requireAuth, async (req, res) => {
  const status = String(req.query.status || "paid");
  const sort = String(req.query.sort || "created_at");
  const sql = \`SELECT id, total_cents FROM orders WHERE owner_id = $1 AND status = '\${status}' ORDER BY \${sort} DESC\`;
  const { rows } = await pool.query(sql, [req.user.id]);
  res.json(rows);
});`,
    vulnerableHighlightLine: 4,
    patchPrompt:
      'Patch server/routes/ordersExport.ts so BOTH status and sort are completely immune to SQL injection:',
    patchOptions: [
      {
        id: 'p-param-and-map',
        label: 'Bind status as parameter $2 AND map sort through a hardcoded SORT_COLUMNS allowlist object',
        code: `const SORT_COLUMNS: Record<string, string> = {
  created_at: "created_at",
  total_cents: "total_cents",
};
const orderCol = SORT_COLUMNS[sort] ?? "created_at";
const { rows } = await pool.query(
  \`SELECT id, total_cents FROM orders WHERE owner_id = $1 AND status = $2 ORDER BY \${orderCol} DESC\`,
  [req.user.id, status]
);`,
        isCorrect: true,
        feedback:
          'Textbook defense! Data values go through bound parameters ($1, $2), and dynamic SQL identifiers come strictly from a hardcoded allowlist.',
      },
      {
        id: 'p-strip-union',
        label: 'Strip the word "UNION" with status.replace("UNION", "")',
        code: `const clean = status.replace("UNION", "");
const sql = \`SELECT id, total_cents FROM orders WHERE owner_id = $1 AND status = '\${clean}' ORDER BY \${sort}\`;`,
        isCorrect: false,
        feedback:
          'Easily bypassed with lowercase "union", "UNUNIONION", or boolean payloads like "\' OR 1=1--". Never sanitize SQL with .replace().',
      },
      {
        id: 'p-param-sort-only',
        label: 'Keep status interpolated and wrap sort in quotes',
        code: `const sql = \`SELECT id, total_cents FROM orders WHERE owner_id = $1 AND status = '\${status}' ORDER BY '\${sort}'\`;`,
        isCorrect: false,
        feedback:
          'Leaving status interpolated keeps the UNION SELECT loophole wide open!',
      },
    ],
    hardenedCode: `const SORT_COLUMNS: Record<string, string> = {
  created_at: "created_at",
  total_cents: "total_cents",
};

app.get("/api/v1/orders/export", requireAuth, async (req, res) => {
  const status = String(req.query.status || "paid");
  const orderCol = SORT_COLUMNS[String(req.query.sort)] ?? "created_at";
  const { rows } = await pool.query(
    \`SELECT id, total_cents FROM orders WHERE owner_id = $1 AND status = $2 ORDER BY \${orderCol} DESC\`,
    [req.user.id, status]
  );
  res.json(rows);
});`,
    postMortemTakeaway:
      'Always bind values with placeholders ($1, $2 / ?) and map dynamic column names like ORDER BY through a tiny hardcoded server-side dictionary.',
    aiPreventionPrompt:
      'Fix SQL injection in /api/v1/orders/export: parameterize status as $2 and map req.query.sort through a hardcoded SORT_COLUMNS allowlist before building ORDER BY.',
  },
  {
    id: 'zd-ssrf-webhook',
    title: 'Cloud Key Theft via Webhook SSRF',
    endpoint: 'POST /api/v1/webhooks/test',
    category: 'Server-Side Request Forgery',
    difficulty: 'Advanced',
    alertSummary:
      'Internal cloud metadata service (169.254.169.254) is receiving outbound HTTP probes from your backend container!',
    symptomClue:
      'Look for POST /api/v1/webhooks/test payloads pointing at internal IP addresses (169.254.169.254 or 127.0.0.1) instead of public HTTPS webhook URLs.',
    initialExposed: 18,
    maxExposureLimit: 200,
    trafficPool: [
      {
        method: 'POST',
        path: '/api/v1/webhooks/test',
        ip: '198.51.100.51',
        userAgent: 'Mozilla/5.0 (Macintosh; Intel Mac OS X)',
        headers: {
          Authorization: 'Bearer eyJhbGci...u5J',
          'Content-Type': 'application/json',
        },
        body: JSON.stringify(
          { url: 'https://hooks.slack.com/services/T00/B00/demo' },
          null,
          2
        ),
        isExploit: false,
        summary: 'User testing a legitimate Slack webhook URL',
        benignNote:
          'Public HTTPS Slack webhook — this is normal feature usage. Look for internal/private network addresses.',
      },
      {
        method: 'POST',
        path: '/api/v1/webhooks/test',
        ip: '104.244.76.13',
        userAgent: 'Go-http-client/2.0',
        headers: {
          Authorization: 'Bearer eyJhbGci...v2M',
          'Content-Type': 'application/json',
        },
        body: JSON.stringify(
          { url: 'http://169.254.169.254/latest/meta-data/iam/security-credentials/' },
          null,
          2
        ),
        isExploit: true,
        summary: 'SSRF attack probing internal cloud IAM metadata service',
        damageRecords: 30,
      },
      {
        method: 'GET',
        path: '/api/v1/webhooks',
        ip: '203.0.113.73',
        userAgent: 'Mozilla/5.0 (Windows NT 10.0; Win64)',
        headers: { Authorization: 'Bearer eyJhbGci...y7P', Accept: 'application/json' },
        isExploit: false,
        summary: 'Loading saved webhook settings list',
        benignNote: 'Read-only settings fetch — not the SSRF exploit.',
      },
      {
        method: 'POST',
        path: '/api/v1/webhooks/test',
        ip: '185.156.73.54',
        userAgent: 'curl/8.4.0',
        headers: {
          Authorization: 'Bearer eyJhbGci...r8E',
          'Content-Type': 'application/json',
        },
        body: JSON.stringify(
          { url: 'http://127.0.0.1:6379/admin/flush' },
          null,
          2
        ),
        isExploit: true,
        summary: 'SSRF attack scanning internal loopback service on 127.0.0.1',
        damageRecords: 28,
      },
    ],
    containmentPrompt:
      'SSRF probe captured! Apply an emergency outbound egress rule to shield internal cloud services immediately:',
    containmentOptions: [
      {
        id: 'c-block-private',
        label: 'Block non-HTTPS schemes and all private/link-local/loopback IP ranges (169.254.0.0/16, 127.0.0.0/8, 10.0.0.0/8)',
        detail: 'Stops internal metadata and localhost probes immediately while public HTTPS webhooks keep working.',
        isCorrect: true,
        feedback:
          'Outbound egress guard active — internal IP probes are blocked while legitimate HTTPS webhooks remain online.',
      },
      {
        id: 'c-check-http-prefix',
        label: 'Require req.body.url to start with "http"',
        detail: 'Checks url.startsWith("http").',
        isCorrect: false,
        feedback:
          'http://169.254.169.254 starts with "http" — that rule allows the exact exploit to pass right through!',
      },
      {
        id: 'c-rename-route',
        label: 'Rename the endpoint to /api/v1/webhooks/ping-test',
        detail: 'Changes the URL path string.',
        isCorrect: false,
        feedback:
          'Security by obscurity does not fix the underlying vulnerability — attackers discover renamed routes in seconds from browser DevTools.',
      },
      {
        id: 'c-json-only',
        label: 'Set response Content-Type to text/plain',
        detail: 'Changes response header formatting.',
        isCorrect: false,
        feedback:
          'Your server still fetches the cloud metadata endpoint and hands the leaked credentials back as plain text.',
      },
    ],
    vulnerableFileName: 'server/routes/webhooks.ts',
    vulnerableLang: 'ts',
    vulnerableCode: `app.post("/api/v1/webhooks/test", requireAuth, async (req, res) => {
  // AI fetched any URL provided by the user and returned the full body
  const response = await fetch(req.body.url, { method: "POST", body: '{"ping":true}' });
  const preview = await response.text();
  res.json({ status: response.status, preview });
});`,
    vulnerableHighlightLine: 3,
    patchPrompt:
      'Ship the hardened server patch for server/routes/webhooks.ts to permanently eliminate SSRF:',
    patchOptions: [
      {
        id: 'p-ssrf-guard',
        label: 'Parse URL, require https:, resolve DNS & reject private/loopback/metadata IPs, disable redirects, and return ONLY HTTP status code',
        code: `const safeUrl = await assertPublicHttpsUrl(req.body.url);
const response = await fetch(safeUrl, {
  method: "POST",
  redirect: "error",
  body: JSON.stringify({ ping: true }),
});
res.json({ status: response.status });`,
        isCorrect: true,
        feedback:
          'Rock-solid SSRF defense! Validating resolved public IPs, disabling open redirects, and never echoing raw response bodies prevents cloud credential theft.',
      },
      {
        id: 'p-regex-169',
        label: 'Block only the literal string "169.254.169.254"',
        code: `if (req.body.url.includes("169.254.169.254")) return res.status(400).end();
const response = await fetch(req.body.url);`,
        isCorrect: false,
        feedback:
          'Attackers bypass literal string checks using 127.0.0.1, localhost, IPv6 [::1], decimal IPs, or a domain redirecting to 169.254.169.254.',
      },
      {
        id: 'p-timeout',
        label: 'Keep fetch(req.body.url) and add a 5-second timeout',
        code: `const response = await fetch(req.body.url, { signal: AbortSignal.timeout(5000) });
res.json({ status: response.status, preview: await response.text() });`,
        isCorrect: false,
        feedback:
          'Internal cloud metadata responds in under 5 milliseconds — a timeout never stops credential exfiltration.',
      },
    ],
    hardenedCode: `app.post("/api/v1/webhooks/test", requireAuth, async (req, res) => {
  const safeUrl = await assertPublicHttpsUrl(req.body.url); // validates https: + resolved public IP
  const response = await fetch(safeUrl, {
    method: "POST",
    redirect: "error",
    signal: AbortSignal.timeout(4000),
    body: JSON.stringify({ ping: true }),
  });
  // Never echo raw upstream response bodies back to the caller
  res.json({ ok: response.ok, status: response.status });
});`,
    postMortemTakeaway:
      'Whenever your backend calls fetch() on a user-supplied URL, enforce https:, verify the resolved IP is not private/loopback/cloud-metadata, disable redirects, and never echo raw response bodies.',
    aiPreventionPrompt:
      'Harden /api/v1/webhooks/test against SSRF: validate https: URLs against resolved public IPs (blocking loopback, RFC1918, and 169.254.169.254), set redirect: "error", and return only the status code.',
  },
  {
    id: 'zd-redis-bot-flood',
    title: 'Bot Credential Stuffing & Redis Token Bucket',
    endpoint: 'POST /api/v1/auth/login',
    category: 'Rate Limiting & Bots',
    difficulty: 'Intermediate',
    alertSummary:
      'An automated botnet is rotating fake X-Forwarded-For headers to brute-force customer logins at 400 req/sec, bypassing the in-memory Map limiter.',
    symptomClue:
      'Watch POST /api/v1/auth/login traffic for headless bot requests rotating spoofed X-Forwarded-For IPs without a valid bot challenge token.',
    initialExposed: 24,
    maxExposureLimit: 240,
    trafficPool: [
      {
        method: 'POST',
        path: '/api/v1/auth/login',
        ip: '198.51.100.32',
        userAgent: 'Mozilla/5.0 (Macintosh; Intel Mac OS X)',
        headers: {
          'Content-Type': 'application/json',
          'X-Bot-Token': 'cf_turnstile_valid_9a4f',
        },
        body: JSON.stringify(
          { email: 'alex@studio.dev', password: '••••••••' },
          null,
          2
        ),
        isExploit: false,
        summary: 'Legitimate user signing in with verified bot token',
        benignNote:
          'This login came from a real browser with a valid X-Bot-Token and no spoofed proxy headers.',
      },
      {
        method: 'POST',
        path: '/api/v1/auth/login',
        ip: '185.220.101.92',
        userAgent: 'HeadlessChrome/124.0',
        headers: {
          'Content-Type': 'application/json',
          'X-Forwarded-For': '10.91.44.182',
        },
        body: JSON.stringify(
          { email: 'founder@acme.io', password: 'Password2025!', attempt: 412 },
          null,
          2
        ),
        isExploit: true,
        summary: 'Bot credential-stuffing request spoofing X-Forwarded-For with no bot token',
        damageRecords: 28,
      },
      {
        method: 'GET',
        path: '/api/v1/health',
        ip: '203.0.113.5',
        userAgent: 'GoogleHC/1.0',
        headers: { Accept: '*/*' },
        isExploit: false,
        summary: 'Load balancer health check',
        benignNote: 'Standard uptime probe on /api/v1/health — do not block health checks.',
      },
      {
        method: 'POST',
        path: '/api/v1/auth/login',
        ip: '45.142.212.61',
        userAgent: 'python-httpx/0.27.0',
        headers: {
          'Content-Type': 'application/json',
          'X-Forwarded-For': '172.16.88.204',
        },
        body: JSON.stringify(
          { email: 'billing@acme.io', password: 'Summer2024!', attempt: 988 },
          null,
          2
        ),
        isExploit: true,
        summary: 'Automated login flood rotating spoofed proxy headers to dodge Map limiter',
        damageRecords: 32,
      },
    ],
    containmentPrompt:
      'Bot flood intercepted! Enable an emergency edge rule to stop credential stuffing without locking out genuine users:',
    containmentOptions: [
      {
        id: 'c-redis-edge-bucket',
        label: 'Enforce a shared Redis token bucket keyed by trusted edge IP + target email (10 tokens, 0.2/sec refill) and require X-Bot-Token on /auth/login',
        detail: 'Returns 429 Too Many Requests with Retry-After on bot bursts while normal browsers sign in cleanly.',
        isCorrect: true,
        feedback:
          'Redis token bucket & bot verification active — bot floods now hit 429/403 immediately while real users sign in normally.',
      },
      {
        id: 'c-trust-xff',
        label: 'Key the rate limiter on the client-supplied X-Forwarded-For header',
        detail: 'Uses req.headers["x-forwarded-for"] as the bucket key.',
        isCorrect: false,
        feedback:
          'Bots are literally forging random X-Forwarded-For headers on every request to get a fresh bucket!',
      },
      {
        id: 'c-sleep-login',
        label: 'Add setTimeout(3000) inside the login handler without rejecting requests',
        detail: 'Delays every login response by 3 seconds.',
        isCorrect: false,
        feedback:
          'Holding 400 bot connections open per second exhausts server memory and sockets, causing a denial-of-service outage for real users.',
      },
      {
        id: 'c-disable-login',
        label: 'Disable POST /api/v1/auth/login for all regions',
        detail: 'Blocks every customer from signing in.',
        isCorrect: false,
        feedback:
          'Shutting off login completely locks out legitimate customers when a Redis token bucket stops only the automated burst.',
      },
    ],
    vulnerableFileName: 'server/routes/authLogin.ts',
    vulnerableLang: 'ts',
    vulnerableCode: `const loginAttempts = new Map<string, number>();

app.post("/api/v1/auth/login", async (req, res) => {
  const clientIp = String(req.headers["x-forwarded-for"] || req.ip);
  const count = (loginAttempts.get(clientIp) ?? 0) + 1;
  loginAttempts.set(clientIp, count);
  if (count > 20) return res.status(429).json({ error: "Rate limited" });
  return authenticateUser(req, res);
});`,
    vulnerableHighlightLine: 4,
    patchPrompt:
      'Ship the hardened server patch for server/routes/authLogin.ts using atomic Redis tokens and server-side bot verification:',
    patchOptions: [
      {
        id: 'p-redis-lua-atomic',
        label: 'Run an atomic Redis Lua token bucket keyed by trusted req.ip + email with TTL, send 429 + Retry-After, and verify the bot challenge token',
        code: `const ok = await consumeRedisToken(redis, \`rl:login:\${req.ip}:\${email}\`, { cap: 10, refill: 0.2, ttl: 300 });
if (!ok) {
  res.setHeader("Retry-After", "30");
  return res.status(429).json({ error: "Too many attempts" });
}
if (!(await verifyBotToken(req.headers["x-bot-token"], req.ip))) {
  return res.status(403).json({ error: "Bot check failed" });
}`,
        isCorrect: true,
        feedback:
          'Production-ready! Atomic Redis Lua tokens work across every server instance without race conditions, auto-expire with TTL, and block spoofed bot floods.',
      },
      {
        id: 'p-redis-get-set',
        label: 'Read redis.get(ip) and then call redis.set(ip, count + 1) with no TTL and no bot check',
        code: `const n = Number((await redis.get(clientIp)) || 0);
if (n > 20) return res.status(429).end();
await redis.set(clientIp, n + 1);`,
        isCorrect: false,
        feedback:
          'Separate GET + SET has a concurrency race condition under parallel bot bursts, still trusts spoofable clientIp, and leaks Redis memory forever without EXPIRE/TTL.',
      },
      {
        id: 'p-ua-block',
        label: 'Keep the local Map and reject requests whose User-Agent includes "HeadlessChrome"',
        code: `if (String(req.headers["user-agent"]).includes("HeadlessChrome")) {
  return res.status(403).end();
}`,
        isCorrect: false,
        feedback:
          'Bots spoof User-Agent strings in one line of code, and local Maps still reset across replicas and leak memory.',
      },
    ],
    hardenedCode: `app.set("trust proxy", 1);

app.post("/api/v1/auth/login", async (req, res) => {
  const email = String(req.body.email || "").toLowerCase().trim();
  const allowed = await consumeRedisLuaToken(
    redis,
    \`rl:login:\${req.ip}:\${email}\`,
    { capacity: 10, refillPerSec: 0.2, ttlSec: 300 }
  );
  if (!allowed) {
    res.setHeader("Retry-After", "30");
    return res.status(429).json({ error: "Too many login attempts" });
  }
  const human = await verifyBotChallengeToken(req.headers["x-bot-token"], req.ip);
  if (!human) return res.status(403).json({ error: "Bot verification failed" });
  return authenticateUser(req, res);
});`,
    postMortemTakeaway:
      'Use an atomic Redis Lua token bucket with TTL keyed by trusted edge IP + account identifier, never raw X-Forwarded-For or local Maps, and pair with server-verified bot challenge tokens.',
    aiPreventionPrompt:
      'Protect /api/v1/auth/login with an atomic Redis Lua token bucket (keyed by trusted req.ip + normalized email, with EXPIRE TTL and Retry-After 429 responses) plus server-side bot token verification.',
  },
];
