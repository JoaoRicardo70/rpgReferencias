import React, { useEffect, useLayoutEffect, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import useStore from '../../stores/useStore';
import GravadorPanel from './GravadorPanel';
import { formatarDecorrido } from '../../core/transcricaoMesa';

// 🎬 Um gravador só, montado uma vez no App (fora das abas): trocar de aba, de sub-aba ou fechar a gaveta não para nem
// descarta a gravação. As abas (Comunicação > Gravador, Oráculo > Gravador) mostram este mesmo painel com <LugarDoGravador />,
// que só muda o painel de lugar na página (o React continua com a mesma instância).
let caixa = null;
let guarda = null;
function caixaDoGravador() {
    if (typeof document === 'undefined') return null;
    if (!guarda) { guarda = document.createElement('div'); guarda.className = 'gravador-guarda'; guarda.hidden = true; document.body.appendChild(guarda); }
    if (!caixa) { caixa = document.createElement('div'); caixa.className = 'gravador-caixa'; guarda.appendChild(caixa); }
    return caixa;
}

export default function GravadorGlobal() {
    const alvo = caixaDoGravador();
    return alvo ? createPortal(<GravadorPanel />, alvo) : null;
}

// Lugares abertos agora (o mais recente mostra o painel). Comunicação fica sempre montada; o Oráculo > Gravador vem e vai.
const lugares = [];

// Onde o painel aparece. Ao sair da tela, ele volta para o lugar anterior que ainda existe (ou para a guarda escondida),
// sem parar a gravação.
export function LugarDoGravador() {
    const lugar = useRef(null);
    useLayoutEffect(() => {
        const c = caixaDoGravador();
        const el = lugar.current;
        if (!c || !el) return undefined;
        lugares.push(el);
        el.appendChild(c);
        return () => {
            const i = lugares.lastIndexOf(el);
            if (i >= 0) lugares.splice(i, 1);
            const destino = lugares[lugares.length - 1] || guarda;
            if (destino && c.parentNode !== destino) destino.appendChild(c);
        };
    }, []);
    return <div ref={lugar} className="gravador-lugar" />;
}

// 🔴 Aviso em qualquer aba enquanto a mesa está sendo gravada (com a fila da transcrição).
export function IndicadorGravacao() {
    const gravacao = useStore(s => s.gravacaoMesa);
    const [agora, setAgora] = useState(() => Date.now());
    useEffect(() => {
        if (!gravacao) return undefined;
        const t = setInterval(() => setAgora(Date.now()), 1000);
        return () => clearInterval(t);
    }, [gravacao]);
    if (!gravacao) return null;
    return (
        <div className="indicador-gravacao" role="status" title="A mesa está sendo gravada neste computador (Comunicação > Gravador)">
            <span className="indicador-gravacao-ponto" aria-hidden="true" />
            REC {formatarDecorrido(agora - gravacao.inicio)}
            {gravacao.naFila > 0 && <span className="indicador-gravacao-fila"> · 📝 {gravacao.naFila}</span>}
        </div>
    );
}
