import React, { useCallback, useEffect, useMemo, useState } from 'react';
import { AnimatePresence, motion } from 'motion/react';
import {
  AlertTriangle,
  ArrowRight,
  Check,
  CheckCircle2,
  Clock,
  Code2,
  Copy,
  Database,
  Play,
  Plus,
  RotateCcw,
  Server,
  ShieldAlert,
  Sliders,
  Trash2,
  XCircle,
} from 'lucide-react';
import type { ActiveTutorContext } from './LessonPlayer';
import {
  loadApiPlaygroundStats,
  saveApiPlaygroundStats,
  type ApiPlaygroundStats,
} from '../data/milestones';
import { saveLastActivity } from '../lib/lastActivity';

type HttpMethod = 'GET' | 'POST' | 'PATCH' | 'DELETE';

interface MockOrder {
  id: string;
  item: string;
  qty: number;
  unitPrice: number;
  total: number;
  status: 'paid' | 'pending' | 'shipped';
  createdAt: string;
}

interface CustomMockRoute {
  id: string;
  method: HttpMethod;
  path: string;
  status: number;
  latencyMs: number;
  bodyText: string;
  enabled: boolean;
  userAuthored: boolean;
}

interface RequestHeaderItem {
  id: string;
  key: string;
  value: string;
  enabled: boolean;
}

interface ApiResponseRecord {
  id: string;
  method: HttpMethod;
  path: string;
  status: number;
  statusText: string;
  latencyMs: number;
  sizeBytes: number;
  source: 'Built-in Mock DB' | 'Custom Mock Route';
  headers: Record<string, string>;
  body: unknown;
  rawJson: string;
  timestamp: string;
}

interface SelectedFieldInfo {
  jsonPath: string;
  jsAccessor: string;
  valueType: string;
  preview: string;
}

const INITIAL_ORDERS: MockOrder[] = [
  {
    id: 'ord_101',
    item: 'USB-C Mechanical Keyboard',
    qty: 1,
    unitPrice: 89,
    total: 89,
    status: 'paid',
    createdAt: '2026-12-08T14:22:00Z',
  },
  {
    id: 'ord_102',
    item: 'Ergonomic Desk Lamp',
    qty: 2,
    unitPrice: 45,
    total: 90,
    status: 'pending',
    createdAt: '2026-12-09T09:15:00Z',
  },
  {
    id: 'ord_103',
    item: '27-inch Studio Monitor Stand',
    qty: 1,
    unitPrice: 64,
    total: 64,
    status: 'shipped',
    createdAt: '2026-12-10T18:05:00Z',
  },
];

const INITIAL_CUSTOM_ROUTES: CustomMockRoute[] = [
  {
    id: 'route-feature-flags',
    method: 'GET',
    path: '/api/feature-flags',
    status: 200,
    latencyMs: 110,
    bodyText: JSON.stringify(
      {
        environment: 'staging',
        flags: {
          newCheckoutFlow: true,
          aiSearchBeta: false,
          maxUploadMb: 25,
        },
      },
      null,
      2,
    ),
    enabled: true,
    userAuthored: false,
  },
];

const STATUS_TEXT_MAP: Record<number, string> = {
  200: 'OK',
  201: 'Created',
  204: 'No Content',
  400: 'Bad Request',
  401: 'Unauthorized',
  403: 'Forbidden',
  404: 'Not Found',
  409: 'Conflict',
  429: 'Too Many Requests',
  500: 'Internal Server Error',
  503: 'Service Unavailable',
};

const STATUS_GUIDES: Record<number, { family: string; meaning: string; aiTip: string }> = {
  200: {
    family: '2xx Success',
    meaning: 'The server understood your request and sent back the exact JSON data you asked for.',
    aiTip: 'If your UI still looks empty after a 200 OK, check the JSON property names (e.g. data.orders vs data.items).',
  },
  201: {
    family: '2xx Created',
    meaning: 'A brand-new resource was validated and saved on the backend. Check the returned ID and Location header.',
    aiTip: 'After a 201 Created, make sure your frontend appends the new item or refetches the list.',
  },
  204: {
    family: '2xx No Content',
    meaning: 'Action succeeded cleanly and intentionally returned an empty body (common for DELETE).',
    aiTip: 'Never call response.json() on a 204 response — it will throw a SyntaxError in JavaScript.',
  },
  400: {
    family: '4xx Client Error',
    meaning: 'Your request body or query failed backend validation (malformed JSON, missing required field, or invalid type).',
    aiTip: 'Tell AI the exact validation error message from the response body and check your request JSON keys.',
  },
  401: {
    family: '4xx Authentication Required',
    meaning: 'This route requires proof of identity — an Authorization Bearer token or valid session cookie is missing or expired.',
    aiTip: 'Enable the Authorization header or ask AI why your fetch() call is not attaching the auth token.',
  },
  403: {
    family: '4xx Forbidden',
    meaning: 'The server knows who you are, but your account role or scope does not have permission for this action.',
    aiTip: 'Check route role guards or database security rules — do not just hide the button on the frontend.',
  },
  404: {
    family: '4xx Not Found',
    meaning: 'No route or database record matched this URL path (or the HTTP method did not match the server route).',
    aiTip: 'Compare the exact URL path and HTTP method in your frontend fetch() against your backend server routes.',
  },
  409: {
    family: '4xx Conflict',
    meaning: 'The request conflicts with current server state (for example, a duplicate email or already-processed ID).',
    aiTip: 'Show a friendly inline message to the user instead of retrying the exact same payload in a loop.',
  },
  429: {
    family: '4xx Rate Limited',
    meaning: 'Too many requests arrived in a short window. The server throttled traffic to protect itself.',
    aiTip: 'Check Retry-After headers and make sure a React useEffect is not firing fetch() in an infinite loop.',
  },
  500: {
    family: '5xx Server Error',
    meaning: 'The backend crashed with an unhandled exception while processing this request.',
    aiTip: 'Open your server terminal logs and paste the exact stack trace + line number to AI instead of guessing.',
  },
  503: {
    family: '5xx Service Unavailable',
    meaning: 'The backend or upstream database is temporarily overloaded or down for maintenance.',
    aiTip: 'Verify the backend process is running and database connection environment variables are configured.',
  },
};

const METHOD_COLORS: Record<HttpMethod, string> = {
  GET: 'text-emerald-700 dark:text-emerald-300 bg-emerald-500/12 border-emerald-500/30',
  POST: 'text-sky-700 dark:text-sky-300 bg-sky-500/12 border-sky-500/30',
  PATCH: 'text-amber-700 dark:text-amber-300 bg-amber-500/12 border-amber-500/30',
  DELETE: 'text-rose-700 dark:text-rose-300 bg-rose-500/12 border-rose-500/30',
};

interface MissionSpec {
  id: string;
  label: string;
  detail: string;
  actionLabel: string;
}

const MISSIONS: MissionSpec[] = [
  {
    id: 'm-get-inspect',
    label: '01. Inspect a 200 OK JSON field',
    detail: 'Run GET /api/orders and click any property in the JSON Tree to read its JS accessor.',
    actionLabel: 'Load GET',
  },
  {
    id: 'm-post-create',
    label: '02. Create a record (201 Created)',
    detail: 'Send a valid POST /api/orders payload and watch the live mock database add your order.',
    actionLabel: 'Load POST',
  },
  {
    id: 'm-error-catch',
    label: '03. Trigger & diagnose 400 / 401',
    detail: 'Hit GET /api/admin/metrics without a Bearer token (401) or send invalid JSON fields (400).',
    actionLabel: 'Load 401 test',
  },
  {
    id: 'm-custom-mock',
    label: '04. Author & test a custom mock',
    detail: 'Create a custom mock route in Mock Route Studio and send a request to verify its status & JSON.',
    actionLabel: 'Open Studio',
  },
];

interface EndpointPreset {
  label: string;
  method: HttpMethod;
  path: string;
  body?: string;
  enableAuth?: boolean;
}

const BUILTIN_PRESETS: EndpointPreset[] = [
  { label: 'List orders', method: 'GET', path: '/api/orders' },
  { label: 'Paid only', method: 'GET', path: '/api/orders?status=paid' },
  { label: 'Order #102', method: 'GET', path: '/api/orders/ord_102' },
  {
    label: 'Create order',
    method: 'POST',
    path: '/api/orders',
    body: JSON.stringify({ item: 'Noise-Canceling Headphones', qty: 1, unitPrice: 149 }, null, 2),
  },
  {
    label: 'Mark #102 paid',
    method: 'PATCH',
    path: '/api/orders/ord_102',
    body: JSON.stringify({ status: 'paid' }, null, 2),
  },
  { label: 'Delete #103', method: 'DELETE', path: '/api/orders/ord_103' },
  { label: 'Admin metrics', method: 'GET', path: '/api/admin/metrics', enableAuth: false },
];

function getValueType(val: unknown): string {
  if (val === null) return 'null';
  if (Array.isArray(val)) return `array (${val.length})`;
  return typeof val;
}

function formatPreview(val: unknown): string {
  if (typeof val === 'string') return `"${val}"`;
  if (val === null) return 'null';
  if (typeof val === 'object') {
    const s = JSON.stringify(val);
    return s.length > 68 ? `${s.slice(0, 65)}...` : s;
  }
  return String(val);
}

interface ApiPlaygroundProps {
  onContextChange?: (ctx: ActiveTutorContext) => void;
}

const API_CUSTOM_ROUTES_KEY = 'learn_to_code_api_custom_routes_v1';

function loadSavedCustomRoutes(): CustomMockRoute[] {
  try {
    const raw = localStorage.getItem(API_CUSTOM_ROUTES_KEY);
    if (!raw) return INITIAL_CUSTOM_ROUTES;
    const parsed = JSON.parse(raw);
    if (Array.isArray(parsed) && parsed.length > 0) {
      return parsed as CustomMockRoute[];
    }
    return INITIAL_CUSTOM_ROUTES;
  } catch {
    return INITIAL_CUSTOM_ROUTES;
  }
}

export function ApiPlayground({ onContextChange }: ApiPlaygroundProps) {
  const [workspaceMode, setWorkspaceMode] = useState<'client' | 'studio'>('client');
  const [orders, setOrders] = useState<MockOrder[]>(INITIAL_ORDERS);
  const [customRoutes, setCustomRoutes] = useState<CustomMockRoute[]>(loadSavedCustomRoutes);

  useEffect(() => {
    try {
      localStorage.setItem(API_CUSTOM_ROUTES_KEY, JSON.stringify(customRoutes));
    } catch {
      // ignore storage errors
    }
  }, [customRoutes]);

  // Request Composer State
  const [method, setMethod] = useState<HttpMethod>('GET');
  const [pathInput, setPathInput] = useState('/api/orders');
  const [bodyText, setBodyText] = useState(
    JSON.stringify({ item: 'Noise-Canceling Headphones', qty: 1, unitPrice: 149 }, null, 2),
  );
  const [headers, setHeaders] = useState<RequestHeaderItem[]>([
    { id: 'h-ct', key: 'Content-Type', value: 'application/json', enabled: true },
    { id: 'h-auth', key: 'Authorization', value: 'Bearer demo-admin-token', enabled: false },
    { id: 'h-req', key: 'X-Client-App', value: 'learn-to-code-playground', enabled: true },
  ]);
  const [reqTab, setReqTab] = useState<'body' | 'headers' | 'snippet'>('body');

  // Response State
  const [isSending, setIsSending] = useState(false);
  const [response, setResponse] = useState<ApiResponseRecord | null>(null);
  const [history, setHistory] = useState<ApiResponseRecord[]>([]);
  const [resTab, setResTab] = useState<'tree' | 'raw' | 'headers' | 'history'>('tree');
  const [selectedField, setSelectedField] = useState<SelectedFieldInfo | null>(null);
  const [copiedId, setCopiedId] = useState<string | null>(null);

  // Studio New Route Form State
  const [newRouteMethod, setNewRouteMethod] = useState<HttpMethod>('GET');
  const [newRoutePath, setNewRoutePath] = useState('/api/inventory/check');
  const [newRouteStatus, setNewRouteStatus] = useState<number>(200);
  const [newRouteLatency, setNewRouteLatency] = useState<number>(140);
  const [newRouteBody, setNewRouteBody] = useState(
    JSON.stringify(
      {
        sku: 'kbd-usbc-01',
        inStock: true,
        availableUnits: 14,
        warehouse: 'us-west-2',
      },
      null,
      2,
    ),
  );
  const [studioError, setStudioError] = useState('');

  // Mission stats synced with localStorage (triggers milestone badge automatically)
  const [stats, setStats] = useState<ApiPlaygroundStats>(() => loadApiPlaygroundStats());
  const completedMissions = useMemo(() => new Set(stats.completedMissionIds), [stats.completedMissionIds]);

  const markMissionComplete = useCallback((missionId: string, extra?: Partial<ApiPlaygroundStats>) => {
    setStats((prev) => {
      const has = prev.completedMissionIds.includes(missionId);
      const next: ApiPlaygroundStats = {
        completedMissionIds: has ? prev.completedMissionIds : [...prev.completedMissionIds, missionId],
        requestsSent: prev.requestsSent + (extra?.requestsSent ?? 0),
        customRoutesCreated: prev.customRoutesCreated + (extra?.customRoutesCreated ?? 0),
      };
      saveApiPlaygroundStats(next);
      return next;
    });
  }, []);

  // Validate request JSON body when POST/PATCH
  const bodyJsonError = useMemo(() => {
    if (method === 'GET' || method === 'DELETE') return '';
    if (!bodyText.trim()) return 'Request body is empty — enter a JSON object.';
    try {
      JSON.parse(bodyText);
      return '';
    } catch (err) {
      return err instanceof Error ? err.message : 'Invalid JSON syntax';
    }
  }, [bodyText, method]);

  // Sync live context to AI Tutor drawer
  useEffect(() => {
    if (!onContextChange) return;
    onContextChange({
      lessonTitle: 'Backend & APIs · Interactive API Mocking & REST Playground',
      courseName: 'Backend & APIs',
      stepType: 'api-playground',
      stepPrompt: `Testing ${method} ${pathInput} in the Backend & APIs REST Playground.`,
      userCode: method === 'POST' || method === 'PATCH' ? bodyText : `${method} ${pathInput}`,
      lastOutput: response ? `HTTP ${response.status} ${response.statusText}\n${response.rawJson.slice(0, 600)}` : '',
      lastError: response && response.status >= 400 ? `HTTP ${response.status} ${response.statusText}` : bodyJsonError,
    });
  }, [bodyJsonError, bodyText, method, onContextChange, pathInput, response]);

  const copyText = (id: string, text: string) => {
    navigator.clipboard?.writeText(text).catch(() => {});
    setCopiedId(id);
    window.setTimeout(() => setCopiedId((prev) => (prev === id ? null : prev)), 1500);
  };

  const applyPreset = (preset: EndpointPreset) => {
    setWorkspaceMode('client');
    setMethod(preset.method);
    setPathInput(preset.path);
    if (preset.body !== undefined) {
      setBodyText(preset.body);
      setReqTab('body');
    } else if (preset.enableAuth !== undefined) {
      setReqTab('headers');
    }
    if (preset.enableAuth !== undefined) {
      setHeaders((prev) =>
        prev.map((h) => (h.key.toLowerCase() === 'authorization' ? { ...h, enabled: Boolean(preset.enableAuth) } : h)),
      );
    }
  };

  const executeRequest = (
    overrideMethod?: HttpMethod,
    overridePath?: string,
    overrideBody?: string,
  ) => {
    const reqMethod = overrideMethod ?? method;
    const rawPath = (overridePath ?? pathInput).trim() || '/';
    const normalizedPath = rawPath.startsWith('/') ? rawPath : `/${rawPath}`;
    const [pathname, queryStr = ''] = normalizedPath.split('?');
    const params = new URLSearchParams(queryStr);
    const reqBodyStr = overrideBody ?? bodyText;

    const activeHeaders: Record<string, string> = {};
    for (const h of headers) {
      if (h.enabled && h.key.trim()) {
        activeHeaders[h.key.trim().toLowerCase()] = h.value.trim();
      }
    }

    setIsSending(true);
    setSelectedField(null);

    // 1. Check Custom Mock Routes first
    const matchedCustom = customRoutes.find(
      (r) => r.enabled && r.method === reqMethod && r.path.trim() === pathname,
    );

    let status = 200;
    let latency = 95 + Math.floor(Math.random() * 85);
    let source: ApiResponseRecord['source'] = 'Built-in Mock DB';
    let resBody: unknown = {};
    const resHeaders: Record<string, string> = {
      'content-type': 'application/json; charset=utf-8',
      'x-powered-by': 'LearnToCode-MockServer',
      'cache-control': 'no-store',
    };

    if (matchedCustom) {
      source = 'Custom Mock Route';
      status = matchedCustom.status;
      latency = matchedCustom.latencyMs;
      resHeaders['x-mock-source'] = `custom-route:${matchedCustom.id}`;
      try {
        resBody = status === 204 ? null : JSON.parse(matchedCustom.bodyText);
      } catch {
        resBody = { raw: matchedCustom.bodyText };
      }
    } else {
      resHeaders['x-mock-source'] = 'builtin-orders-store';
      // Built-in interactive REST endpoints
      if (pathname === '/api/health' && reqMethod === 'GET') {
        status = 200;
        resBody = {
          ok: true,
          service: 'orders-api',
          uptimeSeconds: 18420,
          recordsInMemory: orders.length,
        };
      } else if (pathname === '/api/admin/metrics' && reqMethod === 'GET') {
        const authHeader = activeHeaders['authorization'] || '';
        if (!authHeader.startsWith('Bearer ') || authHeader.length < 12) {
          status = 401;
          resHeaders['www-authenticate'] = 'Bearer realm="admin"';
          resBody = {
            error: 'Unauthorized',
            code: 'MISSING_BEARER_TOKEN',
            message: 'Include an Authorization: Bearer demo-admin-token header to access admin metrics.',
          };
        } else {
          status = 200;
          const totalRevenue = orders.reduce((sum, o) => sum + o.total, 0);
          resBody = {
            ok: true,
            role: 'admin',
            metrics: {
              totalOrders: orders.length,
              totalRevenueUsd: totalRevenue,
              paidOrders: orders.filter((o) => o.status === 'paid').length,
              pendingOrders: orders.filter((o) => o.status === 'pending').length,
            },
          };
        }
      } else if (pathname === '/api/orders' && reqMethod === 'GET') {
        const filterStatus = params.get('status');
        const filtered = filterStatus
          ? orders.filter((o) => o.status.toLowerCase() === filterStatus.toLowerCase())
          : orders;
        status = 200;
        resBody = {
          orders: filtered,
          meta: {
            total: filtered.length,
            filter: filterStatus || 'all',
          },
        };
      } else if (pathname === '/api/orders' && reqMethod === 'POST') {
        let parsed: Record<string, unknown> | null = null;
        try {
          const raw = JSON.parse(reqBodyStr);
          if (raw && typeof raw === 'object' && !Array.isArray(raw)) {
            parsed = raw as Record<string, unknown>;
          }
        } catch {
          parsed = null;
        }

        if (!parsed) {
          status = 400;
          resBody = {
            error: 'Bad Request',
            code: 'INVALID_JSON',
            message: 'Request body must be a valid JSON object (check quotes and commas).',
          };
        } else {
          const item = typeof parsed.item === 'string' ? parsed.item.trim() : '';
          const qty = typeof parsed.qty === 'number' ? parsed.qty : NaN;
          const unitPrice = typeof parsed.unitPrice === 'number' ? parsed.unitPrice : NaN;

          if (!item || !Number.isFinite(qty) || qty < 1 || !Number.isFinite(unitPrice) || unitPrice <= 0) {
            status = 400;
            resBody = {
              error: 'Validation Failed',
              code: 'INVALID_FIELDS',
              message: 'Required fields: item (non-empty string), qty (>= 1), unitPrice (> 0).',
              received: parsed,
            };
          } else {
            const nextNum = 101 + orders.length + Math.floor(Math.random() * 40);
            const newOrder: MockOrder = {
              id: `ord_${nextNum}`,
              item,
              qty: Math.round(qty),
              unitPrice: Number(unitPrice.toFixed(2)),
              total: Number((Math.round(qty) * unitPrice).toFixed(2)),
              status: 'pending',
              createdAt: new Date().toISOString(),
            };
            setOrders((prev) => [newOrder, ...prev]);
            status = 201;
            resHeaders['location'] = `/api/orders/${newOrder.id}`;
            resBody = {
              created: true,
              order: newOrder,
            };
          }
        }
      } else if (pathname.startsWith('/api/orders/')) {
        const targetId = pathname.replace('/api/orders/', '').trim();
        const found = orders.find((o) => o.id === targetId);
        if (!found) {
          status = 404;
          resBody = {
            error: 'Not Found',
            code: 'ORDER_NOT_FOUND',
            message: `No order exists with id "${targetId}". Try GET /api/orders to list valid IDs.`,
          };
        } else if (reqMethod === 'GET') {
          status = 200;
          resBody = { order: found };
        } else if (reqMethod === 'PATCH') {
          let parsed: Record<string, unknown> | null = null;
          try {
            const raw = JSON.parse(reqBodyStr);
            if (raw && typeof raw === 'object' && !Array.isArray(raw)) {
              parsed = raw as Record<string, unknown>;
            }
          } catch {
            parsed = null;
          }
          if (!parsed) {
            status = 400;
            resBody = {
              error: 'Bad Request',
              code: 'INVALID_JSON',
              message: 'PATCH body must be valid JSON (e.g. { "status": "paid" }).',
            };
          } else {
            const allowedStatuses = ['paid', 'pending', 'shipped'] as const;
            const nextStatus =
              typeof parsed.status === 'string' &&
              (allowedStatuses as readonly string[]).includes(parsed.status)
                ? (parsed.status as MockOrder['status'])
                : found.status;
            const nextQty =
              typeof parsed.qty === 'number' && parsed.qty >= 1 ? Math.round(parsed.qty) : found.qty;
            const updated: MockOrder = {
              ...found,
              status: nextStatus,
              qty: nextQty,
              total: Number((nextQty * found.unitPrice).toFixed(2)),
            };
            setOrders((prev) => prev.map((o) => (o.id === targetId ? updated : o)));
            status = 200;
            resBody = { updated: true, order: updated };
          }
        } else if (reqMethod === 'DELETE') {
          setOrders((prev) => prev.filter((o) => o.id !== targetId));
          status = 200;
          resBody = { deleted: true, id: targetId };
        }
      } else {
        status = 404;
        resBody = {
          error: 'Not Found',
          code: 'ROUTE_NOT_FOUND',
          message: `No built-in or custom mock route matches ${reqMethod} ${pathname}. Create it in Mock Route Studio!`,
        };
      }
    }

    const rawJson = resBody === null ? '' : JSON.stringify(resBody, null, 2);
    const sizeBytes = new TextEncoder().encode(rawJson).length;
    resHeaders['x-response-time'] = `${latency}ms`;

    const record: ApiResponseRecord = {
      id: `${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
      method: reqMethod,
      path: normalizedPath,
      status,
      statusText: STATUS_TEXT_MAP[status] || 'Status',
      latencyMs: latency,
      sizeBytes,
      source,
      headers: resHeaders,
      body: resBody,
      rawJson,
      timestamp: new Date().toLocaleTimeString([], { hour: '2-digit', minute: '2-digit', second: '2-digit' }),
    };

    window.setTimeout(() => {
      setResponse(record);
      setHistory((prev) => [record, ...prev].slice(0, 8));
      setIsSending(false);

      // Update request counter & mission achievements
      setStats((prev) => {
        const nextIds = new Set(prev.completedMissionIds);
        if (reqMethod === 'POST' && pathname === '/api/orders' && status === 201) {
          nextIds.add('m-post-create');
        }
        if (status === 400 || status === 401) {
          nextIds.add('m-error-catch');
        }
        if (matchedCustom && matchedCustom.userAuthored) {
          nextIds.add('m-custom-mock');
        }
        const nextStats: ApiPlaygroundStats = {
          completedMissionIds: Array.from(nextIds),
          requestsSent: prev.requestsSent + 1,
          customRoutesCreated: prev.customRoutesCreated,
        };
        saveApiPlaygroundStats(nextStats);
        return nextStats;
      });

      saveLastActivity({
        kind: 'api-playground',
        tab: 'backend',
        title: 'REST API & Mocking Playground',
        subtitle: `Last request: ${reqMethod} ${normalizedPath} · ${status} ${STATUS_TEXT_MAP[status] || ''}`.trim(),
        contextLabel: 'Backend & APIs · API Lab',
      });
    }, Math.min(latency, 450));
  };

  const handleSelectJsonField = (info: SelectedFieldInfo) => {
    setSelectedField(info);
    if (response && response.status === 200 && response.method === 'GET') {
      markMissionComplete('m-get-inspect');
    }
  };

  const handleCreateCustomRoute = (e: React.FormEvent) => {
    e.preventDefault();
    const cleanPath = newRoutePath.trim();
    if (!cleanPath.startsWith('/api/')) {
      setStudioError('Mock route path must start with /api/ (for example: /api/inventory/check).');
      return;
    }
    if (newRouteStatus !== 204) {
      try {
        JSON.parse(newRouteBody);
      } catch (err) {
        setStudioError(`Invalid JSON response body: ${err instanceof Error ? err.message : 'syntax error'}`);
        return;
      }
    }

    setStudioError('');
    const created: CustomMockRoute = {
      id: `route-${Date.now()}`,
      method: newRouteMethod,
      path: cleanPath,
      status: newRouteStatus,
      latencyMs: newRouteLatency,
      bodyText: newRouteStatus === 204 ? '' : JSON.stringify(JSON.parse(newRouteBody), null, 2),
      enabled: true,
      userAuthored: true,
    };

    setCustomRoutes((prev) => [created, ...prev.filter((r) => !(r.method === created.method && r.path === created.path))]);
    setStats((prev) => {
      const next: ApiPlaygroundStats = {
        ...prev,
        customRoutesCreated: prev.customRoutesCreated + 1,
      };
      saveApiPlaygroundStats(next);
      return next;
    });

    // Switch straight to REST Client and fire the newly created mock route!
    setWorkspaceMode('client');
    setMethod(created.method);
    setPathInput(created.path);
    executeRequest(created.method, created.path);
  };

  const handleFormatRequestJson = () => {
    try {
      setBodyText(JSON.stringify(JSON.parse(bodyText), null, 2));
    } catch {
      // Leave user text intact while error displays
    }
  };

  const handleResetDb = () => {
    setOrders(INITIAL_ORDERS);
    setResponse(null);
    setSelectedField(null);
  };

  const generatedFetchSnippet = useMemo(() => {
    const activeHeaders: Record<string, string> = {};
    headers.forEach((h) => {
      if (h.enabled && h.key.trim()) activeHeaders[h.key.trim()] = h.value.trim();
    });
    const hasBody = method === 'POST' || method === 'PATCH';
    const opts: Record<string, unknown> = {
      method,
      headers: activeHeaders,
    };
    if (hasBody) {
      return `const res = await fetch("${pathInput}", {\n  method: "${method}",\n  headers: ${JSON.stringify(activeHeaders, null, 2).replace(/\n/g, '\n  ')},\n  body: JSON.stringify(${bodyJsonError ? '{}' : bodyText.replace(/\n/g, '\n  ')}),\n});\n\nif (!res.ok) throw new Error(\`HTTP \${res.status}\`);\nconst data = await res.json();\nconsole.log(data);`;
    }
    return `const res = await fetch("${pathInput}", ${JSON.stringify(opts, null, 2)});\nif (!res.ok) throw new Error(\`HTTP \${res.status}\`);\nconst data = await res.json();\nconsole.log(data);`;
  }, [bodyJsonError, bodyText, headers, method, pathInput]);

  const statusGuide = response ? STATUS_GUIDES[response.status] || STATUS_GUIDES[500] : null;
  const statusCategory = !response
    ? 'idle'
    : response.status >= 200 && response.status < 300
      ? 'success'
      : response.status >= 400 && response.status < 500
        ? 'client'
        : 'server';

  return (
    <section
      aria-label="API Mocking and REST Endpoint Testing Playground"
      className="surface-card rounded-2xl overflow-hidden border-[var(--line-strong)]"
    >
      {/* Top Studio Header */}
      <div className="px-5 py-4 border-b border-[var(--line)] bg-[var(--surface-2)] flex flex-col lg:flex-row lg:items-center justify-between gap-4">
        <div className="space-y-1 min-w-0">
          <div className="flex flex-wrap items-center gap-2 text-xs text-[var(--muted)] tabular-nums">
            <span className="inline-flex items-center gap-1.5 font-semibold text-indigo-700 dark:text-indigo-300">
              <Server className="w-3.5 h-3.5" />
              Interactive Backend Playground
            </span>
            <span aria-hidden="true">·</span>
            <span>{completedMissions.size}/{MISSIONS.length} missions cleared</span>
            <span aria-hidden="true">·</span>
            <span>{orders.length} live mock orders</span>
            <span aria-hidden="true">·</span>
            <span>{customRoutes.filter((r) => r.enabled).length} custom mock routes</span>
          </div>
          <h2 className="text-lg font-bold text-[var(--ink)] tracking-tight">
            API Mocking &amp; REST Endpoint Testing Lab
          </h2>
          <p className="text-xs text-[var(--dim)] max-w-2xl leading-relaxed">
            Send real GET, POST, PATCH, and DELETE requests against an in-memory backend, inspect JSON payload paths and HTTP status codes, or define your own mock endpoints.
          </p>
        </div>

        <div className="flex items-center gap-2 shrink-0">
          <div className="inline-flex items-center gap-1 p-1 rounded-lg bg-[var(--surface-subtle)] border border-[var(--line)]">
            <button
              type="button"
              onClick={() => setWorkspaceMode('client')}
              className={`px-3 py-1.5 text-xs font-semibold rounded-md transition-colors cursor-pointer whitespace-nowrap ${
                workspaceMode === 'client'
                  ? 'bg-[var(--surface)] text-[var(--ink)] shadow-xs'
                  : 'text-[var(--dim)] hover:text-[var(--ink)]'
              }`}
            >
              REST Client
            </button>
            <button
              type="button"
              onClick={() => setWorkspaceMode('studio')}
              className={`px-3 py-1.5 text-xs font-semibold rounded-md transition-colors cursor-pointer whitespace-nowrap ${
                workspaceMode === 'studio'
                  ? 'bg-[var(--surface)] text-[var(--ink)] shadow-xs'
                  : 'text-[var(--dim)] hover:text-[var(--ink)]'
              }`}
            >
              Mock Route Studio
            </button>
          </div>

          <button
            type="button"
            onClick={handleResetDb}
            title="Restore initial 3 mock orders"
            className="btn-flat text-xs px-3 py-1.5"
          >
            <RotateCcw className="w-3.5 h-3.5" />
            Reset DB
          </button>
        </div>
      </div>

      {/* 4 Guided Practice Missions Strip */}
      <div className="px-5 py-3.5 border-b border-[var(--line-subtle)] bg-[var(--surface)]">
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-2.5">
          {MISSIONS.map((m) => {
            const done = completedMissions.has(m.id);
            return (
              <div
                key={m.id}
                className={`rounded-xl border px-3 py-2.5 flex flex-col justify-between gap-2 transition-colors ${
                  done
                    ? 'bg-[var(--green-soft)] border-[var(--green)]/35'
                    : 'bg-[var(--surface-2)] border-[var(--line-subtle)]'
                }`}
              >
                <div className="space-y-1">
                  <div className="flex items-center justify-between gap-1.5">
                    <span className="text-xs font-semibold text-[var(--ink)] leading-snug">{m.label}</span>
                    {done && <CheckCircle2 className="w-4 h-4 text-[var(--green-dark)] shrink-0" />}
                  </div>
                  <p className="text-[11px] text-[var(--dim)] leading-snug">{m.detail}</p>
                </div>

                {!done && (
                  <button
                    type="button"
                    onClick={() => {
                      if (m.id === 'm-get-inspect') {
                        applyPreset(BUILTIN_PRESETS[0]);
                        executeRequest('GET', '/api/orders');
                      } else if (m.id === 'm-post-create') {
                        applyPreset(BUILTIN_PRESETS[3]);
                      } else if (m.id === 'm-error-catch') {
                        applyPreset(BUILTIN_PRESETS[6]);
                      } else if (m.id === 'm-custom-mock') {
                        setWorkspaceMode('studio');
                      }
                    }}
                    className="self-start inline-flex items-center gap-1 text-[11px] font-semibold text-[var(--pri-text)] hover:underline cursor-pointer"
                  >
                    <span>{m.actionLabel}</span>
                    <ArrowRight className="w-3 h-3" />
                  </button>
                )}
              </div>
            );
          })}
        </div>
      </div>

      {/* Main Stage: REST Client OR Mock Route Studio */}
      <AnimatePresence mode="wait">
        {workspaceMode === 'client' ? (
          <motion.div
            key="mode-client"
            initial={{ opacity: 0, y: 6 }}
            animate={{ opacity: 1, y: 0 }}
            exit={{ opacity: 0, y: -4 }}
            transition={{ duration: 0.16, ease: [0.16, 1, 0.3, 1] }}
            className="p-5 space-y-5"
          >
            {/* Quick Presets Bar (Built-in + Custom Mock Routes) */}
            <div className="space-y-2">
              <div className="flex items-center justify-between text-[11px] font-semibold text-[var(--muted)]">
                <span>Quick endpoints</span>
                <span className="font-normal">Click any endpoint to prefill method, path, and JSON</span>
              </div>
              <div className="flex flex-wrap items-center gap-1.5">
                {BUILTIN_PRESETS.map((preset) => (
                  <button
                    key={`${preset.method}-${preset.path}-${preset.label}`}
                    type="button"
                    onClick={() => applyPreset(preset)}
                    className="inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-lg border border-[var(--line)] bg-[var(--surface-2)] hover:bg-[var(--surface-hover)] text-xs text-[var(--ink)] transition-colors cursor-pointer whitespace-nowrap"
                  >
                    <span className={`font-code text-[10px] font-bold px-1.5 py-0.5 rounded border ${METHOD_COLORS[preset.method]}`}>
                      {preset.method}
                    </span>
                    <span className="font-medium">{preset.label}</span>
                  </button>
                ))}
                {customRoutes
                  .filter((r) => r.enabled)
                  .map((cr) => (
                    <button
                      key={cr.id}
                      type="button"
                      onClick={() => applyPreset({ label: cr.path, method: cr.method, path: cr.path })}
                      className="inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-lg border border-indigo-400/45 bg-indigo-500/8 hover:bg-indigo-500/15 text-xs text-[var(--ink)] transition-colors cursor-pointer whitespace-nowrap"
                    >
                      <span className={`font-code text-[10px] font-bold px-1.5 py-0.5 rounded border ${METHOD_COLORS[cr.method]}`}>
                        {cr.method}
                      </span>
                      <span className="font-code text-[11px]">{cr.path}</span>
                      <span className="font-code text-[10px] text-indigo-700 dark:text-indigo-300">
                        {cr.status}
                      </span>
                    </button>
                  ))}
              </div>
            </div>

            {/* URL Bar + Send Button */}
            <form
              onSubmit={(e) => {
                e.preventDefault();
                executeRequest();
              }}
              className="flex flex-col sm:flex-row items-stretch sm:items-center gap-2.5"
            >
              <select
                aria-label="HTTP method"
                value={method}
                onChange={(e) => setMethod(e.target.value as HttpMethod)}
                className="sm:w-28 px-3 py-2.5 rounded-xl border border-[var(--line-strong)] bg-[var(--surface)] font-code text-xs font-bold text-[var(--ink)] focus:border-[var(--sky)] focus:outline-none cursor-pointer"
              >
                <option value="GET">GET</option>
                <option value="POST">POST</option>
                <option value="PATCH">PATCH</option>
                <option value="DELETE">DELETE</option>
              </select>

              <div className="relative flex-1 min-w-0">
                <input
                  type="text"
                  value={pathInput}
                  onChange={(e) => setPathInput(e.target.value)}
                  placeholder="/api/orders"
                  aria-label="Endpoint path"
                  className="w-full px-3.5 py-2.5 rounded-xl border border-[var(--line-strong)] bg-[var(--surface)] font-code text-[13px] text-[var(--ink)] placeholder:text-[var(--muted)] focus:border-[var(--sky)] focus:outline-none"
                />
              </div>

              <motion.button
                type="submit"
                disabled={isSending}
                whileHover={{ y: -1 }}
                whileTap={{ scale: 0.97 }}
                transition={{ type: 'spring', stiffness: 420, damping: 24 }}
                className="btn-primary px-5 py-2.5 text-xs sm:text-[13px]"
              >
                <Play className="w-3.5 h-3.5 fill-current" />
                {isSending ? 'Sending...' : 'Send request'}
              </motion.button>
            </form>

            {/* Two-Zone Split: Left Request Details | Right Response Inspector */}
            <div className="grid grid-cols-1 lg:grid-cols-12 gap-5 items-stretch">
              {/* Left 5 Columns: Request Composer Panels */}
              <div className="lg:col-span-5 flex flex-col rounded-xl border border-[var(--line)] bg-[var(--surface-2)] overflow-hidden">
                <div className="px-3.5 py-2 border-b border-[var(--line-subtle)] flex items-center justify-between gap-2">
                  <div className="flex items-center gap-1">
                    {([
                      { id: 'body', label: 'JSON Body' },
                      { id: 'headers', label: `Headers (${headers.filter((h) => h.enabled).length})` },
                      { id: 'snippet', label: 'fetch() Code' },
                    ] as const).map((t) => (
                      <button
                        key={t.id}
                        type="button"
                        onClick={() => setReqTab(t.id)}
                        className={`px-2.5 py-1 text-xs font-semibold rounded-md transition-colors cursor-pointer whitespace-nowrap ${
                          reqTab === t.id
                            ? 'bg-[var(--surface)] text-[var(--ink)] border border-[var(--line)] shadow-2xs'
                            : 'text-[var(--dim)] hover:text-[var(--ink)]'
                        }`}
                      >
                        {t.label}
                      </button>
                    ))}
                  </div>
                </div>

                <div className="p-3.5 flex-1 flex flex-col gap-3">
                  {reqTab === 'body' && (
                    <>
                      {method === 'GET' || method === 'DELETE' ? (
                        <div className="flex-1 rounded-lg border border-dashed border-[var(--line-strong)] bg-[var(--surface)] p-4 flex flex-col items-center justify-center text-center gap-2">
                          <Code2 className="w-5 h-5 text-[var(--muted)]" />
                          <p className="text-xs font-semibold text-[var(--ink)]">
                            {method} requests typically do not send a JSON body
                          </p>
                          <p className="text-[11px] text-[var(--dim)] max-w-xs">
                            Use query parameters in the URL (like <code className="font-code">/api/orders?status=paid</code>) or switch to <strong className="text-[var(--ink)]">POST</strong> / <strong className="text-[var(--ink)]">PATCH</strong> to send JSON.
                          </p>
                        </div>
                      ) : (
                        <>
                          <div className="flex items-center justify-between text-[11px]">
                            <span className="text-[var(--muted)]">Edit request JSON payload</span>
                            <button
                              type="button"
                              onClick={handleFormatRequestJson}
                              className="font-semibold text-[var(--sky-deep)] hover:underline cursor-pointer"
                            >
                              Format JSON
                            </button>
                          </div>
                          <textarea
                            value={bodyText}
                            onChange={(e) => setBodyText(e.target.value)}
                            spellCheck={false}
                            rows={9}
                            aria-label="Request JSON body"
                            className="code-editor w-full flex-1 rounded-lg border border-[var(--code-border)] bg-[var(--code-bg)] p-3 text-xs leading-relaxed text-[var(--ink)] focus:border-[var(--sky)] focus:outline-none resize-y"
                          />
                          {bodyJsonError ? (
                            <div className="flex items-start gap-2 rounded-lg bg-[var(--danger-soft)] border border-[var(--danger)]/35 px-3 py-2 text-[11px] text-[var(--danger)]">
                              <AlertTriangle className="w-3.5 h-3.5 shrink-0 mt-0.5" />
                              <span>JSON syntax error: {bodyJsonError}</span>
                            </div>
                          ) : (
                            <div className="flex items-center gap-1.5 text-[11px] text-[var(--green-dark)]">
                              <Check className="w-3.5 h-3.5" />
                              <span>Valid JSON payload ready to send</span>
                            </div>
                          )}
                        </>
                      )}
                    </>
                  )}

                  {reqTab === 'headers' && (
                    <div className="space-y-2.5">
                      <p className="text-[11px] text-[var(--dim)]">
                        Toggle <code className="font-code text-[var(--ink)]">Authorization</code> off and on while calling <code className="font-code text-[var(--ink)]">/api/admin/metrics</code> to watch <strong className="text-[var(--ink)]">401 Unauthorized</strong> become <strong className="text-[var(--ink)]">200 OK</strong>.
                      </p>
                      <div className="space-y-2">
                        {headers.map((h) => (
                          <div
                            key={h.id}
                            className="rounded-lg border border-[var(--line)] bg-[var(--surface)] p-2.5 flex items-center gap-2"
                          >
                            <input
                              type="checkbox"
                              checked={h.enabled}
                              aria-label={`Enable ${h.key} header`}
                              onChange={(e) =>
                                setHeaders((prev) =>
                                  prev.map((item) =>
                                    item.id === h.id ? { ...item, enabled: e.target.checked } : item,
                                  ),
                                )
                              }
                              className="w-4 h-4 accent-[var(--pri)] cursor-pointer shrink-0"
                            />
                            <div className="flex-1 min-w-0 grid grid-cols-1 sm:grid-cols-2 gap-1.5">
                              <input
                                type="text"
                                value={h.key}
                                onChange={(e) =>
                                  setHeaders((prev) =>
                                    prev.map((item) =>
                                      item.id === h.id ? { ...item, key: e.target.value } : item,
                                    ),
                                  )
                                }
                                aria-label="Header name"
                                className="font-code text-[11px] px-2 py-1 rounded border border-[var(--line-subtle)] bg-[var(--surface-2)] text-[var(--ink)]"
                              />
                              <input
                                type="text"
                                value={h.value}
                                onChange={(e) =>
                                  setHeaders((prev) =>
                                    prev.map((item) =>
                                      item.id === h.id ? { ...item, value: e.target.value } : item,
                                    ),
                                  )
                                }
                                aria-label="Header value"
                                className="font-code text-[11px] px-2 py-1 rounded border border-[var(--line-subtle)] bg-[var(--surface-2)] text-[var(--dim)]"
                              />
                            </div>
                          </div>
                        ))}
                      </div>
                    </div>
                  )}

                  {reqTab === 'snippet' && (
                    <div className="space-y-2 flex-1 flex flex-col">
                      <div className="flex items-center justify-between text-[11px]">
                        <span className="text-[var(--muted)]">Equivalent frontend fetch() call</span>
                        <button
                          type="button"
                          onClick={() => copyText('fetch-snippet', generatedFetchSnippet)}
                          className="inline-flex items-center gap-1 font-semibold text-[var(--sky-deep)] hover:underline cursor-pointer"
                        >
                          {copiedId === 'fetch-snippet' ? <Check className="w-3 h-3" /> : <Copy className="w-3 h-3" />}
                          {copiedId === 'fetch-snippet' ? 'Copied' : 'Copy snippet'}
                        </button>
                      </div>
                      <pre className="m-0 flex-1 rounded-lg bg-[var(--console-bg)] text-[var(--console-ink)] border border-slate-800 p-3 font-code text-[11.5px] leading-relaxed overflow-x-auto">
                        <code>{generatedFetchSnippet}</code>
                      </pre>
                    </div>
                  )}
                </div>
              </div>

              {/* Right 7 Columns: Live Response & JSON Payload Inspector */}
              <div className="lg:col-span-7 flex flex-col rounded-xl border border-[var(--line)] bg-[var(--surface)] overflow-hidden">
                {/* Response Top Bar */}
                <div className="px-4 py-2.5 border-b border-[var(--line-subtle)] bg-[var(--surface-2)] flex flex-wrap items-center justify-between gap-2">
                  <div className="flex items-center gap-1">
                    {([
                      { id: 'tree', label: 'JSON Tree' },
                      { id: 'raw', label: 'Raw JSON' },
                      { id: 'headers', label: 'Headers' },
                      { id: 'history', label: `History (${history.length})` },
                    ] as const).map((t) => (
                      <button
                        key={t.id}
                        type="button"
                        onClick={() => setResTab(t.id)}
                        className={`px-2.5 py-1 text-xs font-semibold rounded-md transition-colors cursor-pointer whitespace-nowrap ${
                          resTab === t.id
                            ? 'bg-[var(--surface)] text-[var(--ink)] border border-[var(--line)] shadow-2xs'
                            : 'text-[var(--dim)] hover:text-[var(--ink)]'
                        }`}
                      >
                        {t.label}
                      </button>
                    ))}
                  </div>

                  {response && (
                    <div className="flex items-center gap-2 text-[11px] font-code text-[var(--muted)] tabular-nums">
                      <span className="inline-flex items-center gap-1">
                        <Clock className="w-3 h-3" />
                        {response.latencyMs}ms
                      </span>
                      <span aria-hidden="true">·</span>
                      <span>{response.sizeBytes} B</span>
                      <span aria-hidden="true">·</span>
                      <span className="font-sans text-[var(--dim)]">{response.source}</span>
                    </div>
                  )}
                </div>

                {/* Response Content */}
                <div className="p-4 flex-1 flex flex-col gap-3.5">
                  {!response ? (
                    <div className="flex-1 min-h-[260px] rounded-xl border border-dashed border-[var(--line-strong)] bg-[var(--surface-2)]/60 p-6 flex flex-col items-center justify-center text-center gap-2.5">
                      <Server className="w-7 h-7 text-[var(--muted)]" />
                      <div className="space-y-1 max-w-sm">
                        <p className="text-sm font-semibold text-[var(--ink)]">Ready to inspect a live HTTP response</p>
                        <p className="text-xs text-[var(--dim)] leading-relaxed">
                          Click <strong className="text-[var(--ink)]">Send request</strong> above to query the mock API, view the status code diagnostic, and click any JSON property to inspect its JavaScript accessor.
                        </p>
                      </div>
                    </div>
                  ) : (
                    <>
                      {/* HTTP Status Diagnostic Banner */}
                      <motion.div
                        key={response.id}
                        initial={{ opacity: 0, y: 4 }}
                        animate={{ opacity: 1, y: 0 }}
                        transition={{ duration: 0.18 }}
                        className={`rounded-xl border p-3.5 space-y-1.5 ${
                          statusCategory === 'success'
                            ? 'bg-[var(--green-soft)] border-[var(--green)]/35'
                            : statusCategory === 'client'
                              ? 'bg-amber-500/10 border-amber-500/35'
                              : 'bg-[var(--danger-soft)] border-[var(--danger)]/35'
                        }`}
                      >
                        <div className="flex flex-wrap items-center justify-between gap-2">
                          <div className="flex items-center gap-2">
                            {statusCategory === 'success' ? (
                              <CheckCircle2 className="w-4 h-4 text-[var(--green-dark)] shrink-0" />
                            ) : statusCategory === 'client' ? (
                              <ShieldAlert className="w-4 h-4 text-amber-700 dark:text-amber-300 shrink-0" />
                            ) : (
                              <XCircle className="w-4 h-4 text-[var(--danger)] shrink-0" />
                            )}
                            <span className="font-code text-sm font-bold text-[var(--ink)] tabular-nums">
                              HTTP {response.status} {response.statusText}
                            </span>
                            {statusGuide && (
                              <span className="text-xs font-medium text-[var(--dim)]">
                                · {statusGuide.family}
                              </span>
                            )}
                          </div>
                          <span className="font-code text-[11px] text-[var(--muted)]">
                            {response.method} {response.path}
                          </span>
                        </div>
                        {statusGuide && (
                          <p className="text-xs text-[var(--ink)] leading-relaxed">
                            {statusGuide.meaning}{' '}
                            <span className="text-[var(--dim)]">AI tip: {statusGuide.aiTip}</span>
                          </p>
                        )}
                      </motion.div>

                      {/* Tab Views */}
                      {resTab === 'tree' && (
                        <div className="flex-1 flex flex-col gap-3">
                          <div className="rounded-xl border border-[var(--code-border)] bg-[var(--code-bg)] p-3.5 font-code text-xs max-h-[270px] overflow-y-auto">
                            {response.body === null ? (
                              <span className="text-[var(--muted)] italic">Empty body (204 No Content)</span>
                            ) : (
                              <JsonTreeNode
                                label="data"
                                value={response.body}
                                jsonPath="$"
                                jsAccessor="data"
                                selectedPath={selectedField?.jsonPath || null}
                                onSelect={handleSelectJsonField}
                              />
                            )}
                          </div>

                          {/* Clicked Field Inspector Readout */}
                          <div className="rounded-xl border border-[var(--line)] bg-[var(--surface-2)] px-3.5 py-2.5 flex flex-wrap items-center justify-between gap-2 text-xs">
                            {selectedField ? (
                              <>
                                <div className="space-y-0.5 min-w-0">
                                  <div className="flex flex-wrap items-center gap-2 font-code text-[11.5px]">
                                    <span className="font-bold text-[var(--pri-text)]">{selectedField.jsAccessor}</span>
                                    <span className="text-[var(--muted)]">·</span>
                                    <span className="text-[var(--sky-deep)]">{selectedField.valueType}</span>
                                    <span className="text-[var(--muted)]">·</span>
                                    <span className="text-[var(--muted)]">{selectedField.jsonPath}</span>
                                  </div>
                                  <div className="font-code text-[11px] text-[var(--dim)] truncate">
                                    Value: {selectedField.preview}
                                  </div>
                                </div>
                                <button
                                  type="button"
                                  onClick={() => copyText('accessor', selectedField.jsAccessor)}
                                  className="btn-flat text-[11px] px-2.5 py-1"
                                >
                                  {copiedId === 'accessor' ? <Check className="w-3 h-3" /> : <Copy className="w-3 h-3" />}
                                  {copiedId === 'accessor' ? 'Copied' : 'Copy path'}
                                </button>
                              </>
                            ) : (
                              <span className="text-[11px] text-[var(--dim)]">
                                Click any key or value in the JSON tree above to inspect its exact JavaScript path (<code className="font-code text-[var(--ink)]">data.orders[0].total</code>) and runtime type.
                              </span>
                            )}
                          </div>
                        </div>
                      )}

                      {resTab === 'raw' && (
                        <div className="space-y-2">
                          <div className="flex items-center justify-end">
                            <button
                              type="button"
                              onClick={() => copyText('raw-json', response.rawJson)}
                              className="inline-flex items-center gap-1 text-xs font-semibold text-[var(--sky-deep)] hover:underline cursor-pointer"
                            >
                              {copiedId === 'raw-json' ? <Check className="w-3.5 h-3.5" /> : <Copy className="w-3.5 h-3.5" />}
                              {copiedId === 'raw-json' ? 'Copied JSON' : 'Copy JSON'}
                            </button>
                          </div>
                          <pre className="m-0 rounded-xl bg-[var(--console-bg)] text-[var(--console-ink)] border border-slate-800 p-3.5 font-code text-xs leading-relaxed max-h-[300px] overflow-auto">
                            <code>{response.rawJson || '// Empty response body'}</code>
                          </pre>
                        </div>
                      )}

                      {resTab === 'headers' && (
                        <div className="rounded-xl border border-[var(--line)] overflow-hidden">
                          <table className="w-full text-left border-collapse text-xs">
                            <thead>
                              <tr className="bg-[var(--surface-2)] border-b border-[var(--line)] text-[var(--muted)]">
                                <th className="py-2 px-3 font-semibold">Header</th>
                                <th className="py-2 px-3 font-semibold">Value</th>
                              </tr>
                            </thead>
                            <tbody className="divide-y divide-[var(--line-subtle)] font-code text-[11.5px]">
                              {Object.entries(response.headers).map(([k, v]) => (
                                <tr key={k}>
                                  <td className="py-2 px-3 font-semibold text-[var(--ink)]">{k}</td>
                                  <td className="py-2 px-3 text-[var(--dim)]">{v}</td>
                                </tr>
                              ))}
                            </tbody>
                          </table>
                        </div>
                      )}

                      {resTab === 'history' && (
                        <div className="space-y-1.5 max-h-[290px] overflow-y-auto">
                          {history.map((item) => (
                            <button
                              key={item.id}
                              type="button"
                              onClick={() => {
                                setResponse(item);
                                setResTab('tree');
                              }}
                              className="w-full px-3 py-2 rounded-lg border border-[var(--line-subtle)] bg-[var(--surface-2)] hover:bg-[var(--surface-hover)] flex items-center justify-between gap-2 text-xs cursor-pointer transition-colors"
                            >
                              <span className="flex items-center gap-2 min-w-0">
                                <span className={`font-code text-[10px] font-bold px-1.5 py-0.5 rounded border ${METHOD_COLORS[item.method]}`}>
                                  {item.method}
                                </span>
                                <span className="font-code text-[var(--ink)] truncate">{item.path}</span>
                              </span>
                              <span className="flex items-center gap-2 font-code text-[11px] tabular-nums shrink-0">
                                <span
                                  className={
                                    item.status < 300
                                      ? 'text-[var(--green-dark)] font-bold'
                                      : item.status < 500
                                        ? 'text-amber-700 dark:text-amber-300 font-bold'
                                        : 'text-[var(--danger)] font-bold'
                                  }
                                >
                                  {item.status}
                                </span>
                                <span className="text-[var(--muted)]">{item.latencyMs}ms</span>
                              </span>
                            </button>
                          ))}
                        </div>
                      )}
                    </>
                  )}
                </div>
              </div>
            </div>
          </motion.div>
        ) : (
          /* Mock Route Studio */
          <motion.div
            key="mode-studio"
            initial={{ opacity: 0, y: 6 }}
            animate={{ opacity: 1, y: 0 }}
            exit={{ opacity: 0, y: -4 }}
            transition={{ duration: 0.16, ease: [0.16, 1, 0.3, 1] }}
            className="p-5 grid grid-cols-1 lg:grid-cols-12 gap-5 items-start"
          >
            {/* Left 7 Columns: Create Custom Mock Endpoint Form */}
            <form
              onSubmit={handleCreateCustomRoute}
              className="lg:col-span-7 rounded-xl border border-[var(--line)] bg-[var(--surface-2)] p-4 space-y-4"
            >
              <div className="space-y-0.5">
                <h3 className="text-sm font-bold text-[var(--ink)] flex items-center gap-1.5">
                  <Sliders className="w-4 h-4 text-indigo-600 dark:text-indigo-300" />
                  Define a Custom Mock Endpoint
                </h3>
                <p className="text-xs text-[var(--dim)]">
                  Simulate any backend scenario (200 OK, 404 Not Found, 429 Rate Limit, or 500 Crash) so you can practice handling it cleanly in frontend code.
                </p>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-12 gap-2.5">
                <div className="sm:col-span-3 space-y-1">
                  <label className="block text-[11px] font-semibold text-[var(--muted)]">Method</label>
                  <select
                    value={newRouteMethod}
                    onChange={(e) => setNewRouteMethod(e.target.value as HttpMethod)}
                    className="w-full px-2.5 py-2 rounded-lg border border-[var(--line-strong)] bg-[var(--surface)] font-code text-xs font-bold text-[var(--ink)]"
                  >
                    <option value="GET">GET</option>
                    <option value="POST">POST</option>
                    <option value="PATCH">PATCH</option>
                    <option value="DELETE">DELETE</option>
                  </select>
                </div>

                <div className="sm:col-span-5 space-y-1">
                  <label className="block text-[11px] font-semibold text-[var(--muted)]">Route path</label>
                  <input
                    type="text"
                    value={newRoutePath}
                    onChange={(e) => setNewRoutePath(e.target.value)}
                    placeholder="/api/inventory/check"
                    className="w-full px-3 py-2 rounded-lg border border-[var(--line-strong)] bg-[var(--surface)] font-code text-xs text-[var(--ink)]"
                  />
                </div>

                <div className="sm:col-span-4 space-y-1">
                  <label className="block text-[11px] font-semibold text-[var(--muted)]">HTTP status</label>
                  <select
                    value={newRouteStatus}
                    onChange={(e) => setNewRouteStatus(Number(e.target.value))}
                    className="w-full px-2.5 py-2 rounded-lg border border-[var(--line-strong)] bg-[var(--surface)] font-code text-xs text-[var(--ink)]"
                  >
                    {[200, 201, 204, 400, 401, 403, 404, 409, 429, 500, 503].map((code) => (
                      <option key={code} value={code}>
                        {code} {STATUS_TEXT_MAP[code]}
                      </option>
                    ))}
                  </select>
                </div>
              </div>

              <div className="space-y-1.5">
                <div className="flex items-center justify-between text-xs tabular-nums">
                  <label htmlFor="mock-latency-slider" className="font-semibold text-[var(--ink)]">
                    Simulated latency
                  </label>
                  <span className="font-code font-semibold text-[var(--sky-deep)]">{newRouteLatency} ms</span>
                </div>
                <input
                  id="mock-latency-slider"
                  type="range"
                  min={40}
                  max={850}
                  step={10}
                  value={newRouteLatency}
                  onChange={(e) => setNewRouteLatency(Number(e.target.value))}
                  className="w-full accent-[var(--pri)] cursor-pointer"
                />
              </div>

              <div className="space-y-1.5">
                <label className="block text-[11px] font-semibold text-[var(--muted)]">
                  Mock JSON Response Body
                </label>
                <textarea
                  value={newRouteBody}
                  onChange={(e) => setNewRouteBody(e.target.value)}
                  rows={6}
                  spellCheck={false}
                  disabled={newRouteStatus === 204}
                  className="code-editor w-full rounded-lg border border-[var(--code-border)] bg-[var(--code-bg)] p-3 text-xs text-[var(--ink)] disabled:opacity-50"
                />
              </div>

              {studioError && (
                <div className="flex items-start gap-2 rounded-lg bg-[var(--danger-soft)] border border-[var(--danger)]/35 px-3 py-2 text-xs text-[var(--danger)]">
                  <AlertTriangle className="w-4 h-4 shrink-0 mt-0.5" />
                  <span>{studioError}</span>
                </div>
              )}

              <div className="flex flex-wrap items-center justify-between gap-2 pt-1">
                <span className="text-[11px] text-[var(--muted)]">
                  Saving automatically switches to REST Client and sends a live test request.
                </span>
                <motion.button
                  type="submit"
                  whileHover={{ y: -1 }}
                  whileTap={{ scale: 0.97 }}
                  className="btn-primary text-xs px-4 py-2"
                >
                  <Plus className="w-3.5 h-3.5" />
                  Save &amp; test mock route
                </motion.button>
              </div>
            </form>

            {/* Right 5 Columns: Active Custom Routes & Live Mock DB Preview */}
            <div className="lg:col-span-5 space-y-4">
              <div className="rounded-xl border border-[var(--line)] bg-[var(--surface)] p-4 space-y-3">
                <div className="flex items-center justify-between">
                  <h3 className="text-xs font-bold text-[var(--ink)]">Active custom mock routes</h3>
                  <span className="text-[11px] font-code text-[var(--muted)] tabular-nums">
                    {customRoutes.length} total
                  </span>
                </div>

                {customRoutes.length === 0 ? (
                  <p className="text-xs text-[var(--muted)]">No custom routes yet.</p>
                ) : (
                  <div className="space-y-2">
                    {customRoutes.map((route) => (
                      <div
                        key={route.id}
                        className="rounded-lg border border-[var(--line-subtle)] bg-[var(--surface-2)] p-2.5 flex items-center justify-between gap-2"
                      >
                        <div className="min-w-0 space-y-0.5">
                          <div className="flex items-center gap-1.5">
                            <span className={`font-code text-[10px] font-bold px-1.5 py-0.5 rounded border ${METHOD_COLORS[route.method]}`}>
                              {route.method}
                            </span>
                            <span className="font-code text-xs font-semibold text-[var(--ink)] truncate">
                              {route.path}
                            </span>
                          </div>
                          <div className="text-[11px] font-code text-[var(--muted)] tabular-nums">
                            HTTP {route.status} · {route.latencyMs}ms
                          </div>
                        </div>

                        <div className="flex items-center gap-1.5 shrink-0">
                          <button
                            type="button"
                            onClick={() => {
                              setWorkspaceMode('client');
                              setMethod(route.method);
                              setPathInput(route.path);
                              executeRequest(route.method, route.path);
                            }}
                            className="btn-flat text-[11px] px-2.5 py-1"
                          >
                            Test
                          </button>
                          <button
                            type="button"
                            onClick={() => setCustomRoutes((prev) => prev.filter((r) => r.id !== route.id))}
                            aria-label={`Delete ${route.path}`}
                            className="p-1.5 rounded-lg text-[var(--muted)] hover:text-[var(--danger)] hover:bg-[var(--danger-soft)] transition-colors cursor-pointer"
                          >
                            <Trash2 className="w-3.5 h-3.5" />
                          </button>
                        </div>
                      </div>
                    ))}
                  </div>
                )}
              </div>

              <div className="rounded-xl border border-[var(--line)] bg-[var(--surface)] p-4 space-y-2.5">
                <div className="flex items-center justify-between">
                  <h3 className="text-xs font-bold text-[var(--ink)] inline-flex items-center gap-1.5">
                    <Database className="w-3.5 h-3.5 text-[var(--sky)]" />
                    In-memory mock orders DB
                  </h3>
                  <span className="text-[11px] font-code text-[var(--muted)] tabular-nums">
                    {orders.length} rows
                  </span>
                </div>
                <div className="space-y-1.5 max-h-48 overflow-y-auto">
                  {orders.map((ord) => (
                    <div
                      key={ord.id}
                      className="rounded-lg bg-[var(--surface-2)] border border-[var(--line-subtle)] px-2.5 py-1.5 flex items-center justify-between gap-2 text-[11px] tabular-nums"
                    >
                      <span className="truncate">
                        <strong className="font-code text-[var(--ink)]">{ord.id}</strong> ·{' '}
                        <span className="text-[var(--dim)]">{ord.item}</span>
                      </span>
                      <span className="font-code text-[var(--green-dark)] shrink-0">
                        ${ord.total} ({ord.status})
                      </span>
                    </div>
                  ))}
                </div>
              </div>
            </div>
          </motion.div>
        )}
      </AnimatePresence>
    </section>
  );
}

/* Interactive Clickable JSON Tree Node */
function JsonTreeNode({
  label,
  value,
  jsonPath,
  jsAccessor,
  selectedPath,
  onSelect,
  depth = 0,
}: {
  label: string;
  value: unknown;
  jsonPath: string;
  jsAccessor: string;
  selectedPath: string | null;
  onSelect: (info: SelectedFieldInfo) => void;
  depth?: number;
}) {
  const [expanded, setExpanded] = useState(depth < 2);
  const isObject = value !== null && typeof value === 'object';
  const isArray = Array.isArray(value);
  const isSelected = selectedPath === jsonPath;

  const handleClick = () => {
    onSelect({
      jsonPath,
      jsAccessor,
      valueType: getValueType(value),
      preview: formatPreview(value),
    });
    if (isObject) setExpanded((e) => !e);
  };

  if (!isObject) {
    const valColor =
      typeof value === 'string'
        ? 'text-emerald-700 dark:text-emerald-300'
        : typeof value === 'number'
          ? 'text-sky-700 dark:text-sky-300'
          : typeof value === 'boolean'
            ? 'text-amber-700 dark:text-amber-300'
            : 'text-rose-600 dark:text-rose-300';

    return (
      <div style={{ paddingLeft: depth * 14 }}>
        <button
          type="button"
          onClick={handleClick}
          className={`w-full text-left px-1.5 py-0.5 rounded transition-colors cursor-pointer ${
            isSelected ? 'bg-[var(--pri-soft)] ring-1 ring-[var(--pri)]/45' : 'hover:bg-[var(--surface-hover)]'
          }`}
        >
          <span className="text-[var(--ink)] font-semibold">{label}</span>
          <span className="text-[var(--muted)]">: </span>
          <span className={valColor}>{typeof value === 'string' ? `"${value}"` : String(value)}</span>
        </button>
      </div>
    );
  }

  const entries = isArray
    ? (value as unknown[]).map((item, idx) => ({
        key: `[${idx}]`,
        val: item,
        nextJsonPath: `${jsonPath}[${idx}]`,
        nextJsAccessor: `${jsAccessor}[${idx}]`,
      }))
    : Object.entries(value as Record<string, unknown>).map(([k, v]) => ({
        key: k,
        val: v,
        nextJsonPath: `${jsonPath}.${k}`,
        nextJsAccessor: /^[a-zA-Z_$][\w$]*$/.test(k) ? `${jsAccessor}.${k}` : `${jsAccessor}["${k}"]`,
      }));

  return (
    <div style={{ paddingLeft: depth * 14 }}>
      <button
        type="button"
        onClick={handleClick}
        className={`w-full text-left px-1.5 py-0.5 rounded transition-colors cursor-pointer flex items-center gap-1.5 ${
          isSelected ? 'bg-[var(--pri-soft)] ring-1 ring-[var(--pri)]/45' : 'hover:bg-[var(--surface-hover)]'
        }`}
      >
        <span className="text-[var(--muted)] w-3 inline-block text-center">{expanded ? '▾' : '▸'}</span>
        <span className="text-[var(--ink)] font-semibold">{label}</span>
        <span className="text-[var(--muted)]">
          {isArray ? `[${entries.length}]` : `{${entries.length}}`}
        </span>
      </button>

      {expanded && (
        <div className="border-l border-[var(--line-subtle)] ml-2.5 pl-1 space-y-0.5 my-0.5">
          {entries.map((entry) => (
            <JsonTreeNode
              key={entry.nextJsonPath}
              label={entry.key}
              value={entry.val}
              jsonPath={entry.nextJsonPath}
              jsAccessor={entry.nextJsAccessor}
              selectedPath={selectedPath}
              onSelect={onSelect}
              depth={depth + 1}
            />
          ))}
        </div>
      )}
    </div>
  );
}
