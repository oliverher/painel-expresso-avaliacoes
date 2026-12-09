import { SUPABASE_URL, SUPABASE_ANON_KEY } from './config.js';

const base = { apikey: SUPABASE_ANON_KEY, Authorization: `Bearer ${SUPABASE_ANON_KEY}` };

async function ler(resp) {
  const txt = await resp.text();
  let corpo;
  try {
    corpo = txt ? JSON.parse(txt) : null;
  } catch {
    corpo = null;
  }
  if (!resp.ok) throw new Error(corpo?.erro || corpo?.message || `Falha na requisição (${resp.status}).`);
  return corpo;
}

// Funções públicas de leitura (retornam um único jsonb, sem o limite de 1000 linhas do PostgREST).
export const rpc = (nome, args = {}) =>
  fetch(`${SUPABASE_URL}/rest/v1/rpc/${nome}`, { method: 'POST', headers: { ...base, 'Content-Type': 'application/json' }, body: JSON.stringify(args) }).then(ler);

// Termos ativos do dicionário de sentimento (política RLS só libera os ativos).
export const dicionarioAtivo = () =>
  fetch(`${SUPABASE_URL}/rest/v1/dicionario_sentimento?select=lista,padrao,flags&situacao=eq.ativo&order=ordem.asc,id.asc&limit=5000`, { headers: base }).then(ler);

// ---------- Edge Function config-api (login e escrita) ----------
const CHAVE = 'painel-expresso-sessao';
export const sessao = {
  ler: () => {
    try {
      const s = JSON.parse(sessionStorage.getItem(CHAVE) || 'null');
      return s && new Date(s.expira_em) > new Date() ? s : null;
    } catch {
      return null;
    }
  },
  gravar: (s) => sessionStorage.setItem(CHAVE, JSON.stringify(s)),
  limpar: () => sessionStorage.removeItem(CHAVE),
};

export async function chamar(acao, corpo = {}) {
  const s = sessao.ler();
  const resp = await fetch(`${SUPABASE_URL}/functions/v1/config-api`, {
    method: 'POST',
    headers: { ...base, 'Content-Type': 'application/json', ...(s ? { 'x-sessao': s.token } : {}) },
    body: JSON.stringify({ acao, ...corpo }),
  });
  try {
    return await ler(resp);
  } catch (e) {
    if (resp.status === 401 && acao !== 'login') sessao.limpar();
    throw e;
  }
}
