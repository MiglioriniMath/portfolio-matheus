// Regra única de acesso à biblioteca, usada pela API e pelo porteiro (_middleware.js).
// Entra quem tem conta ativa criada por Matheus, ou cadastro próprio que ele já liberou.
const SESSION = '__Host-studio_session';
export const token = (req) => req.headers.get('Cookie')?.split(';').map((s) => s.trim()).find((s) => s.startsWith(SESSION + '='))?.slice(SESSION.length + 1) || '';
export const digest = async (s) => Array.from(new Uint8Array(await crypto.subtle.digest('SHA-256', new TextEncoder().encode(s))), (x) => x.toString(16).padStart(2, '0')).join('');
export async function authorized(db, id) {
  const p = await db.prepare('SELECT self_signup,reviewed FROM studio_profiles WHERE account_id=?').bind(id).first();
  return !p?.self_signup || !!p.reviewed;
}
// 'fora' (sem login), 'aguardando' (sem liberação) ou 'liberado'. Em caso de falha, fica fechado.
export async function access(db, req) {
  const t = token(req);
  if (!db || !/^[a-f0-9]{64}$/.test(t)) return 'fora';
  try {
    const a = await db.prepare('SELECT a.id FROM studio_sessions s JOIN studio_accounts a ON a.id=s.account_id WHERE s.token_hash=? AND s.expires>? AND a.active=1').bind(await digest(t), Date.now()).first();
    return !a ? 'fora' : (await authorized(db, a.id)) ? 'liberado' : 'aguardando';
  } catch { return 'fora'; }
}
