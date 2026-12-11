import React, { useCallback, useEffect, useLayoutEffect, useRef, useState } from 'react';
import { celulaParaCaber, celulaParaLargura, proximaCelula, lerZoomMapa, gravarZoomMapa, CELULA_MAXIMA, CELULA_FOCO } from '../../core/enquadramentoMapa';

const ARRASTO_MINIMO = 6; // px: abaixo disso é um clique, não um arrasto

// 🗺️ Janela do Mapa 2D: por padrão o mapa inteiro cabe na tela, centralizado. Dá para aproximar (botões ou Ctrl + roda),
// arrastar com o mouse e voltar a "Ajustar". A escolha fica guardada neste navegador.
export default function MapaViewport({ mapSize, tamanhoCelula, setTamanhoCelula, foco, semArrasto = false, children }) {
    const janelaRef = useRef(null);
    const [area, setArea] = useState({ largura: 0, altura: 0 });
    const [zoom, setZoom] = useState(lerZoomMapa); // 'ajustar' | 'largura' | número (px por casa)
    const ancora = useRef(null);
    const arrasto = useRef(null);
    const arrastou = useRef(false);

    useEffect(() => {
        const el = janelaRef.current;
        if (!el) return undefined;
        const medir = () => setArea(a => (a.largura === el.clientWidth && a.altura === el.clientHeight ? a : { largura: el.clientWidth, altura: el.clientHeight }));
        medir();
        if (typeof ResizeObserver === 'undefined') return undefined;
        const obs = new ResizeObserver(medir);
        obs.observe(el);
        return () => obs.disconnect();
    }, []);

    const cabe = celulaParaCaber(area, mapSize);

    // Sem medida (Mapa escondido ou ambiente sem layout) o tamanho atual é mantido.
    useEffect(() => {
        if (!cabe || typeof setTamanhoCelula !== 'function') return;
        if (zoom === 'ajustar') setTamanhoCelula(cabe);
        else if (zoom === 'largura') setTamanhoCelula(celulaParaLargura(area, mapSize));
        else setTamanhoCelula(Math.min(CELULA_MAXIMA, Math.max(cabe, zoom)));
    }, [zoom, cabe, area, mapSize, setTamanhoCelula]);

    const escolher = useCallback((novo) => { setZoom(novo); gravarZoomMapa(novo); }, []);

    // Guarda o ponto do mapa que está em (px, py) da janela para ele continuar ali depois do zoom.
    const marcarAncora = useCallback((px, py) => {
        const el = janelaRef.current;
        if (!el || !el.scrollWidth || !el.scrollHeight) return;
        const x = px ?? el.clientWidth / 2;
        const y = py ?? el.clientHeight / 2;
        ancora.current = { fx: (el.scrollLeft + x) / el.scrollWidth, fy: (el.scrollTop + y) / el.scrollHeight, x, y };
    }, []);

    const aproximar = useCallback((direcao, px, py) => {
        const novo = proximaCelula(tamanhoCelula, direcao, cabe);
        if (novo === tamanhoCelula) return;
        marcarAncora(px, py);
        // Afastou até o mapa caber inteiro: volta a acompanhar o tamanho da tela.
        if (cabe && novo <= cabe) escolher('ajustar');
        else escolher(novo);
        if (!cabe) setTamanhoCelula?.(novo);
    }, [tamanhoCelula, cabe, marcarAncora, escolher, setTamanhoCelula]);

    useLayoutEffect(() => {
        const el = janelaRef.current;
        const a = ancora.current;
        if (!el || !a) return;
        ancora.current = null;
        el.scrollLeft = a.fx * el.scrollWidth - a.x;
        el.scrollTop = a.fy * el.scrollHeight - a.y;
    }, [tamanhoCelula]);

    // A roda precisa de um listener não-passivo para o Ctrl + roda não dar zoom na página inteira.
    useEffect(() => {
        const el = janelaRef.current;
        if (!el) return undefined;
        const roda = (e) => {
            if (!e.ctrlKey && !e.metaKey) return;
            e.preventDefault();
            const r = el.getBoundingClientRect();
            aproximar(e.deltaY < 0 ? 1 : -1, e.clientX - r.left, e.clientY - r.top);
        };
        el.addEventListener('wheel', roda, { passive: false });
        return () => el.removeEventListener('wheel', roda);
    }, [aproximar]);

    const centrarEmMim = useCallback(() => {
        if (!foco) return;
        const celula = Math.min(CELULA_MAXIMA, Math.max(tamanhoCelula, CELULA_FOCO, cabe || 0));
        escolher(celula);
        setTamanhoCelula?.(celula);
        const centralizar = () => {
            const el = janelaRef.current;
            if (!el) return;
            el.scrollLeft = (foco.x + 0.5) * (celula + 1) - el.clientWidth / 2;
            el.scrollTop = (foco.y + 0.5) * (celula + 1) - el.clientHeight / 2;
        };
        if (typeof requestAnimationFrame === 'function') requestAnimationFrame(centralizar); else centralizar();
    }, [foco, tamanhoCelula, cabe, escolher, setTamanhoCelula]);

    // 🖐️ Arrastar com o mouse move o mapa (no toque, a rolagem do próprio navegador já faz isso).
    const aoApertar = (e) => {
        arrastou.current = false;
        // `semArrasto`: o Mestre está pintando casas, então arrastar o mouse pinta em vez de mover o mapa.
        if (semArrasto || e.pointerType === 'touch' || e.button !== 0 || !janelaRef.current) return;
        arrasto.current = { x: e.clientX, y: e.clientY, esq: janelaRef.current.scrollLeft, topo: janelaRef.current.scrollTop };
    };
    useEffect(() => {
        const mover = (e) => {
            const a = arrasto.current;
            const el = janelaRef.current;
            if (!a || !el) return;
            const dx = e.clientX - a.x;
            const dy = e.clientY - a.y;
            if (!arrastou.current && Math.hypot(dx, dy) < ARRASTO_MINIMO) return;
            // Mapa inteiro na tela: não há para onde arrastar, e o clique continua valendo.
            if (el.scrollWidth <= el.clientWidth && el.scrollHeight <= el.clientHeight) return;
            arrastou.current = true;
            el.classList.add('arrastando');
            el.scrollLeft = a.esq - dx;
            el.scrollTop = a.topo - dy;
        };
        const soltar = () => {
            arrasto.current = null;
            janelaRef.current?.classList.remove('arrastando');
        };
        window.addEventListener('pointermove', mover);
        window.addEventListener('pointerup', soltar);
        window.addEventListener('pointercancel', soltar);
        return () => {
            window.removeEventListener('pointermove', mover);
            window.removeEventListener('pointerup', soltar);
            window.removeEventListener('pointercancel', soltar);
        };
    }, []);
    // O clique que encerra um arrasto não move o personagem nem abre ficha.
    const engolirCliqueDoArrasto = (e) => {
        if (!arrastou.current) return;
        arrastou.current = false;
        e.stopPropagation();
        e.preventDefault();
    };

    return (
        <div className="mapa-viewport">
            <div className="mapa-viewport-janela" ref={janelaRef} onPointerDown={aoApertar} onClickCapture={engolirCliqueDoArrasto}>
                {children}
            </div>
            <div className="mapa-zoom" role="group" aria-label="Zoom do mapa">
                <button type="button" className="mapa-zoom-btn" onClick={() => aproximar(1)} title="Aproximar (Ctrl + roda do mouse)" aria-label="Aproximar">＋</button>
                <button type="button" className="mapa-zoom-btn" onClick={() => aproximar(-1)} title="Afastar (Ctrl + roda do mouse)" aria-label="Afastar">－</button>
                <button type="button" className={`mapa-zoom-btn${zoom === 'ajustar' ? ' ativo' : ''}`} onClick={() => escolher('ajustar')} title="Ver o mapa inteiro" aria-label="Ver o mapa inteiro">⤢</button>
                <button type="button" className={`mapa-zoom-btn${zoom === 'largura' ? ' ativo' : ''}`} onClick={() => escolher('largura')} title="Preencher a largura" aria-label="Preencher a largura">↔</button>
                {foco && <button type="button" className="mapa-zoom-btn" onClick={centrarEmMim} title="Ir até o meu personagem" aria-label="Ir até o meu personagem">◎</button>}
            </div>
        </div>
    );
}
