// ═══ ARCHIVO GENERADO para pegar en el panel de Supabase (Edge Functions → billing).
// No editar aquí: se genera con scripts/build-dashboard-functions.cjs a partir de
// supabase/functions/billing/index.ts + supabase/functions/_shared/billing.ts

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


// ─── La función (billing/index.ts) ───
// ─────────────────────────────────────────────────────────────────────────
// Edge Function: billing
//
// La app la llama con su JWT de Supabase y { action, ... }:
//   status                         → plan actual + licencia firmada (14 días)
//   subscribe { plan, interval, libraryId? } → URL de PayPal para aprobar
//   sync      { subId? }           → relee la suscripción en PayPal y la guarda
//   cancel                         → cancela la renovación (vale hasta fin del periodo)
//   manage                         → enlace a PayPal para administrar el pago
//
// Secrets: ver supabase/functions/_shared/billing.ts
// Desplegar:  supabase functions deploy billing
// ─────────────────────────────────────────────────────────────────────────


const LICENSE_DAYS = 14;

Deno.serve(async (req) => {
  if (req.method === 'OPTIONS') return new Response('ok', { headers: cors });
  if (req.method !== 'POST') return json({ error: 'Método no permitido' }, 405);

  const URL_ = Deno.env.get('SUPABASE_URL');
  const ANON = Deno.env.get('SUPABASE_ANON_KEY');
  if (!URL_ || !ANON) return json({ error: 'Configuración de Supabase incompleta' }, 500);

  const jwt = (req.headers.get('Authorization') || '').replace(/^Bearer\s+/i, '');
  if (!jwt) return json({ error: 'No autenticado' }, 401);
  const uRes = await fetch(`${URL_}/auth/v1/user`, { headers: { apikey: ANON, Authorization: `Bearer ${jwt}` } });
  if (!uRes.ok) return json({ error: 'Sesión inválida' }, 401);
  const user = await uRes.json();
  const uid: string = user.id;

  let body: { action?: string; plan?: string; interval?: string; libraryId?: string; subId?: string; device?: string };
  try {
    body = await req.json();
  } catch {
    body = {};
  }

  // Identificador del equipo (hash SHA-256 que calcula la app). La prueba gratis
  // se concede una vez por equipo y por correo, y solo vale en ese equipo.
  const rawDev = String(body.device || '').toLowerCase();
  const device = /^[0-9a-f]{64}$/.test(rawDev) ? rawDev : null;

  // Prueba de 14 días para cuentas nuevas (solo con equipo identificado).
  const grantTrial = async () => {
    if (!device) return;
    const cur = await getSub(uid);
    if (cur) return;
    await db('rpc/lp_grant_trial', {
      method: 'POST',
      body: JSON.stringify({ p_uid: uid, p_device: device, p_email: normEmail(user.email) }),
    });
  };

  // Plan actual, calculado por la base con la sesión del usuario.
  const entitlement = async () => {
    const r = await fetch(`${URL_}/rest/v1/rpc/lp_entitlement`, {
      method: 'POST',
      headers: { apikey: ANON, Authorization: `Bearer ${jwt}`, 'Content-Type': 'application/json' },
      body: JSON.stringify({ p_device: device }),
    });
    if (!r.ok) throw new Error(`lp_entitlement ${r.status}`);
    return await r.json();
  };
  const status = async () => {
    await grantTrial();
    const ent = await entitlement();
    const now = Math.floor(Date.now() / 1000);
    const license = await signLicense({
      sub: uid,
      plan: ent.plan,
      status: ent.status,
      until: ent.until || null,
      founder: !!ent.founder,
      // La prueba se firma para este equipo: copiada a otro PC no vale.
      dev: ent.status === 'trial' ? device : null,
      iat: now,
      exp: now + LICENSE_DAYS * 86400,
    });
    return { ...ent, license };
  };

  try {
    switch (body.action || 'status') {
      case 'status':
        return json(await status());

      case 'subscribe': {
        const plan: Plan = body.plan === 'church' ? 'church' : 'pro';
        const interval: Interval = body.interval === 'year' ? 'year' : 'month';
        let libraryId = '';
        if (plan === 'church') {
          libraryId = String(body.libraryId || '');
          const libs = await db(`libraries?id=eq.${encodeURIComponent(libraryId)}&owner_id=eq.${uid}&select=id`);
          if (!libs?.length) return json({ error: 'El plan Iglesia lo contrata el dueño de la librería' }, 403);
        }
        const cur = await getSub(uid);
        const id = planId(plan, interval, !!cur?.founder);
        if (!id) return json({ error: 'Plan no configurado' }, 500);
        const app = Deno.env.get('APP_URL') || 'https://livepads.online';
        const sub = await paypal('/v1/billing/subscriptions', {
          method: 'POST',
          headers: { 'PayPal-Request-Id': crypto.randomUUID(), Prefer: 'return=representation' },
          body: JSON.stringify({
            plan_id: id,
            custom_id: [uid, plan, interval, libraryId].join('|'),
            subscriber: user.email ? { email_address: user.email } : undefined,
            application_context: {
              brand_name: 'LivePads',
              locale: 'es-ES',
              shipping_preference: 'NO_SHIPPING',
              user_action: 'SUBSCRIBE_NOW',
              return_url: `${app}/billing/ok`,
              cancel_url: `${app}/billing/cancel`,
            },
          }),
        });
        const approve = (sub.links || []).find((l: any) => l.rel === 'approve')?.href;
        if (!approve) return json({ error: 'PayPal no devolvió el enlace de pago' }, 502);
        await logEvent({ user_id: uid, provider_sub_id: sub.id, event: 'subscribe.created', raw: { plan, interval, libraryId, founder: !!cur?.founder } });
        return json({ subId: sub.id, approveUrl: approve, founder: !!cur?.founder });
      }

      case 'sync': {
        const cur = await getSub(uid);
        const subId = body.subId || cur?.provider_sub_id;
        if (subId) await applyPaypalSub(subId, uid);
        return json(await status());
      }

      case 'cancel': {
        const cur = await getSub(uid);
        if (!cur?.provider_sub_id) return json({ error: 'No tienes una suscripción activa' }, 400);
        try {
          await paypal(`/v1/billing/subscriptions/${cur.provider_sub_id}/cancel`, {
            method: 'POST',
            body: JSON.stringify({ reason: 'Cancelada desde LivePads' }),
          });
        } catch (e) {
          if (!String(e).includes('422')) throw e; // 422 = ya estaba cancelada
        }
        await applyPaypalSub(cur.provider_sub_id, uid);
        await logEvent({ user_id: uid, provider_sub_id: cur.provider_sub_id, event: 'cancel.user' });
        return json(await status());
      }

      case 'manage':
        return json({
          url: isSandbox() ? 'https://www.sandbox.paypal.com/myaccount/autopay/' : 'https://www.paypal.com/myaccount/autopay/',
        });

      default:
        return json({ error: 'Acción desconocida' }, 400);
    }
  } catch (e) {
    console.error('billing', e);
    // Sin detalles internos (PayPal, base de datos) hacia fuera: quedan en el log.
    return json({ error: 'No se pudo completar. Inténtalo de nuevo en unos minutos.' }, 500);
  }
});
