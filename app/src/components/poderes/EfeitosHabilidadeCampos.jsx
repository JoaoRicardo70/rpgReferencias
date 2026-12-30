import { IMUNIDADES_INVOCACAO } from '../../core/invocacao';
import React, { useState } from 'react';
import EditorBuffs from '../combos/EditorBuffs';
import EscalaCura from '../shared/EscalaCura';
import EspiritoInvocado from './EspiritoInvocado';
import TiposDanoSelecao from '../shared/TiposDanoSelecao';
import { ListaAplicaEstados } from '../shared/EstadosGolpeEditor';
import { DURACOES_SUPORTE, TIPOS_ESCUDO_SUPORTE, LIMITES_SUPORTE, ENERGIAS_REGENERAVEIS_SUPORTE, normalizarRestauraSuporte } from '../../core/suporte';
import { ROTULO_ENERGIA_SUPORTE } from '../../services/suporte';
import { ALVOS_HABILIDADE, LIMITE_ALVOS_HABILIDADE, LIMITE_DADOS_DANO, normalizarDados } from '../../core/habilidadesPoder';
import ArremessoTecnicaCampos from '../shared/ArremessoTecnicaCampos';

const CURA_VAZIA = { dadosQtd: 0, dadosFaces: 8, fixo: 0, percVida: 0 };
const ESCUDO_VAZIO = { valor: 0, percVida: 0, tipo: 'escudo' };
const RESTAURA_VAZIO = { dadosQtd: 0, dadosFaces: 8, fixo: 0, perc: 0, energias: ['mana', 'aura', 'chakra', 'corpo'] };

// Os campos de efeitos automáticos de uma Habilidade no formato do formulário.
export function efeitosParaFormulario(h) {
    const s = h.suporte || {};
    return {
        alvo: h.alvo || 'um', maxAlvos: h.maxAlvos || 3, suporteEmMim: !!h.suporteEmMim, empurrao: h.empurrao || '', arremesso: h.arremesso || null,
        dano: { valor: '', elemento: '', tiposDano: [], verdadeiro: false, proporcional: false, ...(h.dano || {}) },
        estados: h.estados || [],
        // 🚫 Anulação e 👥 invocação de cópias (core/anulacao.js, core/invocacao.js): null = não faz.
        anula: h.anula || null,
        invoca: h.invoca || null,
        suporte: { cura: { ...CURA_VAZIA, ...(s.cura || {}) }, escudo: { ...ESCUDO_VAZIO, ...(s.escudo || {}) }, restaura: { ...RESTAURA_VAZIO, ...(s.restaura || {}) }, buffs: s.buffs || [], duracaoModo: s.duracaoModo || 'turnos', duracao: s.duracao || 3 },
    };
}

// ⚙️ Editor dos efeitos automáticos (dentro do formulário da Habilidade).
// `comAnulaInvoca`: mostra Anular e Invocar (Habilidades de uso; a Expansão de Domínio não usa).
// `soEmQuemRecebe`: esconde a escolha de alvo, o empurrão e o "vão em mim" (aura por turno: quem recebe é quem está dentro).
export default function EfeitosHabilidadeCampos({ f, mudar, comAnulaInvoca = false, soEmQuemRecebe = false }) {
    const s = f.suporte;
    const configurado = !!(String(f.dano.valor).trim() || f.anula || f.invoca || f.empurrao || f.estados.length || s.buffs.length || s.cura.dadosQtd || s.cura.fixo || s.cura.percVida || s.escudo.valor || s.escudo.percVida || normalizarRestauraSuporte(s.restaura));
    const [aberto, setAberto] = useState(configurado);
    const dano = (patch) => mudar('dano', { ...f.dano, ...patch });
    const suporte = (patch) => mudar('suporte', { ...s, ...patch });
    const cura = (patch) => suporte({ cura: { ...s.cura, ...patch } });
    const restaura = (patch) => suporte({ restaura: { ...s.restaura, ...patch } });
    const escudo = (patch) => suporte({ escudo: { ...s.escudo, ...patch } });
    const numero = (rotulo, valor, onChange) => (
        <input className="input-neon hab-form-curto" type="number" min="0" aria-label={rotulo} value={valor} onChange={e => onChange(parseFloat(e.target.value) || 0)} />
    );

    return (
        <div className="hab-form-largo hab-efeitos">
            <button type="button" className="hab-efeitos-titulo" aria-expanded={aberto} onClick={() => setAberto(a => !a)}>{aberto ? '▼' : '▶'} ⚙️ Efeitos automáticos (dano, empurrão, estados, cura, energia, escudo, bônus){configurado ? ' ✔' : ''}</button>
            {aberto && (
                <div className="hab-efeitos-corpo">
                    {!soEmQuemRecebe && <div className="hab-efeitos-linha">
                        <label>Quem recebe
                            <select className="input-neon" value={f.alvo} onChange={e => mudar('alvo', e.target.value)}>
                                {ALVOS_HABILIDADE.map(a => <option key={a.id} value={a.id}>{a.rotulo}</option>)}
                            </select>
                        </label>
                        {f.alvo === 'varios' && <label>até {numero('Máximo de alvos', f.maxAlvos, v => mudar('maxAlvos', Math.min(LIMITE_ALVOS_HABILIDADE, v)))}</label>}
                    </div>}
                    <div className="hab-efeitos-linha">
                        <label>💥 Dano
                            <input className="input-neon" aria-label="Dano da Habilidade" placeholder="4d10+20 ou 300" value={f.dano.valor} onChange={e => dano({ valor: e.target.value })} />
                        </label>
                        <input className="input-neon" aria-label="Elemento do dano" placeholder="Elemento (opcional)" maxLength={30} value={f.dano.elemento} onChange={e => dano({ elemento: e.target.value })} />
                        <label><input type="checkbox" checked={!!f.dano.verdadeiro} onChange={e => dano({ verdadeiro: e.target.checked })} /> Dano Verdadeiro</label>
                        {!!normalizarDados(f.dano.valor, LIMITE_DADOS_DANO) && <label title="Desmarcado: o alvo sofre o número rolado. Marcado: cada ponto rolado vale uma fração da Vida máxima dele (o padrão é 0,5%). Serve para poucos dados, como 4d10."><input type="checkbox" checked={!!f.dano.proporcional} onChange={e => dano({ proporcional: e.target.checked })} /> 🎲 Proporcional à Vida do alvo</label>}
                    </div>
                    {!soEmQuemRecebe && <div className="hab-efeitos-linha">
                        <label title="Quantas casas o alvo é empurrado (ou puxado).">👊 Empurra / Puxa
                            <input className="input-neon hab-form-curto" type="number" min="0" max="30" aria-label="Empurrão em casas" placeholder="0" value={f.empurrao} onChange={e => mudar('empurrao', e.target.value)} /> casa(s)
                        </label>
                    </div>}
                    {!soEmQuemRecebe && Number(f.empurrao) > 0 && <ArremessoTecnicaCampos valor={f.arremesso} aoMudar={v => mudar('arremesso', v)} />}
                    {String(f.dano.valor).trim() !== '' && <TiposDanoSelecao valor={f.dano.tiposDano} aoMudar={tiposDano => dano({ tiposDano })} />}
                    <div>
                        <span className="hab-alvos-rotulo">🩸 Estados no alvo</span>
                        <ListaAplicaEstados semCritico lista={f.estados} onChange={estados => mudar('estados', estados)} />
                    </div>
                    {comAnulaInvoca && (
                        <div className="hab-efeitos-linha">
                            <span className="hab-alvos-rotulo" title="No Usar, quem usa escolhe o que negar no alvo; vale até o próximo turno dele.">🚫 Anula no alvo</span>
                            <label><input type="checkbox" checked={!!(f.anula && f.anula.habilidade)} onChange={e => mudar('anula', { ...(f.anula || {}), habilidade: e.target.checked })} /> uma habilidade</label>
                            <label><input type="checkbox" checked={!!(f.anula && f.anula.atributo)} onChange={e => mudar('anula', { ...(f.anula || {}), atributo: e.target.checked })} /> um atributo (fica só a base)</label>
                        </div>
                    )}
                    {comAnulaInvoca && (
                        <div className="hab-efeitos-linha">
                            <label title="Põe no Mapa, ao lado de quem usa, cópias dele ou um espírito com ficha própria; o alvo escolhido é o alvo deles.">
                                <input type="checkbox" checked={!!f.invoca} onChange={e => mudar('invoca', e.target.checked ? { quantidade: '1d4', nome: 'Sombra', imunidade: 'nenhuma' } : null)} /> 👥 Invoca
                            </label>
                            {f.invoca && (
                                <>
                                    <EspiritoInvocado invoca={f.invoca} onChange={v => mudar('invoca', v)} />
                                    {!f.invoca.quem && <input className="input-neon hab-form-curto" aria-label="Quantas cópias" placeholder="1d4 ou 3" value={f.invoca.quantidade} onChange={e => mudar('invoca', { ...f.invoca, quantidade: e.target.value })} />}
                                    <input className="input-neon" aria-label="Nome das cópias" placeholder="Sombra" maxLength={30} value={f.invoca.nome} onChange={e => mudar('invoca', { ...f.invoca, nome: e.target.value })} />
                                    <label><input type="checkbox" checked={!!f.invoca.invisivel} onChange={e => mudar('invoca', { ...f.invoca, invisivel: e.target.checked })} /> invisíveis</label>
                                    <select className="input-neon" aria-label="Imunidade das cópias" value={f.invoca.imunidade} onChange={e => mudar('invoca', { ...f.invoca, imunidade: e.target.value })}>
                                        {IMUNIDADES_INVOCACAO.map(i => <option key={i.id} value={i.id}>{i.rotulo}</option>)}
                                    </select>
                                </>
                            )}
                        </div>
                    )}
                    <div className="hab-efeitos-linha">
                        <label>❤️ Cura {numero('Quantidade de dados da cura', s.cura.dadosQtd, v => cura({ dadosQtd: v }))}d{numero('Faces dos dados da cura', s.cura.dadosFaces, v => cura({ dadosFaces: v }))}</label>
                        <label>+ {numero('Cura fixa', s.cura.fixo, v => cura({ fixo: v }))}</label>
                        <label>+ {numero('Cura em % da Vida', s.cura.percVida, v => cura({ percVida: v }))}% da Vida</label>
                    </div>
                    <EscalaCura escala={s.cura.escala} onChange={escala => cura({ escala })} />
                    <div className="hab-efeitos-linha" role="group" aria-label="Energia que devolve">
                        <label>🔋 Energia {numero('Quantidade de dados da energia', s.restaura.dadosQtd, v => restaura({ dadosQtd: v }))}d{numero('Faces dos dados da energia', s.restaura.dadosFaces, v => restaura({ dadosFaces: v }))}</label>
                        <label>+ {numero('Energia fixa', s.restaura.fixo, v => restaura({ fixo: v }))}</label>
                        <label>+ {numero('Energia em % do máximo', s.restaura.perc, v => restaura({ perc: v }))}% do máximo</label>
                        {ENERGIAS_REGENERAVEIS_SUPORTE.map(k => (
                            <label key={k}><input type="checkbox" checked={s.restaura.energias.includes(k)} aria-label={`Recupera ${ROTULO_ENERGIA_SUPORTE[k]}`}
                                onChange={e => restaura({ energias: e.target.checked ? [...s.restaura.energias, k] : s.restaura.energias.filter(x => x !== k) })} /> {ROTULO_ENERGIA_SUPORTE[k]}</label>
                        ))}
                    </div>
                    <div className="hab-efeitos-linha">
                        <label>🛡️ Escudo {numero('Escudo fixo', s.escudo.valor, v => escudo({ valor: v }))}</label>
                        <label>+ {numero('Escudo em % da Vida', s.escudo.percVida, v => escudo({ percVida: v }))}% da Vida</label>
                        <select className="input-neon" aria-label="Tipo do escudo" value={s.escudo.tipo} onChange={e => escudo({ tipo: e.target.value })}>
                            {TIPOS_ESCUDO_SUPORTE.map(t => <option key={t} value={t}>{t === 'vidaTemporaria' ? 'Vida temporária' : 'Escudo'}</option>)}
                        </select>
                    </div>
                    <EditorBuffs buffs={s.buffs} onChange={buffs => suporte({ buffs })} rotulo="Bônus (valor negativo = penalidade)" />
                    <div className="hab-efeitos-linha">
                        <label>Duração do bônus
                            <select className="input-neon" value={s.duracaoModo} onChange={e => suporte({ duracaoModo: e.target.value })}>
                                {DURACOES_SUPORTE.map(d => <option key={d.id} value={d.id}>{d.nome}</option>)}
                            </select>
                        </label>
                        {s.duracaoModo === 'turnos' && <label>por {numero('Duração em turnos', s.duracao, v => suporte({ duracao: Math.min(LIMITES_SUPORTE.duracaoMax, v) }))} turno(s)</label>}
                        {!soEmQuemRecebe && <label><input type="checkbox" checked={!!f.suporteEmMim} onChange={e => mudar('suporteEmMim', e.target.checked)} /> Cura, escudo e bônus vão em mim</label>}
                    </div>
                </div>
            )}
        </div>
    );
}
