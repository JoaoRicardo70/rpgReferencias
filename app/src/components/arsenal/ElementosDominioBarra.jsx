import React, { useCallback, useEffect, useState } from 'react';
import { useElementosForm, emogis, cores, NIVEIS_DOMINIO } from './ElementosFormContext';
import { faixaCustoDoElemento, textoFaixa } from '../../core/custoPadrao';
import { getNivelDominio, getNivelDominioSemEfeitos, getNivelDominioTreinado, pctDoNivelDominio, fatorCustoDominio } from '../../core/dominios';

// 🎚️ DOMÍNIO DO ELEMENTO (topo do capítulo, no estilo da barra da Força).
//   O Domínio continua em níveis na Hierarquia (página 3); aqui ele aparece como % (nível × 10).
//   Todas as magias do elemento seguem essa %: maestria = % do Domínio e custo × (1 − %), zero no Absoluto.
//   Só o Mestre ajusta (passos de 10%); o jogador só vê.
export default function ElementosDominioBarra() {
    const ctx = useElementosForm();
    const aplicarCustoPadraoFicha = ctx && ctx.aplicarCustoPadraoFicha;
    const [avisoPadrao, setAvisoPadrao] = useState('');
    const padronizar = useCallback(() => {
        if (typeof aplicarCustoPadraoFicha !== 'function') return;
        const n = aplicarCustoPadraoFicha();
        if (n === null) return; // o Mestre cancelou
        setAvisoPadrao(n ? `✅ ${n} técnica${n === 1 ? ' passou' : 's passaram'} para o custo padrão.` : 'Nada para mudar: tudo já está no padrão.');
    }, [aplicarCustoPadraoFicha]);
    const elemAtual = ctx && ctx.elemSelecionado;
    useEffect(() => { setAvisoPadrao(''); }, [elemAtual]);
    if (!ctx) return null;
    const { elemSelecionado, minhaFicha, isMestreElem, definirDominioElem, elementosInatos, magiasDoGrupo, custosForaDoPadrao } = ctx;
    if (!elemSelecionado) return null;
    const faixa = faixaCustoDoElemento(elemSelecionado);

    const nivel = getNivelDominio(minhaFicha, elemSelecionado);
    const treinado = getNivelDominioTreinado(minhaFicha, elemSelecionado);
    const semEfeitos = getNivelDominioSemEfeitos(minhaFicha, elemSelecionado);
    const pct = pctDoNivelDominio(nivel);
    const pctTreinado = pctDoNivelDominio(treinado);
    const info = NIVEIS_DOMINIO[nivel];
    const fator = fatorCustoDominio(nivel);
    const inato = (elementosInatos || []).includes(String(elemSelecionado).toLowerCase().trim());
    const qtd = (magiasDoGrupo || []).length;

    let textoCusto;
    if (inato) textoCusto = 'livres (elemento inato)';
    else if (fator === 0) textoCusto = 'sem custo (Domínio Absoluto)';
    else if (fator < 1) textoCusto = `${Math.round((1 - fator) * 100)}% mais baratas`;
    else textoCusto = 'com o custo cheio';

    return (
        // A cor de cada elemento é dado (cores[elemento]): entra como variável CSS.
        <section className="def-box combate-cartao dominio-elemento" aria-label={`Domínio de ${elemSelecionado}`} style={{ '--cor-elemento': cores[elemSelecionado] || 'currentColor' }}>
            <h3 className="combate-cartao-titulo">{emogis[elemSelecionado] || '\u2728'} Domínio de {elemSelecionado}</h3>
            <div className="forca-barra dominio-elemento-barra" role="meter" aria-label={`Domínio de ${elemSelecionado}`} aria-valuemin={0} aria-valuemax={100} aria-valuenow={pct}>
                <div className="forca-barra-cheio" style={{ width: `${pct}%` }} />
                <span className="forca-barra-texto">{pct}%{info ? ` · Nv. ${nivel} ${info.nome}` : ' · sem Domínio'}</span>
            </div>
            {info && <p className="combate-nota dominio-elemento-efeito">⚡ {info.desc}</p>}
            <p className="combate-nota">
                {qtd > 0 ? `As ${qtd} magia${qtd === 1 ? '' : 's'} de ${elemSelecionado} seguem esta %` : `As magias de ${elemSelecionado} seguem esta %`}: maestria {pct}% e {textoCusto}.
            </p>
            {faixa && <p className="combate-nota dominio-custo-padrao">💠 Custo padrão de {faixa.rotulo}: {textoFaixa(faixa)}{faixa.min === faixa.max ? '' : faixa.porCiclo ? ', pelo Ciclo' : ', pelo dano dos dados'} (antes do desconto do Domínio).</p>}
            {isMestreElem && (custosForaDoPadrao > 0 || avisoPadrao) && (
                <p className="combate-nota dominio-custo-padrao">
                    {custosForaDoPadrao > 0 && <button type="button" className="btn-neon btn-pequeno" onClick={padronizar}>♻️ Aplicar o custo padrão em {custosForaDoPadrao} técnica{custosForaDoPadrao === 1 ? '' : 's'} da ficha</button>}
                    {avisoPadrao && <span role="status"> {avisoPadrao}</span>}
                </p>
            )}
            {nivel > semEfeitos && <p className="combate-nota">🌪️ +{nivel - semEfeitos} Nv. pelos efeitos ligados agora (Formas, itens...).</p>}
            {semEfeitos > treinado && <p className="combate-nota">A Hierarquia garante pelo menos Nv. {semEfeitos} neste elemento (treinado: Nv. {treinado}).</p>}
            {isMestreElem ? (
                <label className="combate-mini-campo forca-ajuste dominio-elemento-ajuste">
                    <span>Domínio treinado (Mestre)</span>
                    <span className="forca-ajuste-linha">
                        <input type="range" min="0" max="100" step="10" value={pctTreinado} onChange={e => definirDominioElem(elemSelecionado, e.target.value)} aria-label={`Domínio de ${elemSelecionado} (%)`} />
                        <b>{pctTreinado}%</b>
                    </span>
                </label>
            ) : (
                <p className="combate-nota">Só o Mestre ajusta o Domínio.</p>
            )}
        </section>
    );
}
