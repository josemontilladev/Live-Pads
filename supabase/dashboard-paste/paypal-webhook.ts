// ═══ ARCHIVO GENERADO para pegar en el panel de Supabase (Edge Functions → paypal-webhook).
// No editar aquí: se genera con scripts/build-dashboard-functions.cjs a partir de
// supabase/functions/paypal-webhook/index.ts + supabase/functions/_shared/billing.ts

// ─── Código compartido (_shared/billing.ts) ───
// ─────────────────────────────────────────────────────────────────────────
// Código común de cobros (PayPal Subscriptions) para `billing` y
// `paypal-webhook`. Todo lo que escribe en la base usa la clave de servicio:
// los clientes nunca pueden darse un plan a sí mismos.
//
// Secrets:
//   PAYPAL_CLIENT_ID, PAYPAL_SECRET
//   PAYPAL_API            https://api-m.sandbox.paypal.com  |  https://api-m.paypal.com
//   PLAN_PRO_MONTH, PLAN_PRO_YEAR, PLAN_CHURCH_MONTH, PLAN_CHURCH_YEAR
//   PLAN_F_PRO_MONTH, PLAN_F_PRO_YEAR, PLAN_F_CHURCH_MONTH, PLAN_F_CHURCH_YEAR  (fundadores)
//   LICENSE_PRIVATE_JWK   clave ECDSA P-256 (JWK) con la que se firman las licencias
//   APP_URL               https://livepads.online
//   PLAN_IDS_LEGACY       (opcional) ids de planes viejos de PayPal que siguen valiendo, separados por comas
// (SUPABASE_URL, SUPABASE_ANON_KEY y SUPABASE_SERVICE_ROLE_KEY los pone Supabase.)
// ─────────────────────────────────────────────────────────────────────────

export const cors = {
  'Access-Control-Allow-Origin': '*',
  'Access-Control-Allow-Headers': 'authorization, x-client-info, apikey, content-type',
  'Access-Control-Allow-Methods': 'POST, OPTIONS',
};
export const json = (b: unknown, s = 200) =>
  new Response(JSON.stringify(b), { status: s, headers: { ...cors, 'Content-Type': 'application/json' } });

const env = (k: string) => Deno.env.get(k) || '';

export type Plan = 'pro' | 'church';
export type Interval = 'month' | 'year';

export const PAYPAL_API = () => env('PAYPAL_API') || 'https://api-m.sandbox.paypal.com';
export const isSandbox = () => PAYPAL_API().includes('sandbox');

export function planId(plan: Plan, interval: Interval, founder: boolean): string {
  const k = `PLAN_${founder ? 'F_' : ''}${plan === 'church' ? 'CHURCH' : 'PRO'}_${interval === 'year' ? 'YEAR' : 'MONTH'}`;
  return env(k);
}

// ── PayPal ──────────────────────────────────────────────────────────────
let tok: { v: string; exp: number } | null = null;
export async function paypalToken(): Promise<string> {
  if (tok && tok.exp > Date.now() + 60_000) return tok.v;
  const r = await fetch(`${PAYPAL_API()}/v1/oauth2/token`, {
    method: 'POST',
    headers: {
      Authorization: 'Basic ' + btoa(`${env('PAYPAL_CLIENT_ID')}:${env('PAYPAL_SECRET')}`),
      'Content-Type': 'application/x-www-form-urlencoded',
    },
    body: 'grant_type=client_credentials',
  });
  if (!r.ok) throw new Error(`PayPal auth ${r.status}`);
  const j = await r.json();
  tok = { v: j.access_token, exp: Date.now() + (j.expires_in || 300) * 1000 };
  return tok.v;
}

export async function paypal(path: string, init: RequestInit = {}): Promise<any> {
  const r = await fetch(`${PAYPAL_API()}${path}`, {
    ...init,
    headers: {
      Authorization: `Bearer ${await paypalToken()}`,
      'Content-Type': 'application/json',
      Accept: 'application/json',
      ...(init.headers || {}),
    },
  });
  const txt = await r.text();
  const body = txt ? JSON.parse(txt) : {};
  if (!r.ok) throw new Error(`PayPal ${path} ${r.status}: ${body?.message || txt.slice(0, 200)}`);
  return body;
}

// ── Base de datos (PostgREST con la clave de servicio) ──────────────────
export async function db(path: string, init: RequestInit = {}): Promise<any> {
  const key = env('SUPABASE_SERVICE_ROLE_KEY');
  const r = await fetch(`${env('SUPABASE_URL')}/rest/v1/${path}`, {
    ...init,
    headers: {
      apikey: key,
      Authorization: `Bearer ${key}`,
      'Content-Type': 'application/json',
      ...(init.headers || {}),
    },
  });
  const txt = await r.text();
  if (!r.ok) throw new Error(`DB ${path} ${r.status}: ${txt.slice(0, 200)}`);
  return txt ? JSON.parse(txt) : null;
}

export async function getSub(uid: string): Promise<any | null> {
  const rows = await db(`lp_subscriptions?user_id=eq.${uid}&select=*`);
  return rows?.[0] || null;
}

// ── Aplicar una suscripción de PayPal a nuestra tabla ───────────────────
// custom_id = "<uid>|<plan>|<interval>|<libraryId?>"
export function parseCustom(c: string | undefined) {
  const [uid, plan, interval, lib] = String(c || '').split('|');
  if (!/^[0-9a-f-]{36}$/i.test(uid || '')) return null;
  return {
    uid,
    plan: (plan === 'church' ? 'church' : 'pro') as Plan,
    interval: (interval === 'year' ? 'year' : 'month') as Interval,
    libraryId: /^[0-9a-f-]{36}$/i.test(lib || '') ? lib : null,
  };
}

/** Correo normalizado para «una prueba por persona»: minúsculas, sin +alias y, en Gmail, sin puntos. */
export function normEmail(e: string | undefined | null): string | null {
  const m = String(e || '').trim().toLowerCase().match(/^([^@\s]+)@([^@\s]+)$/);
  if (!m) return null;
  let [, local, dom] = m;
  local = local.split('+')[0];
  if (dom === 'googlemail.com') dom = 'gmail.com';
  if (dom === 'gmail.com') local = local.replace(/\./g, '');
  return local ? `${local}@${dom}` : null;
}

const STATUS: Record<string, string> = {
  APPROVAL_PENDING: 'pending',
  APPROVED: 'pending',
  ACTIVE: 'active',
  SUSPENDED: 'past_due',
  CANCELLED: 'canceled',
  EXPIRED: 'expired',
};

/** Lee la suscripción en PayPal (fuente de verdad) y la guarda. Devuelve la fila. */
export async function applyPaypalSub(subId: string, expectUid?: string): Promise<any> {
  const s = await paypal(`/v1/billing/subscriptions/${encodeURIComponent(subId)}`);
  const c = parseCustom(s.custom_id);
  if (!c) throw new Error('Suscripción sin custom_id válido');
  if (expectUid && c.uid !== expectUid) throw new Error('La suscripción no es de esta cuenta');

  const status = STATUS[s.status] || 'pending';
  const cur = await getSub(c.uid);

  // El plan que dice custom_id tiene que ser el que de verdad se paga en PayPal
  // (que nadie pague Pro mensual y se quede con Iglesia anual, ni use el precio
  // de fundador sin serlo).
  const normal = planId(c.plan, c.interval, false);
  const founderId = planId(c.plan, c.interval, true);
  // PLAN_IDS_LEGACY: ids de planes antiguos de PayPal que aún tienen suscriptores (separados por comas).
  const legacy = env('PLAN_IDS_LEGACY').split(',').map((x) => x.trim()).filter(Boolean);
  const okPlan = (!!normal && s.plan_id === normal) || (!!founderId && s.plan_id === founderId && !!cur?.founder) || legacy.includes(s.plan_id);
  if (!okPlan) throw new Error(`plan_id ${s.plan_id} no corresponde a ${c.plan}/${c.interval}`);

  // Una suscripción nueva aún sin aprobar no pisa una que ya está pagada.
  const curPaid = cur && cur.provider_sub_id && cur.provider_sub_id !== s.id &&
    ['active', 'past_due'].includes(cur.status) && cur.current_period_end && new Date(cur.current_period_end) > new Date();
  if (status === 'pending' && curPaid) return cur;
  // Eventos tardíos de una suscripción vieja (ya reemplazada) no tocan nada.
  if (cur && cur.provider_sub_id && cur.provider_sub_id !== s.id && status !== 'active' && status !== 'pending') return cur;

  let periodEnd: string | null = s.billing_info?.next_billing_time || null;
  if (status === 'active' && !periodEnd) {
    const start = new Date(s.start_time || Date.now());
    start.setUTCDate(start.getUTCDate() + (c.interval === 'year' ? 366 : 31));
    periodEnd = start.toISOString();
  }
  if (!periodEnd && cur?.provider_sub_id === s.id) periodEnd = cur.current_period_end; // cancelada: vale hasta fin del periodo
  // Margen de 3 días por si PayPal tarda en cobrar la renovación
  if (periodEnd && status === 'active') periodEnd = new Date(new Date(periodEnd).getTime() + 3 * 864e5).toISOString();

  // Cambio de plan: al activarse la nueva, se cancela la anterior en PayPal.
  if (status === 'active' && curPaid) {
    try {
      await paypal(`/v1/billing/subscriptions/${cur.provider_sub_id}/cancel`, {
        method: 'POST',
        body: JSON.stringify({ reason: 'Cambio de plan en LivePads' }),
      });
    } catch (_) { /* ya estaba cancelada */ }
  }

  const row = {
    user_id: c.uid,
    plan: status === 'pending' && cur ? cur.plan : c.plan,
    status: status === 'pending' && cur?.status && cur.status !== 'none' ? cur.status : status,
    billing_interval: c.interval,
    provider: 'paypal',
    provider_sub_id: s.id,
    library_id: c.plan === 'church' ? c.libraryId : null,
    current_period_end: periodEnd,
    updated_at: new Date().toISOString(),
  };
  // Mientras está pendiente solo recordamos el id (para `sync`), sin cambiar el plan.
  if (status === 'pending') {
    Object.assign(row, { plan: cur?.plan || 'free', current_period_end: cur?.current_period_end || null });
  }
  const out = await db('lp_subscriptions?on_conflict=user_id', {
    method: 'POST',
    headers: { Prefer: 'resolution=merge-duplicates,return=representation' },
    body: JSON.stringify(row),
  });
  return out?.[0] || row;
}

/** Reembolso o contracargo: el acceso pagado termina ya (no al final del periodo). */
export async function endPaidAccessNow(subId: string): Promise<void> {
  try {
    await paypal(`/v1/billing/subscriptions/${encodeURIComponent(subId)}/cancel`, {
      method: 'POST',
      body: JSON.stringify({ reason: 'Reembolso o contracargo' }),
    });
  } catch (_) { /* ya estaba cancelada */ }
  await db(`lp_subscriptions?provider_sub_id=eq.${encodeURIComponent(subId)}&provider=eq.paypal`, {
    method: 'PATCH',
    body: JSON.stringify({ status: 'canceled', current_period_end: new Date().toISOString(), updated_at: new Date().toISOString() }),
  });
}

export async function logEvent(e: { user_id?: string | null; provider_sub_id?: string | null; event: string; amount?: number | null; currency?: string | null; raw?: unknown }) {
  try {
    await db('lp_payments', { method: 'POST', body: JSON.stringify(e) });
  } catch (_) { /* el log nunca debe tumbar el cobro */ }
}

// ── Licencia firmada (ES256) para usar la app sin internet ──────────────
const b64u = (b: Uint8Array) => btoa(String.fromCharCode(...b)).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
const enc = new TextEncoder();
let signKey: CryptoKey | null = null;

export async function signLicense(payload: Record<string, unknown>): Promise<string> {
  if (!signKey) {
    const jwk = JSON.parse(env('LICENSE_PRIVATE_JWK'));
    signKey = await crypto.subtle.importKey('jwk', jwk, { name: 'ECDSA', namedCurve: 'P-256' }, false, ['sign']);
  }
  const head = b64u(enc.encode(JSON.stringify({ alg: 'ES256', typ: 'JWT' })));
  const body = b64u(enc.encode(JSON.stringify(payload)));
  const sig = new Uint8Array(await crypto.subtle.sign({ name: 'ECDSA', hash: 'SHA-256' }, signKey, enc.encode(`${head}.${body}`)));
  return `${head}.${body}.${b64u(sig)}`;
}


// ─── La función (paypal-webhook/index.ts) ───
// ─────────────────────────────────────────────────────────────────────────
// Edge Function: paypal-webhook
//
// PayPal avisa aquí cuando una suscripción se activa, renueva, suspende,
// cancela o expira. Se verifica la firma con la API de PayPal y luego se
// relee la suscripción (PayPal es la fuente de verdad) para guardarla.
//
// Secrets extra: PAYPAL_WEBHOOK_ID (id del webhook registrado en PayPal)
// Desplegar:  supabase functions deploy paypal-webhook --no-verify-jwt
// ─────────────────────────────────────────────────────────────────────────


const SUB_EVENTS = new Set([
  'BILLING.SUBSCRIPTION.ACTIVATED',
  'BILLING.SUBSCRIPTION.UPDATED',
  'BILLING.SUBSCRIPTION.RE-ACTIVATED',
  'BILLING.SUBSCRIPTION.CANCELLED',
  'BILLING.SUBSCRIPTION.SUSPENDED',
  'BILLING.SUBSCRIPTION.EXPIRED',
  'BILLING.SUBSCRIPTION.PAYMENT.FAILED',
]);

Deno.serve(async (req) => {
  if (req.method !== 'POST') return json({ error: 'Método no permitido' }, 405);
  const raw = await req.text();
  let event: any;
  try {
    event = JSON.parse(raw);
  } catch {
    return json({ error: 'Cuerpo inválido' }, 400);
  }

  // 1) ¿De verdad viene de PayPal?
  const h = (k: string) => req.headers.get(k) || '';
  try {
    const v = await paypal('/v1/notifications/verify-webhook-signature', {
      method: 'POST',
      body: JSON.stringify({
        auth_algo: h('paypal-auth-algo'),
        cert_url: h('paypal-cert-url'),
        transmission_id: h('paypal-transmission-id'),
        transmission_sig: h('paypal-transmission-sig'),
        transmission_time: h('paypal-transmission-time'),
        webhook_id: Deno.env.get('PAYPAL_WEBHOOK_ID') || '',
        webhook_event: event,
      }),
    });
    if (v.verification_status !== 'SUCCESS') return json({ error: 'Firma inválida' }, 400);
  } catch (e) {
    console.error('verify', e);
    // Cabeceras inválidas (4xx de PayPal) → rechazo; fallo de red/PayPal → 500 y PayPal reintenta
    if (/ 4\d\d:/.test(String(e))) return json({ error: 'Firma inválida' }, 400);
    return json({ error: 'No se pudo verificar' }, 500);
  }

  // 2) Aplicar
  const type: string = event.event_type || '';
  const res = event.resource || {};
  try {
    let subId: string | null = null;
    if (SUB_EVENTS.has(type)) subId = res.id;
    else if (type === 'PAYMENT.SALE.COMPLETED' || type === 'PAYMENT.SALE.REFUNDED' || type === 'PAYMENT.SALE.REVERSED')
      subId = res.billing_agreement_id || null;

    let row: any = null;
    if (subId) row = await applyPaypalSub(subId);
    if (subId && (type === 'PAYMENT.SALE.REFUNDED' || type === 'PAYMENT.SALE.REVERSED')) await endPaidAccessNow(subId);
    await logEvent({
      user_id: row?.user_id || null,
      provider_sub_id: subId,
      event: type,
      amount: res.amount?.total ? Number(res.amount.total) : null,
      currency: res.amount?.currency || null,
      raw: event,
    });
    return json({ ok: true });
  } catch (e) {
    console.error('webhook', type, e);
    return json({ error: 'Error interno' }, 500);
  }
});
