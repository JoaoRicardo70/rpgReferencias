import React from 'react';

// 📖 Estilo Grimório: os capítulos (Classificação, Relicário) viram abas à vista, um clique cada, no lugar de folhear.
export default function AbasCapitulos({ capitulos, abaAtual, onEscolher, rotulo }) {
    const atual = capitulos.find(c => c.id === abaAtual) || capitulos[0];
    const indice = Math.max(0, capitulos.indexOf(atual));
    return (
        <div className="grim-capitulos">
            <div className="grim-capitulos-abas" role="group" aria-label={rotulo}>
                {capitulos.map(c => (
                    <button key={c.id} type="button" aria-pressed={c.id === atual.id}
                        className={`grim-capitulo-aba${c.id === atual.id ? ' ativa' : ''}`} onClick={() => onEscolher(c.id)}>
                        <span aria-hidden="true">{c.icon}</span> {c.label}
                    </button>
                ))}
            </div>
            <div className="grim-capitulo-cabeca">
                <span className="grim-capitulo-numero">Capítulo {indice + 1}</span>
                <h2 className="grim-capitulo-titulo">{atual.label}</h2>
            </div>
        </div>
    );
}
