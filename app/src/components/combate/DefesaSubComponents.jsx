import React from 'react';
import { useDefesaForm, ATACANTE_AUTO, ATACANTE_NENHUM } from './DefesaFormContext';
import DisputaPoderResumo from './DisputaPoderResumo';
import TiposDanoSelecao from '../shared/TiposDanoSelecao';
import { useNomeNaTela } from '../shared/useCegueira';
import { rotuloElemento } from '../../core/vantagemElemental';
import { nomesDasEnergias } from '../../core/vantagemEnergia';
import SeletorElemento from '../shared/SeletorElemento';

const FALLBACK = <div className="combate-vazio">Defesa provider não encontrado</div>;

export function DefesaSofrerDanoBox() {
    const ctx = useDefesaForm();
    const nomeNaTela = useNomeNaTela();
    if (!ctx) return FALLBACK;

    const { elementoInc, setElementoInc, danoRecebidoInc, setDanoRecebidoInc, sofrerDanoBruto, elementosDinamicos, elementosEmMim, energiasEmMim, atacanteInc, setAtacanteInc, opcoesAtacante, ultimoGolpeRecebido, disputaDefesa, danoDeDado, setDanoDeDado, danoVerdadeiro, setDanoVerdadeiro, tiposDanoInc, setTiposDanoInc, reflexoEscolhido, setReflexoEscolhido, reflexosUsaveis, minhaFicha } = ctx;

    return (
        <section className="def-box combate-cartao combate-cartao--perigo fade-in">
            <h3 className="combate-cartao-titulo">🩸 Sofrer Dano (Redução de HP)</h3>
            <p className="combate-nota">Se falhou na esquiva/bloqueio, digite o dano que o inimigo mandou e selecione o elemento do ataque. O sistema calculará as suas vulnerabilidades automaticamente!</p>

            {/* ⚖️ Disputa de Poder: o Poder de quem golpeou contra o seu ajusta o dano recebido */}
            <div className="disputa-atacante">
                <label htmlFor="defesa-atacante">Quem atacou?</label>
                <select id="defesa-atacante" className="input-neon" value={atacanteInc} onChange={e => setAtacanteInc(e.target.value)}>
                    <option value={ATACANTE_AUTO}>{ultimoGolpeRecebido ? `Último ataque: ${nomeNaTela(ultimoGolpeRecebido.nome)}` : 'Último ataque (nenhum no feed)'}</option>
                    {opcoesAtacante.map(o => <option key={o.valor} value={o.valor}>🧑 {nomeNaTela(o.nome)}</option>)}
                    <option value={ATACANTE_NENHUM}>Sem Disputa de Poder (x1)</option>
                </select>
            </div>
            {disputaDefesa.disputa && (
                <DisputaPoderResumo disputa={disputaDefesa.disputa} nomeAtacante={nomeNaTela(disputaDefesa.nomeAtacante)} nomeDefensor="Você" />
            )}

            <SeletorElemento elementos={elementosDinamicos} valor={elementoInc} aoEscolher={setElementoInc} ficha={minhaFicha} rotulo="Elemento recebido" variante="defesa" idBase="defesa-elemento" />
            {Array.isArray(elementosEmMim) && elementosEmMim.length > 0 && (
                <p className="combate-nota">🌊 Concentrado {elementosEmMim.some(c => c.onde === 'si') ? 'em você' : 'à sua volta'}: {elementosEmMim.map(c => `${rotuloElemento(c.elemento)} (${c.onde === 'volta' ? `em volta, ${c.fonte}` : c.fonte})`).join(', ')}. Elementos fortes contra ele causam mais dano; os fracos, menos.</p>
            )}
            {Array.isArray(energiasEmMim) && energiasEmMim.length > 0 && (
                <p className="combate-nota">🔋 Energia em uso: {nomesDasEnergias(energiasEmMim)} (a do Escudo declarado ou, sem ele, a dos Poderes ligados). Aura vence Mana, Mana vence Chakra e Chakra vence Aura.</p>
            )}

            {/* 💀 Dano Verdadeiro: ignora Reduções, Resistências, Imunidades e Domínio (core/reducaoDano.js) */}
            <label className="dano-de-dado-check dano-verdadeiro-check" title="Dano Verdadeiro ignora QUAISQUER resistências e imunidades do alvo.">
                <input type="checkbox" checked={!!danoVerdadeiro} onChange={e => setDanoVerdadeiro(e.target.checked)} /> 💀 Dano Verdadeiro (ignora resistências e imunidades)
            </label>
            {/* 🗡️ Vem preenchido com os Tipos do golpe do Feed */}
            {setTiposDanoInc && <TiposDanoSelecao valor={tiposDanoInc ?? (ultimoGolpeRecebido && (atacanteInc === ATACANTE_AUTO || atacanteInc === `p:${ultimoGolpeRecebido.nome}`) ? ultimoGolpeRecebido.tiposDano : [])} aoMudar={setTiposDanoInc} rotulo="Tipo de Dano recebido" />}
            {/* 🎲 Dano de dado é proporcional à Vida de quem recebe (core/danoProporcional.js) */}
            <label className="dano-de-dado-check" title="Marcado: o número do dado pesa na sua Vida máxima (1 ponto = 0,5% da Vida, valor ajustável pelo Mestre). Desmarque se o dano é um valor fixo.">
                <input type="checkbox" checked={danoDeDado} onChange={e => setDanoDeDado(e.target.checked)} /> 🎲 É só o número de dados puros, da fórmula livre (proporcional à minha Vida)
            </label>
            {Array.isArray(reflexosUsaveis) && reflexosUsaveis.length > 0 && (
                <label className="reflexo-escolha" title="Devolve o ataque que você vai receber (Poder Ativo ou Técnica Equipada com Reflexo).">
                    ↩️ Reflexo neste Dano:{' '}
                    <select className="input-neon" aria-label="Reflexo neste Dano" value={reflexoEscolhido} onChange={e => setReflexoEscolhido(e.target.value)}>
                        <option value="">Nenhum</option>
                        {reflexosUsaveis.map(r => <option key={`${r.origem}:${r.id}`} value={`${r.origem}:${r.id}`}>{r.nome}</option>)}
                    </select>
                </label>
            )}
            <div className="combate-linha defesa-subtrair">
                <input
                    className="input-neon defesa-dano-input"
                    type="number"
                    placeholder="Valor do Dano Bruto (Ex: 25000)"
                    aria-label="Valor do Dano Bruto"
                    value={danoRecebidoInc}
                    onChange={e => setDanoRecebidoInc(e.target.value)}
                />
                <button type="button" className="btn-neon btn-red combate-btn-principal" onClick={sofrerDanoBruto}>
                    SUBTRAIR HP
                </button>
            </div>
        </section>
    );
}

// 🛡️ Esquiva e Bloqueio têm a mesma forma: CA no cabeçalho, 4 campos numa linha e o botão de declarar.
function ReacaoDefesa({ titulo, classe, ca, texto, campos, rotuloBotao, classeBotao, declarar }) {
    return (
        <section className={`def-box combate-cartao defesa-reacao ${classe}`}>
            <div className="combate-cartao-cabeca">
                <h3 className="combate-cartao-titulo">{titulo}</h3>
                <span className="defesa-ca">CA: {ca}</span>
            </div>
            <p className="combate-nota">{texto}</p>
            <div className="defesa-campos">
                {campos.map(c => (
                    <label key={c.rotulo} className="combate-mini-campo">
                        <span>{c.rotulo}</span>
                        <input className="input-neon" type="number" min={c.min} step={c.step} value={c.valor} onChange={e => c.mudar(e.target.value)} title={c.title} />
                    </label>
                ))}
            </div>
            <button type="button" className={`btn-neon defesa-declarar ${classeBotao || ''}`} onClick={declarar}>{rotuloBotao}</button>
        </section>
    );
}

export function DefesaEvasaoBox() {
    const ctx = useDefesaForm();
    if (!ctx) return FALLBACK;
    const { evaDados, setEvaDados, evaFaces, setEvaFaces, evaProf, setEvaProf, evaBonus, setEvaBonus, caEvasiva, declararEvasiva } = ctx;
    return (
        <ReacaoDefesa
            titulo="Esquiva Acrobática" classe="defesa-reacao--esquiva" ca={caEvasiva}
            texto="Pode rolar dados caso use uma Reação para se esquivar ativamente."
            campos={[
                { rotulo: 'Dados (+)', min: '0', valor: evaDados, mudar: setEvaDados, title: 'Se 0, apenas a CA base é enviada' },
                { rotulo: 'Faces (d)', min: '1', valor: evaFaces, mudar: setEvaFaces },
                { rotulo: 'Proficiência', valor: evaProf, mudar: setEvaProf },
                { rotulo: 'Bónus Fixo', valor: evaBonus, mudar: setEvaBonus },
            ]}
            rotuloBotao="DECLARAR ESQUIVA" classeBotao="btn-blue" declarar={declararEvasiva}
        />
    );
}

export function DefesaResistenciaBox() {
    const ctx = useDefesaForm();
    if (!ctx) return FALLBACK;
    const { resDados, setResDados, resFaces, setResFaces, resProf, setResProf, resBonus, setResBonus, caResistencia, declararResistencia } = ctx;
    return (
        <ReacaoDefesa
            titulo="Bloqueio Bruto" classe="defesa-reacao--bloqueio" ca={caResistencia}
            texto="Pode rolar dados caso use uma Reação para tentar parar o golpe."
            campos={[
                { rotulo: 'Dados (+)', min: '0', valor: resDados, mudar: setResDados, title: 'Se 0, apenas a CA base é enviada' },
                { rotulo: 'Faces (d)', min: '1', valor: resFaces, mudar: setResFaces },
                { rotulo: 'Proficiência', valor: resProf, mudar: setResProf },
                { rotulo: 'Bónus Fixo', valor: resBonus, mudar: setResBonus },
            ]}
            rotuloBotao="DECLARAR BLOQUEIO" declarar={declararResistencia}
        />
    );
}

export function DefesaEscudoBox() {
    const ctx = useDefesaForm();
    if (!ctx) return FALLBACK;
    const { redEnergia, setRedEnergia, redPerc, setRedPerc, redMult, setRedMult, declararReducao } = ctx;
    return (
        <section className="def-box combate-cartao defesa-reacao defesa-reacao--escudo">
            <h3 className="combate-cartao-titulo">Escudo de Energia (Redução)</h3>
            <div className="defesa-campos">
                <label className="combate-mini-campo">
                    <span>Energia</span>
                    <select className="input-neon" value={redEnergia} onChange={e => setRedEnergia(e.target.value)}>
                        <option value="mana">Mana</option>
                        <option value="aura">Aura</option>
                        <option value="chakra">Chakra</option>
                        <option value="corpo">Corpo</option>
                        <option value="poder">PODER TOTAL</option>
                    </select>
                </label>
                <label className="combate-mini-campo">
                    <span>% Dreno</span>
                    <input className="input-neon" type="number" value={redPerc} onChange={e => setRedPerc(e.target.value)} />
                </label>
                <label className="combate-mini-campo">
                    <span>Multiplicador</span>
                    <input className="input-neon" type="number" step="0.01" value={redMult} onChange={e => setRedMult(e.target.value)} />
                </label>
            </div>
            <button type="button" className="btn-neon defesa-declarar defesa-declarar--escudo" onClick={declararReducao}>ATIVAR ESCUDO</button>
        </section>
    );
}
