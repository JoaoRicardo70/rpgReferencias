import React from 'react';

// 📋 Ficha técnica de um cartão (Poder, Técnica, Item): blocos curtos (Dano, Custo, Alcance…), efeitos como etiquetas
// e a regra especial no fim. Os dados vêm prontos de core/fichaTecnica.js. Feito para o que a Sexta-Feira cria (muitos
// campos) ficar legível de relance, sem uma linha gigante de "Mecânica: x | y | z".
export default function FichaTecnica({ blocos = [], efeitos = [], passivos = [], estados = [], regra = '', vazio = 'Sem bônus matemático.' }) {
    const semEfeitos = !efeitos.length && !passivos.length;
    return (
        <div className="ficha-tecnica">
            {blocos.length > 0 && (
                <dl className="ficha-tecnica-blocos">
                    {blocos.map(b => (
                        <div key={b.rotulo} className="ficha-tecnica-bloco" title={b.dica}>
                            <dt>{b.rotulo}</dt>
                            <dd>{b.valor}</dd>
                        </div>
                    ))}
                </dl>
            )}
            <div className="ficha-tecnica-efeitos">
                <strong className="ficha-tecnica-rotulo">Mecânica:</strong>
                {semEfeitos && <span className="ficha-tecnica-vazio">{vazio}</span>}
                {efeitos.map((t, i) => <span key={`a${i}`} className="ficha-tecnica-etiqueta">{t}</span>)}
                {passivos.map((t, i) => <span key={`p${i}`} className="ficha-tecnica-etiqueta passivo" title="Passivo: vale sempre">🛡️ {t}</span>)}
            </div>
            {estados.length > 0 && (
                <div className="ficha-tecnica-efeitos">
                    <strong className="ficha-tecnica-rotulo">Aplica:</strong>
                    {estados.map((t, i) => <span key={`e${i}`} className="ficha-tecnica-etiqueta estado">{t}</span>)}
                </div>
            )}
            {regra && (
                <p className="ficha-tecnica-regra"><strong>📝 Regra especial:</strong> {regra}</p>
            )}
        </div>
    );
}
