import React, { useCallback, useEffect, useId, useMemo, useRef, useState } from 'react';
import { usePoderesForm } from './PoderesFormContext';
import { CATEGORIAS_PODER, categoriaDoPoderFicha, categoriasVisiveisNaFicha } from '../../core/categoriasPoder';
import { motivoNaoMover, pastaAoMudarDeCategoria } from '../../core/moverPoder';
import { listarCaminhosPastas } from '../../core/pastas';

// ==========================================
// 📦 ARRASTAR CARTÕES DO GRIMÓRIO (core/moverPoder.js)
// A alça ⠿ do cartão arrasta o item. Solte numa aba de categoria (ou espere em cima dela para a aba abrir e solte numa
// pasta), num cabeçalho de pasta, ou na lista. Quem não usa mouse tem o "Mover para..." na seção Gerenciar do cartão.
// ==========================================

export const TIPO_ARRASTO_PODER = 'application/x-rpg-poder';
const DEMORA_ABRIR_ABA_MS = 700;

// Fim do arrasto, venha de onde vier: o cartão de origem pode ter sumido (a aba trocou no meio), então o dragend dele não chega.
// Escuta no document o drop/dragend e, por garantia, o primeiro movimento do mouse depois (que não acontece durante o arrasto).
const ouvintesFim = new Set();
function aoFimDoArrasto(fn) { ouvintesFim.add(fn); return () => ouvintesFim.delete(fn); }
function avisarFim() {
    document.body.classList.remove('arrastando-poder');
    ouvintesFim.forEach(fn => fn());
    ['drop', 'dragend', 'mousemove', 'pointerdown'].forEach(ev => document.removeEventListener(ev, avisarFim, true));
}
function marcarInicio() {
    document.body.classList.add('arrastando-poder');
    ['drop', 'dragend'].forEach(ev => document.addEventListener(ev, avisarFim, true));
    // mousemove/pointerdown só depois que o arrasto começou de fato (o navegador não os manda durante o arrasto).
    setTimeout(() => ['mousemove', 'pointerdown'].forEach(ev => document.addEventListener(ev, avisarFim, true)), 0);
}

// O arrasto é um cartão do Grimório? (durante o dragover o navegador só deixa ver os tipos, não o valor)
const ehArrastoDePoder = (e) => !!(e && e.dataTransfer && Array.from(e.dataTransfer.types || []).includes(TIPO_ARRASTO_PODER));

// Alça de arrastar do cartão.
export function AlcaArrastarPoder({ poder }) {
    const aoComecar = useCallback((e) => {
        e.dataTransfer.setData(TIPO_ARRASTO_PODER, String(poder.id));
        e.dataTransfer.effectAllowed = 'move';
        const cartao = e.currentTarget.closest('.gp-card');
        if (cartao && e.dataTransfer.setDragImage) e.dataTransfer.setDragImage(cartao, 24, 24);
        marcarInicio();
    }, [poder.id]);
    const aoTerminar = useCallback(() => avisarFim(), []);
    return (
        <span
            className="gp-alca-arrastar"
            draggable
            onDragStart={aoComecar}
            onDragEnd={aoTerminar}
            role="img"
            aria-label={`Arrastar ${poder.nome || 'item'} para outra aba ou pasta`}
            title="Arraste para outra aba (categoria) ou pasta"
        >⠿</span>
    );
}

// Props de um alvo de soltar: realça quando um cartão passa por cima, chama `aoSoltar(id)` e, se houver `aoDemorar`,
// chama-o depois de um tempo parado em cima (abrir a aba para soltar numa pasta dela).
export function useAlvoSoltarPoder(aoSoltar, aoDemorar) {
    const [ativo, setAtivo] = useState(false);
    const timer = useRef(null);
    const limpar = () => { if (timer.current) { clearTimeout(timer.current); timer.current = null; } };
    useEffect(() => limpar, []);
    // Solto num alvo de dentro (pasta dentro da lista) ou cancelado: este realce também apaga.
    useEffect(() => (ativo ? aoFimDoArrasto(() => { setAtivo(false); limpar(); }) : undefined), [ativo]);
    const props = useMemo(() => ({
        onDragOver: (e) => {
            if (!ehArrastoDePoder(e)) return;
            e.preventDefault();
            e.stopPropagation();
            e.dataTransfer.dropEffect = 'move';
            if (!ativo) setAtivo(true);
            if (aoDemorar && !timer.current) timer.current = setTimeout(() => { timer.current = null; aoDemorar(); }, DEMORA_ABRIR_ABA_MS);
        },
        onDragLeave: (e) => {
            if (e.currentTarget.contains(e.relatedTarget)) return;
            setAtivo(false);
            limpar();
        },
        onDrop: (e) => {
            if (!ehArrastoDePoder(e)) return;
            e.preventDefault();
            e.stopPropagation();
            setAtivo(false);
            limpar();
            const id = e.dataTransfer.getData(TIPO_ARRASTO_PODER);
            avisarFim();
            if (id) aoSoltar(id);
        },
    }), [ativo, aoSoltar, aoDemorar]);
    return [props, ativo];
}

// Elemento (div, button...) que recebe cartões soltos. `aoDemorar`: chamado se o cartão ficar parado em cima.
export function AlvoSoltarPoder({ as: Tag = 'div', className = '', aoSoltar, aoDemorar, children, ...resto }) {
    const [props, ativo] = useAlvoSoltarPoder(aoSoltar, aoDemorar);
    return <Tag {...resto} {...props} className={`${className}${ativo ? ' alvo-soltar-ativo' : ''}`}>{children}</Tag>;
}

// "Mover para..." no Gerenciar do cartão: categoria + pasta, sem arrastar (teclado, celular).
export function MoverPoderGerenciar({ poder }) {
    const ctx = usePoderesForm();
    const uid = useId();
    const ficha = ctx ? ctx.minhaFicha : null;
    const isMestre = !!(ctx && ctx.isMestre);
    const origem = categoriaDoPoderFicha(poder);
    const [categoria, setCategoria] = useState(origem);
    const [pasta, setPasta] = useState(poder.pasta || '');
    useEffect(() => { setCategoria(origem); setPasta(poder.pasta || ''); }, [origem, poder.pasta]);
    // Trocar a categoria sugere a pasta do jeito do arrastar (a mesma, se o destino já tem; senão nenhuma); dá para editar.
    const escolherCategoria = (cat) => {
        setCategoria(cat);
        setPasta(cat === origem ? (poder.pasta || '') : pastaAoMudarDeCategoria(ficha, poder, cat));
    };
    // Mestre vê todas as categorias; o jogador, as que pode receber o item (liberadas, sem Raça).
    const opcoes = useMemo(() => {
        const base = isMestre ? CATEGORIAS_PODER : categoriasVisiveisNaFicha(ficha, { isMestre });
        return base.filter(c => c.id === origem || !motivoNaoMover(ficha, poder, c.id, { isMestre }));
    }, [ficha, poder, origem, isMestre]);
    const pastasDaCategoria = useMemo(
        () => listarCaminhosPastas((ficha?.poderes || []).filter(p => p && categoriaDoPoderFicha(p) === categoria)),
        [ficha, categoria]
    );
    if (!ctx || !ctx.moverPoder) return null;
    const igual = categoria === origem && (pasta || '').trim() === (poder.pasta || '').trim();
    return (
        <div className="gp-mover">
            <label htmlFor={`${uid}-cat`} className="gp-mover-rotulo">📦 Mover para</label>
            <select id={`${uid}-cat`} className="input-neon" value={categoria} onChange={e => escolherCategoria(e.target.value)}>
                {opcoes.map(c => <option key={c.id} value={c.id}>{c.icone} {c.singular}</option>)}
            </select>
            <input className="input-neon" list={`${uid}-pastas`} value={pasta} onChange={e => setPasta(e.target.value)} placeholder="Pasta (vazio = sem pasta)" aria-label="Pasta de destino" />
            <datalist id={`${uid}-pastas`}>{pastasDaCategoria.map(c => <option key={c} value={c} />)}</datalist>
            <button type="button" className="btn-neon grimorio-btn grimorio-btn--sm" disabled={igual} onClick={() => ctx.moverPoder(poder.id, { categoria, pasta })}>Mover</button>
        </div>
    );
}
