import React, { useCallback, useMemo, useRef, useState } from 'react';
import { elementosInatosDaFicha } from '../../core/energiasDaFicha';

// 🌈 Seletor de elemento compacto (Ataque > Infusão e Defesa > elemento recebido). Antes eram ~50 botões sempre abertos;
// agora mostra atalhos em ordem fixa (o neutro, os elementos inatos da ficha e, por último, o escolhido se for outro) e o resto atrás de "Todos", com busca.
const normalizar = (t) => String(t || '').toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g, '');

function BotaoElemento({ el, ativo, aoEscolher, variante }) {
    return (
        <button
            type="button"
            className={`seletor-elemento-opcao${ativo ? ' ativo' : ''}${variante ? ` seletor-elemento-opcao--${variante}` : ''}`}
            style={el.cor ? { '--el-cor': el.cor } : undefined}
            aria-pressed={ativo}
            onClick={() => aoEscolher(el.id)}
        >
            {el.icone ? `${el.icone} ` : ''}{el.nome}
        </button>
    );
}

export default function SeletorElemento({ elementos, valor, aoEscolher, ficha, rotulo = 'Elemento', variante = '', idBase = 'seletor-elemento' }) {
    const [aberto, setAberto] = useState(false);
    const [busca, setBusca] = useState('');
    const lista = Array.isArray(elementos) ? elementos : [];
    const atual = lista.find(e => e.id === valor) || null;

    // Atalhos em ordem estável (não pulam de lugar ao clicar): o primeiro da lista (o neutro, ex. Cinético), os inatos da
    // ficha (Poder/Infinity/Singularidade elementais) e, no fim, o escolhido quando é outro.
    const atalhos = useMemo(() => {
        let inatos = [];
        try { inatos = elementosInatosDaFicha(ficha); } catch (e) { inatos = []; }
        const fixos = [...new Set([lista[0] && lista[0].id, ...inatos].filter(Boolean).map(normalizar))].slice(0, 8);
        const ids = valor && !fixos.includes(normalizar(valor)) ? [...fixos, normalizar(valor)] : fixos; // o escolhido nunca é cortado
        return ids.map(id => lista.find(e => normalizar(e.id) === id)).filter(Boolean);
    }, [ficha, valor, lista]);

    const filtrados = useMemo(() => {
        const b = normalizar(busca.trim());
        return b ? lista.filter(e => normalizar(e.nome).includes(b) || normalizar(e.id).includes(b)) : lista;
    }, [busca, lista]);

    const botaoTodos = useRef(null);
    // Só devolve o foco ao "Todos" quando o painel estava aberto (clicar num atalho não tira quem usa teclado do lugar).
    const fechar = useCallback(() => { if (aberto && botaoTodos.current) botaoTodos.current.focus(); setAberto(false); setBusca(''); }, [aberto]);
    const escolher = useCallback((id) => { aoEscolher(id); fechar(); }, [aoEscolher, fechar]);
    const alternar = useCallback(() => setAberto(a => !a), []);
    const idPainel = `${idBase}-painel`;

    return (
        <div className={`seletor-elemento${variante ? ` seletor-elemento--${variante}` : ''}`}>
            <div className="seletor-elemento-linha">
                <span className="seletor-elemento-rotulo">{rotulo}:</span>
                {atalhos.map(el => <BotaoElemento key={el.id} el={el} ativo={el.id === valor} aoEscolher={escolher} variante={variante} />)}
                {!atual && <span className="seletor-elemento-vazio">nenhum</span>}
                <button type="button" ref={botaoTodos} className="seletor-elemento-todos" aria-expanded={aberto} aria-controls={idPainel} onClick={alternar}>
                    {aberto ? '▾' : '▸'} Todos ({lista.length})
                </button>
            </div>
            {aberto && (
                <div id={idPainel} className="seletor-elemento-painel" onKeyDown={e => { if (e.key === 'Escape') { e.stopPropagation(); fechar(); } }}>
                    <input
                        type="search"
                        className="input-neon seletor-elemento-busca"
                        placeholder="Buscar elemento..."
                        aria-label={`Buscar ${rotulo.toLowerCase()}`}
                        value={busca}
                        onChange={e => setBusca(e.target.value)}
                        autoFocus
                    />
                    <div className="seletor-elemento-grade">
                        {filtrados.map(el => <BotaoElemento key={el.id} el={el} ativo={el.id === valor} aoEscolher={escolher} variante={variante} />)}
                        {filtrados.length === 0 && <span className="seletor-elemento-vazio">Nenhum elemento com esse nome.</span>}
                    </div>
                </div>
            )}
        </div>
    );
}
