import React from 'react';

// 📖 Os capítulos (Classificação, Relicário) em abas à vista, um clique cada, no lugar de folhear (em qualquer estilo).
// A aba ativa já diz em qual capítulo você está (sem repetir o título embaixo).
export default function AbasCapitulos({ capitulos, abaAtual, onEscolher, rotulo }) {
    const atual = capitulos.find(c => c.id === abaAtual) || capitulos[0];
    return (
        <div className="grim-capitulos">
            <div className="grim-capitulos-abas" role="group" aria-label={rotulo}>
                {capitulos.map(c => (
                    <button key={c.id} type="button" data-capitulo={c.id} aria-pressed={c.id === atual.id}
                        className={`grim-capitulo-aba${c.id === atual.id ? ' ativa' : ''}`} onClick={() => onEscolher(c.id)}>
                        <span aria-hidden="true">{c.icon}</span> {c.label}
                    </button>
                ))}
            </div>
        </div>
    );
}
