// Classificação de sentimento dos comentários (regras do prompt de tratamento).
// 1) O significado do texto prevalece quando o sentimento está claro.
// 2) A nota só é usada como critério auxiliar (9-10 positivo, 7-8 neutro, 0-6 negativo)
//    quando o texto é insuficiente, ambíguo ou não permite identificar o sentimento.
// Saída: 'p' (positivo) | 'u' (neutro) | 'n' (negativo)

const sem = (s) =>
  String(s)
    .normalize('NFD')
    .replace(/[̀-ͯ]/g, '')
    .toLowerCase();

const POS = [
  'excelente', 'otimo', 'otima', 'bom', 'boa', 'bons', 'boas', 'bem', 'rapido', 'rapida', 'agil', 'eficiente',
  'eficaz', 'educado', 'educada', 'atencioso', 'atenciosa', 'prestativo', 'prestativa', 'cordial', 'gentil',
  'parabens', 'parabenizo', 'gostei', 'adorei', 'amei', 'obrigado', 'obrigada', 'agradeco', 'agradecido',
  'agradecida', 'agradecimento', 'satisfeito', 'satisfeita', 'satisfatorio', 'perfeito', 'perfeita',
  'maravilhoso', 'maravilhosa', 'sensacional', 'impecavel', 'top', 'show', 'facil', 'pratico', 'pratica',
  'profissional', 'profissionais', 'competente', 'tranquilo', 'tranquila', 'recomendo', 'resolveu', 'resolvido',
  'resolvida', 'ajudou', 'amavel', 'organizado', 'organizada', 'limpo', 'eficiencia', 'qualidade', 'rapidez',
  'agilidade', 'excelencia', 'nota10', 'nota 10', 'funcionou', 'simples', 'intuitivo', 'intuitiva', 'claro',
  'clara', 'satisfacao', 'elogio', 'elogios', 'atencao', 'respeito', 'respeitoso', 'cortes', 'solicito',
  'solicita', 'maravilha', 'legal', 'otimos', 'otimas', 'perfeito', 'fantastico', 'incrivel', 'positivo',
  'aprovado', 'aprovo', 'sucesso', 'beleza', 'gratidao', 'gratos', 'grato', 'grata', 'melhor',
];
const NEG = [
  'ruim', 'pessimo', 'pessima', 'horrivel', 'lixo', 'demora', 'demorado', 'demorada', 'demorou', 'demoram',
  'lento', 'lenta', 'lentidao', 'falta', 'descaso', 'desrespeito', 'grosseiro', 'grosseira', 'grosseria',
  'mal atendido', 'mal atendida', 'mau atendimento', 'fila', 'filas', 'esperei', 'espera', 'confuso', 'confusa',
  'complicado', 'complicada', 'dificil', 'dificuldade', 'dificuldades', 'erro', 'erros', 'travou', 'trava',
  'travando', 'bug', 'instavel', 'instabilidade', 'problema', 'problemas', 'reclamacao', 'reclamo', 'reclamar',
  'insatisfeito', 'insatisfeita', 'insatisfacao', 'decepcao', 'decepcionado', 'decepcionada', 'vergonha',
  'absurdo', 'inaceitavel', 'impossivel', 'deficiente', 'precario', 'precaria', 'falho', 'falha', 'falhas',
  'burocracia', 'burocratico', 'lamentavel', 'pior', 'inutil', 'caiu', 'cai', 'fora do ar', 'indisponivel',
  'indisponibilidade', 'sem resposta', 'ninguem', 'nao atende', 'nao atendeu', 'nao consegui', 'nao consigo',
  'nao funciona', 'nao funcionou', 'nao resolve', 'nao resolveu', 'nao abre', 'nao carrega', 'nao entra',
  'nao permite', 'nao deu', 'nao tem', 'nao ha', 'nao responde', 'nao respondem', 'ineficiente', 'desorganizado',
  'desorganizada', 'cansativo', 'cansativa', 'ma', 'mal', 'pessimos', 'pessimas', 'horriveis', 'revoltado',
  'revoltante', 'estressante', 'perda de tempo', 'ridiculo', 'ridicula', 'palhacada', 'sofrimento',
  'exigem', 'exigindo', 'cobram', 'abandono', 'sucateado', 'sucateada', 'inadmissivel', 'inconsistente',
];
const NEGACAO = new Set(['nao', 'nunca', 'jamais', 'sem', 'nem', 'nenhum', 'nenhuma']);
const NEUTRO_VAZIO = /^(nada|nenhum|nenhuma|sem nada|nao|sim|ok|n\/a|na|n a|nd|\.+|-+|x+|\?+|\d+|s)$/;

const POSS = new Set(POS.filter((x) => !x.includes(' ')));
const NEGS = new Set(NEG.filter((x) => !x.includes(' ')));
const POSF = POS.filter((x) => x.includes(' '));
const NEGF = NEG.filter((x) => x.includes(' '));

const EMOJI_POS = /[👍👏🙏😀😃😄😁😊😍🥰❤💚💙💛⭐🌟💯✅🎉😉🤩👌]/u;
const EMOJI_NEG = /[👎😡😠🤬😤😞😢😭💩❌😒🙄😖😫]/u;

export function sentimentoPorNota(nota) {
  if (nota == null || Number.isNaN(nota)) return 'u';
  if (nota >= 9) return 'p';
  if (nota >= 7) return 'u';
  return 'n';
}

export function classificar(texto, nota) {
  const bruto = String(texto ?? '');
  let pos = 0;
  let neg = 0;
  if (EMOJI_POS.test(bruto)) pos += 1;
  if (EMOJI_NEG.test(bruto)) neg += 1;

  const t = sem(bruto).replace(/[^a-z0-9\s/]/g, ' ').replace(/\s+/g, ' ').trim();
  if (t && !NEUTRO_VAZIO.test(t)) {
    // expressões negativas compostas ("não consegui", "mal atendido"...)
    let resto = ` ${t} `;
    for (const f of NEGF) {
      const i = resto.indexOf(` ${f} `);
      if (i >= 0) {
        neg += 1;
        resto = resto.replace(` ${f} `, ' ');
      }
    }
    for (const f of POSF) {
      if (resto.includes(` ${f} `)) {
        pos += 1;
        resto = resto.replace(` ${f} `, ' ');
      }
    }
    const tokens = resto.trim().split(' ').filter(Boolean);
    for (let i = 0; i < tokens.length; i++) {
      const w = tokens[i];
      const negada = [1, 2, 3].some((k) => i - k >= 0 && NEGACAO.has(tokens[i - k]) && !(tokens[i - k] === 'sem' && k > 1));
      if (POSS.has(w)) {
        if (negada) neg += 1;
        else pos += 1;
      } else if (NEGS.has(w)) {
        if (negada) pos += 1;
        else neg += 1;
      }
    }
    // "mas/porém" com os dois lados: texto ambíguo, deixa a nota decidir
    if (pos > 0 && neg > 0 && Math.abs(pos - neg) < 1) {
      return sentimentoPorNota(nota);
    }
    if (pos > neg) return 'p';
    if (neg > pos) return 'n';
  } else if (pos !== neg) {
    return pos > neg ? 'p' : 'n';
  }
  // texto insuficiente ou ambíguo: critério auxiliar = nota
  return sentimentoPorNota(nota);
}
