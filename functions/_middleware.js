// Porteiro: página, lista e capas da biblioteca só saem do servidor para contas liberadas.
import { access } from './acesso.js';
export async function onRequest({ request, env, next }) {
  const url = new URL(request.url);
  let path = url.pathname;
  // Barra codificada só aparece em tentativa de driblar o porteiro.
  if (/%2f|%5c|%25/i.test(path)) return new Response('Endereço inválido', { status: 400 });
  try { path = decodeURIComponent(path); } catch { return new Response('Endereço inválido', { status: 400 }); }
  path = path.toLowerCase().replace(/\/{2,}/g, '/');
  const pagina = path.startsWith('/clientes/biblioteca');
  const dados = /^\/clientes\/(referencias|recomendacoes)/.test(path) || path.startsWith('/assets/referencias');
  if (!pagina && !dados) return next();
  const estado = await access(env.STUDIO_DB, request);
  if (estado === 'liberado') {
    const original = await next(), r = new Response(original.body, original);
    // Capas podem ficar guardadas no aparelho de quem tem acesso, nunca em cache compartilhado.
    r.headers.set('Cache-Control', path.startsWith('/assets/') ? 'private, max-age=604800' : 'private, no-store');
    r.headers.set('X-Robots-Tag', 'noindex, nofollow');
    return r;
  }
  if (dados) return new Response('{"error":"Acesso restrito a contas liberadas."}', { status: 403, headers: { 'Content-Type': 'application/json; charset=utf-8', 'Cache-Control': 'no-store, private' } });
  const destino = new URL(estado === 'fora' ? '/clientes/login' : '/clientes/', url);
  if (estado === 'fora') {
    destino.searchParams.set('next', 'biblioteca');
    for (const k of ['ref', 'salvos']) if (url.searchParams.get(k)) destino.searchParams.set(k, url.searchParams.get(k));
  }
  return new Response(null, { status: 302, headers: { Location: destino.href, 'Cache-Control': 'no-store, private' } });
}
