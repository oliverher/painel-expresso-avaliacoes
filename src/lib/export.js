import * as XLSX from 'xlsx';

const nomeSeguro = (s) => String(s).normalize('NFD').replace(/[̀-ͯ]/g, '').replace(/[^a-zA-Z0-9]+/g, '-').replace(/^-|-$/g, '');

// sheets: [{ nome, linhas: [{coluna: valor}] }]
export function exportarExcel(arquivo, sheets) {
  const wb = XLSX.utils.book_new();
  for (const s of sheets) {
    const ws = XLSX.utils.json_to_sheet(s.linhas.length ? s.linhas : [{ Aviso: 'Sem dados para os filtros selecionados' }]);
    XLSX.utils.book_append_sheet(wb, ws, s.nome.slice(0, 31));
  }
  XLSX.writeFile(wb, `${nomeSeguro(arquivo)}.xlsx`);
}

function baixar(nome, conteudo, tipo) {
  const url = URL.createObjectURL(new Blob([conteudo], { type: tipo }));
  const a = document.createElement('a');
  a.href = url;
  a.download = nome;
  document.body.appendChild(a);
  a.click();
  a.remove();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}

// Exporta o conteúdo principal da tela como um HTML único e autônomo.
export function exportarHtml(arquivo, titulo) {
  const main = document.getElementById('conteudo');
  if (!main) return;
  const clone = main.cloneNode(true);
  clone.querySelectorAll('.no-export, .pager, .tabs, button, .filtros').forEach((n) => n.remove());
  let css = '';
  for (const sh of document.styleSheets) {
    try {
      css += [...sh.cssRules].map((r) => r.cssText).join('\n');
    } catch {
      /* folha externa */
    }
  }
  const html = `<!doctype html><html lang="pt-BR"><head><meta charset="utf-8"><title>${titulo}</title>
<meta name="viewport" content="width=device-width,initial-scale=1"><style>${css}</style></head>
<body><main class="wrap" style="padding-top:24px">${clone.innerHTML}</main>
<p class="wrap" style="color:#5b6b64;font-size:13px">Exportado em ${new Date().toLocaleString('pt-BR')} · Painel Executivo de Monitoramento das Avaliações no EXPRESSO</p></body></html>`;
  baixar(`${nomeSeguro(arquivo)}.html`, html, 'text/html;charset=utf-8');
}

export const imprimir = () => window.print();
