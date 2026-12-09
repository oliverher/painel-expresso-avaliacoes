import { useEffect, useState } from 'react';
import { Header, Footer, Pager, Estado } from './components/ui.jsx';
import Capa from './components/Capa.jsx';
import Canal from './components/Canal.jsx';
import Comparativo from './components/Comparativo.jsx';
import Nps from './components/Nps.jsx';
import { canalPorId } from './lib/calc.js';

const TITULOS = { '': 'Início', comparativo: 'Comparativo entre canais', nps: 'Entenda o NPS' };

export default function App() {
  const [hash, setHash] = useState(window.location.hash || '#/');
  const [filtros, setFiltros] = useState({});
  useEffect(() => {
    const f = () => {
      setHash(window.location.hash || '#/');
      window.scrollTo({ top: 0 });
    };
    window.addEventListener('hashchange', f);
    return () => window.removeEventListener('hashchange', f);
  }, []);

  const partes = hash.replace(/^#\/?/, '').split('/');
  let pagina;
  let titulo = 'Painel Executivo de Monitoramento das Avaliações no EXPRESSO';
  if (partes[0] === 'canal' && canalPorId(partes[1])) {
    const c = canalPorId(partes[1]);
    titulo = `${c.nome} | Painel EXPRESSO`;
    pagina = <Canal key={c.id} id={c.id} aba={partes[2]} filtros={filtros} setFiltros={setFiltros} />;
  } else if (partes[0] === 'comparativo') {
    titulo = 'Comparativo entre canais | Painel EXPRESSO';
    pagina = <Comparativo />;
  } else if (partes[0] === 'nps') {
    titulo = 'Entenda o NPS | Painel EXPRESSO';
    pagina = <Nps />;
  } else if (partes[0] === '' || partes[0] === undefined) {
    pagina = <Capa />;
  } else {
    pagina = (
      <div className="wrap">
        <h1 className="t">Página não encontrada</h1>
        <p className="intro">O endereço informado não existe neste painel.</p>
        <Estado tipo="erro">
          <a href="#/">Voltar ao início</a>
        </Estado>
      </div>
    );
  }
  useEffect(() => {
    document.title = titulo;
  }, [titulo]);

  return (
    <>
      <a className="skip" href="#conteudo" onClick={(e) => { e.preventDefault(); document.getElementById('conteudo')?.focus(); }}>
        Pular para o conteúdo
      </a>
      <Header hash={hash} />
      <main id="conteudo" tabIndex={-1}>
        {pagina}
        <Pager hash={hash} />
      </main>
      <Footer />
    </>
  );
}
