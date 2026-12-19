import React, { useEffect } from 'react';
import { secoesDaAjuda } from '../../core/ajuda3D';

// ❔ O cartão com os controles do 3D (core/ajuda3D.js tem o texto). Fica num canto do tabuleiro sem travar nada (dá
// para ir testando os controles com ele aberto); "Entendi" ou Esc fecha.
export default function AjudaControles3D({ aberta, aoFechar, temPersonagem }) {
    useEffect(() => {
        if (!aberta) return undefined;
        // Esc fecha só se ninguém já tratou (hotbar, gavetas...), fora de campos de texto e sem o mouse travado (aí o Esc é
        // do navegador, para soltar o mouse). Não bloqueia o Esc dos outros (sem preventDefault).
        const aoApertar = (e) => {
            if (e.code !== 'Escape' || e.defaultPrevented || e.repeat) return;
            const tag = e.target && e.target.tagName ? String(e.target.tagName).toUpperCase() : '';
            if (tag === 'INPUT' || tag === 'TEXTAREA' || tag === 'SELECT' || e.target?.isContentEditable) return;
            if (typeof document !== 'undefined' && document.pointerLockElement) return;
            aoFechar();
        };
        window.addEventListener('keydown', aoApertar);
        return () => window.removeEventListener('keydown', aoApertar);
    }, [aberta, aoFechar]);
    if (!aberta) return null;
    return (
        <div className="ajuda3d-canto">
            <section className="ajuda3d-cartao" role="region" aria-live="polite" aria-labelledby="ajuda3d-titulo">
                <h3 id="ajuda3d-titulo">Controles do mapa 3D</h3>
                {secoesDaAjuda({ temPersonagem }).map(s => (
                    <div key={s.titulo} className="ajuda3d-secao">
                        <h4>{s.titulo}</h4>
                        <ul>
                            {s.itens.map(item => (
                                <li key={item.teclas.join('+') + item.texto}>
                                    <span className="ajuda3d-teclas">{item.teclas.map(t => <kbd key={t}>{t}</kbd>)}</span>
                                    <span>{item.texto}</span>
                                </li>
                            ))}
                        </ul>
                    </div>
                ))}
                <div className="ajuda3d-rodape">
                    <span>O botão ❔ no canto abre isto de novo.</span>
                    <button type="button" className="btn-neon ajuda3d-ok" onClick={aoFechar}>Entendi</button>
                </div>
            </section>
        </div>
    );
}
