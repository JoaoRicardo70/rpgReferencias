import React from 'react';
import { MOLDURAS_DO_SITE } from '../../core/classIcons';
import {
    ENERGIAS_GRIMORIO, METAIS_CARTA, VITAIS_COLORIVEIS, normalizarCarta, cartaPersonalizada, calcularCoresCarta, corDaBarra
} from '../../core/aparenciaGrimorio';

const BASE_SITE = (import.meta.env && import.meta.env.BASE_URL) || '/';
const PASTA_CAMADAS = `${BASE_SITE}molduras-camadas/carta-prata/`;
export const URL_CARTA_PRATA = (MOLDURAS_DO_SITE.find(m => m.id === 'carta-prata') || {}).url || '';

export function ehMolduraCarta(url) {
    return !!url && !!URL_CARTA_PRATA && url === URL_CARTA_PRATA;
}

// 🃏 Camadas que repintam a moldura "Carta (prata)" por cima da imagem original: painéis (cor da moldura), metal e
// estrelas, cada um recortado pelo próprio formato e pintado em "luz dura" sobre o relevo em cinza; as letras ATK/HP
// voltam por cima com a cor original. Sem personalização, não desenha nada (a moldura fica como veio).
export function CamadasCarta({ carta }) {
    if (!cartaPersonalizada(carta)) return null;
    const cores = calcularCoresCarta(carta);
    return (
        <>
            {cores.tingirPainel && (
                <div className="carta-camada carta-camada-painel" aria-hidden="true">
                    <div className="carta-camada-cor" style={{ background: cores.corPainel }} />
                    <img className="carta-camada-relevo" src={`${PASTA_CAMADAS}painel.webp`} alt="" />
                </div>
            )}
            <div className="carta-camada carta-camada-metal" aria-hidden="true">
                <div className="carta-camada-cor" style={{ background: cores.metalBase }} />
                <img className="carta-camada-relevo" src={`${PASTA_CAMADAS}metal.webp`} alt="" />
                <div className="carta-camada-brilho" style={{ background: cores.metalBrilho }} />
            </div>
            <div className="carta-camada carta-camada-estrelas" aria-hidden="true">
                <div className="carta-camada-cor" style={{ background: cores.corEstrela }} />
                <img className="carta-camada-relevo" src={`${PASTA_CAMADAS}estrelas.webp`} alt="" />
            </div>
            <img className="carta-camada-letras" src={`${PASTA_CAMADAS}letras.webp`} alt="" aria-hidden="true" />
        </>
    );
}

function BotaoOpcao({ ativo, onClick, children, amostra }) {
    return (
        <button type="button" className={`carta-opcao${ativo ? ' ativa' : ''}`} aria-pressed={ativo} onClick={onClick}>
            {amostra && <span className="carta-opcao-amostra" style={{ background: amostra }} aria-hidden="true" />}
            {children}
        </button>
    );
}

// 🎨 Cores da carta (Estilo da ficha). Salvas na ficha: todo mundo na mesa vê.
export function EditorCoresCarta({ carta, onChange }) {
    const c = normalizarCarta(carta);
    const cores = calcularCoresCarta(c);
    const mudar = (campos) => onChange({ ...c, ...campos });
    return (
        <div className="carta-editor" role="group" aria-label="Cores da carta">
            <div className="carta-editor-titulo">🃏 Cores da carta</div>

            <div className="carta-editor-rotulo">Moldura</div>
            <div className="carta-editor-linha">
                <BotaoOpcao ativo={c.moldura === 'classica'} onClick={() => mudar({ moldura: 'classica' })}>Clássica</BotaoOpcao>
                <BotaoOpcao ativo={c.moldura === 'propria'} amostra={c.corPropria} onClick={() => mudar({ moldura: 'propria' })}>Cor própria</BotaoOpcao>
            </div>
            <div className="carta-editor-paleta">
                {ENERGIAS_GRIMORIO.map(e => (
                    <button key={e.cor} type="button" title={e.nome} aria-label={`Moldura ${e.nome}`}
                        aria-pressed={c.moldura === 'propria' && c.corPropria.toLowerCase() === e.cor.toLowerCase()}
                        className="carta-editor-cor" style={{ background: e.cor }} onClick={() => mudar({ moldura: 'propria', corPropria: e.cor })} />
                ))}
                <label className="carta-editor-cor carta-editor-livre" title="Cor livre da moldura">+
                    <input type="color" value={c.corPropria} onChange={ev => mudar({ moldura: 'propria', corPropria: ev.target.value })} aria-label="Cor livre da moldura" />
                </label>
            </div>

            <div className="carta-editor-rotulo">Metal{cores.metalAjustado ? ' · clareado para aparecer' : ''}</div>
            <div className="carta-editor-linha">
                {METAIS_CARTA.map(m => (
                    <BotaoOpcao key={m.id} ativo={c.metal === m.id} amostra={`linear-gradient(135deg, ${m.tons[3]}, ${m.tons[1]})`} onClick={() => mudar({ metal: m.id })}>{m.nome}</BotaoOpcao>
                ))}
                <label className={`carta-opcao carta-opcao-livre${c.metal === 'livre' ? ' ativa' : ''}`} title="Cor livre do metal">
                    <span className="carta-opcao-amostra" style={{ background: c.metalLivre }} aria-hidden="true" />Livre
                    <input type="color" value={c.metalLivre} onChange={ev => mudar({ metal: 'livre', metalLivre: ev.target.value })} aria-label="Cor livre do metal" />
                </label>
            </div>

            <div className="carta-editor-rotulo">Estrelas{cores.estrelaAjustada ? ' · clareadas para aparecer' : ''}</div>
            <div className="carta-editor-linha">
                <BotaoOpcao ativo={c.estrelas === 'metal'} amostra={cores.metalClaro} onClick={() => mudar({ estrelas: 'metal' })}>Metal</BotaoOpcao>
                <BotaoOpcao ativo={c.estrelas === 'brancas'} amostra="#F4F5F7" onClick={() => mudar({ estrelas: 'brancas' })}>Brancas</BotaoOpcao>
                <label className={`carta-opcao carta-opcao-livre${c.estrelas === 'propria' ? ' ativa' : ''}`} title="Cor livre das estrelas">
                    <span className="carta-opcao-amostra" style={{ background: c.estrelaLivre }} aria-hidden="true" />Cor
                    <input type="color" value={c.estrelaLivre} onChange={ev => mudar({ estrelas: 'propria', estrelaLivre: ev.target.value })} aria-label="Cor livre das estrelas" />
                </label>
            </div>
        </div>
    );
}

// 🎨 Cores das barras de Vida, Mana, Aura, Chakra e Corpo (salvas na ficha).
export function EditorCoresBarras({ coresBarras, onChange }) {
    return (
        <div className="carta-editor" role="group" aria-label="Cores das barras">
            <div className="carta-editor-titulo">📊 Cores das barras</div>
            <div className="barras-editor">
                {VITAIS_COLORIVEIS.map(v => {
                    const cor = corDaBarra(coresBarras, v.id);
                    return (
                        <label key={v.id} className="barras-editor-item" title={`Cor da barra de ${v.nome}`}>
                            <span className="barras-editor-amostra" style={{ background: cor }}>
                                <input type="color" value={cor} onChange={ev => onChange({ ...(coresBarras || {}), [v.id]: ev.target.value })} aria-label={`Cor da barra de ${v.nome}`} />
                            </span>
                            {v.nome}
                        </label>
                    );
                })}
            </div>
            <button type="button" className="carta-editor-restaurar" onClick={() => onChange({})}>Voltar às cores originais</button>
        </div>
    );
}
