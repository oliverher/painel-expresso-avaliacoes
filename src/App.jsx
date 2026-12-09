import { useEffect, useState } from 'react';
import { Header, Footer, Pager, Estado } from './components/ui.jsx';
import Capa from './components/Capa.jsx';
import Canal from './components/Canal.jsx';
import Comparativo from './components/Comparativo.jsx';
import Nps from './components/Nps.jsx';
import Config from './components/Config.jsx';
import { canalPorId } from './lib/calc.js';
import { carregarDados, limparComentarios } from './lib/store.js';

const TITULOS = { '': 'Início', comparativo: 'Comparativo entre canais', nps: 'Entenda o NPS' };

export default function App() {
  const [hash, setHash] = useState(window.location.hash || '#/');
  const [filtros, setFiltros] = useState({});
  const [estado, setEstado] = useState({ fase: 'carregando', versao: 0, erro: '' });
  const carregar = async (silencioso = false) => {
    if (!silencioso) setEstado((e) => ({ ...e, fase: 'carregando', erro: '' }));
    try {
      await carregarDados();
      limparComentarios();
      setFiltros({});
      setEstado((e) => ({ fase: 'ok', versao: e.versao + 1, erro: '' }));
    } catch (err) {
      setEstado((e) => ({ ...e, fase: 'erro', erro: err.message }));
    }
  };
  useEffect(() => {
    carregar();
  }, []);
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
  } else if (partes[0] === 'configuracoes') {
    titulo = 'Configurações | Painel EXPRESSO';
    pagina = <Config recarregar={() => carregar(true)} />;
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
  if (estado.fase !== 'ok' && partes[0] !== 'configuracoes') {
    pagina = (
      <div className="wrap">
        {estado.fase === 'erro' ? (
          <Estado tipo="erro">
            Não foi possível carregar os dados: {estado.erro}{' '}
            <button type="button" className="btn sm" onClick={() => carregar()}>Tentar de novo</button>
          </Estado>
        ) : (
          <Estado tipo="vazio">Carregando os indicadores do painel…</Estado>
        )}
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
        <div key={estado.versao}>{pagina}</div>
        <Pager hash={hash} />
      </main>
      <Footer />
    </>
  );
}
