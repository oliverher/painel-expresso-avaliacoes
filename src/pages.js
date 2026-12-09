// Lista única de páginas: comanda o menu, o rodapé e a barra Voltar/Seguir (R06, R07).
export const PAGES = [
  { href: '#/', title: 'Início', desc: 'Capa com os 6 canais de atendimento.' },
  { href: '#/canal/vaptvupt', title: 'Vapt Vupt', desc: 'Unidades presenciais integradas.' },
  { href: '#/canal/balcao', title: 'Balcão', desc: 'Guichês setoriais e órgãos.' },
  { href: '#/canal/portal', title: 'Portal Web', desc: 'Acesso público go.gov.br.' },
  { href: '#/canal/web', title: 'Web (logado)', desc: 'Área autenticada do cidadão.' },
  { href: '#/canal/app', title: 'App', desc: 'Aplicativo oficial Expresso.' },
  { href: '#/canal/whatsapp', title: 'WhatsApp', desc: 'Assistente virtual e suporte.' },
  { href: '#/comparativo', title: 'Comparativo', desc: 'Todos os canais lado a lado.' },
  { href: '#/nps', title: 'Entenda o NPS', desc: 'Como o indicador é calculado.' },
  { href: '#/configuracoes', title: 'Configurações', desc: 'Envio de planilhas e administração.' },
];

// '#/canal/vaptvupt/comentarios' -> índice da página '#/canal/vaptvupt'
export function indiceAtual(hash) {
  const h = hash || '#/';
  const base = h.split('/').slice(0, 3).join('/');
  const i = PAGES.findIndex((p) => p.href === (h.startsWith('#/canal/') ? base : h));
  return i < 0 ? 0 : i;
}
