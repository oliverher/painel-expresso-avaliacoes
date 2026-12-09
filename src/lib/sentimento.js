// Classificação de sentimento dos comentários.
// Lógica e dicionário do painel de monitoramento do WhatsApp (termos na tabela dicionario_sentimento),
// com a regra do prompt de tratamento: o significado do texto prevalece; a nota é critério AUXILIAR,
// usada só quando o texto é insuficiente ou ambíguo (9–10 positivo, 7–8 neutro, 0–6 negativo).
// Saída: 'positivo' | 'neutro' | 'negativo' ('' quando não há comentário).

export const LISTAS = ['positivos', 'negativos', 'critica_falta', 'fracos', 'expectativa'];

export const normalizar = (t) =>
  String(t ?? '')
    .toLowerCase()
    .normalize('NFD')
    .replace(/[̀-ͯ]/g, '')
    .replace(/\s+/g, ' ')
    .trim();

export function compilarPadrao(padrao, flags = '') {
  if (!padrao || padrao.length > 400 || !/^[imsu]*$/.test(flags)) return null;
  try {
    return new RegExp(padrao, flags);
  } catch {
    return null;
  }
}

// linhas do banco [{lista, padrao, flags}] -> dicionário de expressões regulares
export function montarDicionario(linhas) {
  const d = Object.fromEntries(LISTAS.map((l) => [l, []]));
  let invalidos = 0;
  for (const e of linhas) {
    const r = compilarPadrao(e.padrao, e.flags);
    if (r && d[e.lista]) d[e.lista].push(r);
    else invalidos++;
  }
  return { dicionario: d, invalidos };
}

export function sentimentoPorNota(nota) {
  if (nota == null || Number.isNaN(nota)) return 'neutro';
  if (nota >= 9) return 'positivo';
  if (nota >= 7) return 'neutro';
  return 'negativo';
}

const VAZIOS = /^(sem comentario(s)?|sem mais|nada|nada a declarar|nada a informar|n\/a|na|teste(s)?|test|ok+|okay|\.|-|_|x)$/;
const OUTROS_CANAIS = /\b(aplicativo|app|presencial|site|portal|telefone|balcao|guiche|vapt vupt|detran|cartorio)\b/;

const achados = (texto, lista) => lista.filter((r) => r.test(texto)).length;

function positivosValidos(texto, positivos) {
  const trechos = [];
  for (const r of positivos) {
    const m = r.exec(texto);
    if (!m) continue;
    const antes = texto.slice(Math.max(0, m.index - 20), m.index);
    if (/\b(n[ao]o|nem|nunca|jamais)\b[^.]{0,12}$/.test(antes)) continue;
    if (/\b(poderia|poderiam|deveria|deveriam|tem que|tinha que|precisa|seria|queria|gostaria)\b[^.,;]{0,25}$/.test(texto.slice(Math.max(0, m.index - 30), m.index))) continue;
    trechos.push([m.index, m.index + m[0].length]);
  }
  trechos.sort((a, b) => a[0] - b[0]);
  let total = 0;
  let fim = -1;
  for (const [ini, f] of trechos) {
    if (ini >= fim) total += 1;
    fim = Math.max(fim, f);
  }
  return total;
}

function depoisDaRessalva(texto) {
  const m = /(\b(mas|porem|entretanto|contudo|so que|no entanto|todavia)\b|,\s*mais\s+(?!vagas|datas|horarios|opcoes|unidades|locais|agilidade|atendentes))/.exec(texto);
  return m ? texto.slice(m.index + m[0].length) : null;
}

/** nota: nota de apoio (a do serviço, senão a do atendimento/canal). */
export function classificar(comentario, nota, d) {
  let texto = normalizar(comentario);
  if (!String(comentario ?? '').trim()) return '';
  texto = texto.replace(/\b(bom dia|boa tarde|boa noite)\b/g, ' ').replace(/\s+/g, ' ').trim();
  // texto sem conteúdo avaliativo: a nota decide
  if (!texto || VAZIOS.test(texto.replace(/[.!]+$/, ''))) return sentimentoPorNota(nota);

  texto = texto.replace(/\b(nada|sem nada|nenhum[a]?|nao (tenho|ha|tem)( nada)?)( para| a| de)? (reclama[a-z]*|queixa[s]?|criticar)\b/g, ' ok ');

  const pos = positivosValidos(texto, d.positivos);
  const neg = achados(texto, d.negativos) + achados(texto, d.critica_falta);
  const fraco = achados(texto, d.fracos);
  const expectativa = achados(texto, d.expectativa) > 0;

  if (pos && !neg) return 'positivo';
  if (neg && !pos) return 'negativo';
  if (!pos && !neg && fraco && !expectativa) return 'negativo';

  if (pos && neg) {
    if (OUTROS_CANAIS.test(texto) && pos >= neg) return 'positivo';
    const depois = depoisDaRessalva(texto);
    if (depois) {
      const posD = positivosValidos(depois, d.positivos);
      const negD = achados(depois, d.negativos) + achados(depois, d.critica_falta);
      if (negD && !posD) return 'negativo';
      if (posD && !negD) return 'positivo';
    }
    if (neg - pos >= 1) return 'negativo';
    const ressalva = /\b(mas|porem|entretanto|contudo|so que|apesar|ainda assim|ainda nao)\b/.test(texto);
    if (ressalva) return sentimentoPorNota(nota); // ambíguo: a nota desempata
    if (pos - neg >= 1) return 'positivo';
    return sentimentoPorNota(nota);
  }

  // sem sinal textual: dúvida/expectativa é neutra; nos demais casos a nota é o critério auxiliar
  if (expectativa || /\?$/.test(texto)) return 'neutro';
  return sentimentoPorNota(nota);
}
