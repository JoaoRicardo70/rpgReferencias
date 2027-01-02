import MarcasEditor from '../shared/MarcasEditor';
import SemDefesaCampos from '../shared/SemDefesaCampos';
import React from 'react';
import { ehDestaque, rolarAteODestaque } from '../../core/destaqueSexta';
import RascunhoSexta from '../ia/RascunhoSexta';
import DescricoesAtaqueEditor from '../shared/DescricoesAtaqueEditor';
import TiposDanoEditor from '../shared/TiposDanoEditor';
import EstadosGolpeEditor from '../shared/EstadosGolpeEditor';
import SuporteEditor from '../shared/SuporteEditor';
import ToggleEfeitosAtivos from './ToggleEfeitosAtivos';
import { useArsenalForm, RARIDADES, BONUS_OPTIONS } from './ArsenalFormContext';
import useStore from '../../stores/useStore';
import FichaTecnica from '../shared/FichaTecnica';
import FormularioRecolhivel from '../shared/FormularioRecolhivel';
import { blocosDoItem, etiquetasDeEstados } from '../../core/fichaTecnica';
import { resumirEfeitoParaCartao } from '../../core/efeitoResumo';
import { tiposArmaDaMesa } from '../../core/requisitosHabilidade';
import { ATRIBUTOS_AGRUPADOS_ITEM_SEM_ESTADO, getPropriedadesDoAtributo, ajustarPropriedade, rotuloPropriedade } from '../../core/efeitos-constants';
import ValorDoEfeito from '../shared/ValorDoEfeito';
import FormasEditor from '../shared/FormasEditor';
import AlvoDaReducao from '../shared/AlvoDaReducao';
import DurabilidadeItem from './DurabilidadeItem';
import { textoDadoPadrao } from '../../core/danoRaridade';
import { textoContraDoEfeito } from '../../core/alvoDano';
import { afetaPoderCalculado, normalizarAcaoEquipar, ACOES_EQUIPAR_ITEM } from '../../core/acaoPoder';

const FALLBACK = <div style={{ color: 'var(--txt-mudo)', padding: 10 }}>Arsenal provider não encontrado</div>;

export function ArsenalFormTitle() {
    const ctx = useArsenalForm();
    if (!ctx) return FALLBACK;
    const { itemEditandoId, nomeItem } = ctx;

    return (
        <h3 style={{ color: 'var(--txt-ouro)', marginBottom: 10 }} id="titulo-item-form">
            {itemEditandoId ? `Editando: ${nomeItem}` : 'Forjar Novo Equipamento'}
        </h3>
    );
}

export function ArsenalNomeInput() {
    const ctx = useArsenalForm();
    if (!ctx) return FALLBACK;
    const { nomeItem, setNomeItem } = ctx;

    return (
        <input className="input-neon" type="text" placeholder="Nome do Equipamento" value={nomeItem} onChange={e => setNomeItem(e.target.value)} />
    );
}

export function ArsenalTipoSelect() {
    const ctx = useArsenalForm();
    if (!ctx) return FALLBACK;
    const { tipoItem, setTipoItem } = ctx;

    return (
        <div>
            <label style={{ color: 'var(--txt-suave)', fontSize: '0.85em' }}>Tipo</label>
            <select className="input-neon" value={tipoItem} onChange={e => setTipoItem(e.target.value)}>
                <option value="arma">Arma</option>
                <option value="armadura">Armadura</option>
                <option value="artefato">Artefato</option>
            </select>
        </div>
    );
}

export function ArsenalArmaSelect() {
    const ctx = useArsenalForm();
    // Lista fixa + tipos que o Mestre criou na mesa (core/requisitosHabilidade.js); um valor antigo fora da lista continua aparecendo.
    const cenario = useStore(s => s.cenario);
    if (!ctx) return FALLBACK;
    const { tipoItem, armaTipo, setArmaTipo } = ctx;

    if (tipoItem !== 'arma') return null;
    const tipos = tiposArmaDaMesa(cenario, armaTipo);

    return (
        <div>
            <label style={{ color: 'var(--txt-suave)', fontSize: '0.85em' }}>Arma</label>
            <select className="input-neon" value={armaTipo} onChange={e => setArmaTipo(e.target.value)}>
                {tipos.map(a => <option key={a.id} value={a.id}>{a.rotulo}</option>)}
            </select>
        </div>
    );
}

export function ArsenalRaridadeSelect() {
    const ctx = useArsenalForm();
    if (!ctx) return FALLBACK;
    const { raridade, setRaridade } = ctx;

    return (
        <div>
            <label style={{ color: 'var(--txt-suave)', fontSize: '0.85em' }}>Raridade</label>
            <select className="input-neon" value={raridade} onChange={e => setRaridade(e.target.value)}>
                {RARIDADES.map(r => <option key={r} value={r}>{r.charAt(0).toUpperCase() + r.slice(1)}</option>)}
            </select>
        </div>
    );
}

export function ArsenalBonusSelect() {
    const ctx = useArsenalForm();
    if (!ctx) return FALLBACK;
    const { bonusTipo, setBonusTipo, bonusValor, setBonusValor } = ctx;

    return (
        <>
            <div>
                <label style={{ color: 'var(--txt-suave)', fontSize: '0.85em' }}>Bonus</label>
                <select className="input-neon" value={bonusTipo} onChange={e => setBonusTipo(e.target.value)}>
                    {BONUS_OPTIONS.map(b => <option key={b.value} value={b.value}>{b.label}</option>)}
                </select>
            </div>
            <div>
                <label style={{ color: 'var(--txt-suave)', fontSize: '0.85em' }}>Valor</label>
                <input className="input-neon" type="text" value={bonusValor} onChange={e => setBonusValor(e.target.value)} />
            </div>
        </>
    );
}

export function ArsenalDadosDano() {
    const ctx = useArsenalForm();
    if (!ctx) return FALLBACK;
    const { tipoItem, armaDadosQtd, setArmaDadosQtd, armaDadosFaces, setArmaDadosFaces, armaAlcance, setArmaAlcance, semDefesaItem, setSemDefesaItem, raridade, usarDadoPadrao } = ctx;

    if (tipoItem !== 'arma') return null;

    return (
        <>
            <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr 1fr', gap: 10, marginTop: 10 }}>
                <div>
                    <label style={{ color: 'var(--txt-suave)', fontSize: '0.85em' }}>Dados de Dano (qtd)</label>
                    <input className="input-neon" type="number" min="1" value={armaDadosQtd} onChange={e => setArmaDadosQtd(e.target.value)} />
                </div>
                <div>
                    <label style={{ color: 'var(--txt-suave)', fontSize: '0.85em' }}>Faces (d)</label>
                    <input className="input-neon" type="number" min="1" value={armaDadosFaces} onChange={e => setArmaDadosFaces(e.target.value)} />
                </div>
                <div>
                    <label style={{ color: 'var(--txt-teal)', fontSize: '0.85em', fontWeight: 'bold' }}>Alcance (Quadrados)</label>
                    <input className="input-neon" type="number" min="1" step="0.5" value={armaAlcance} onChange={e => setArmaAlcance(e.target.value)} style={{ borderColor: '#00ffcc', color: 'var(--txt-teal)' }} />
                </div>
            </div>
            <p style={{ color: 'var(--txt-verde)', fontSize: '0.85em', margin: '5px 0 0' }}>Dano da Arma: {armaDadosQtd}d{armaDadosFaces}</p>
            {usarDadoPadrao && textoDadoPadrao(raridade) !== `${armaDadosQtd}d${armaDadosFaces}` && (
                <button type="button" className="registro-botao" onClick={usarDadoPadrao}>Usar o padrão da raridade ({textoDadoPadrao(raridade)})</button>
            )}
            {setSemDefesaItem && <SemDefesaCampos valor={semDefesaItem} onChange={setSemDefesaItem} titulo="Defesa do alvo" />}
        </>
    );
}

export function ArsenalEfeitosAtivos() {
    const ctx = useArsenalForm();
    if (!ctx) return FALLBACK;
    const { nomeEfeito, setNomeEfeito, novoAtr, setNovoAtr, novoProp, setNovoProp, novoVal, setNovoVal, novoEscopo, setNovoEscopo, efeitosTempArsenal, addEfeitoTemp, removerEfeitoTemp, editarEfeitoTemp } = ctx;

    return (
        <>
            <h4 style={{ color: 'var(--txt-ciano)', marginTop: 15, marginBottom: 4, fontSize: '0.95em' }}>Efeitos Ativos</h4>
            <p style={{ color: 'var(--txt-mudo)', fontSize: '0.8em', margin: '0 0 6px' }}>Só valem com o toggle "Efeitos ativos" ligado no item equipado.</p>
            <input className="input-neon" type="text" placeholder="Nome do Efeito" value={nomeEfeito} onChange={e => setNomeEfeito(e.target.value)} style={{ marginTop: 10 }} />
            <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr 1fr auto', gap: 8, marginTop: 5 }}>
                <select className="input-neon" value={novoAtr} onChange={e => { setNovoAtr(e.target.value); setNovoProp(ajustarPropriedade(e.target.value, novoProp)); }}>
                    {ATRIBUTOS_AGRUPADOS_ITEM_SEM_ESTADO.map(grupo => (
                        <optgroup key={grupo.label} label={grupo.label} style={{ background: 'var(--fundo-select)', color: 'var(--txt-ciano)' }}>
                            {grupo.options.map(a => <option key={a} value={a}>{a.replace(/_/g, ' ').toUpperCase()}</option>)}
                        </optgroup>
                    ))}
                </select>
                <select className="input-neon" value={novoProp} onChange={e => setNovoProp(e.target.value)}>
                    {getPropriedadesDoAtributo(novoAtr).map(p => <option key={p} value={p}>{rotuloPropriedade(p)}</option>)}
                </select>
                <input className="input-neon" type="text" placeholder="Valor" value={novoVal} onChange={e => setNovoVal(e.target.value)} />
                <button className="btn-neon btn-blue" onClick={addEfeitoTemp} style={{ padding: '5px 10px' }}>+ Efeito</button>
            </div>
            <AlvoDaReducao atributo={novoAtr} valor={novoEscopo} onChange={setNovoEscopo} />

            <div style={{ marginTop: 10 }}>
                {efeitosTempArsenal.length === 0 ? (
                    <p style={{ color: 'var(--txt-mudo)', fontSize: '0.9em', margin: 0 }}>Nenhum efeito adicionado.</p>
                ) : (
                    efeitosTempArsenal.map((e, i) => {
                        if (!e) return null;
                        const prop = (e.propriedade || '').toLowerCase();
                        const isMult = ['mbase', 'mgeral', 'mformas', 'mabs', 'munico'].includes(prop);
                        return (
                            <div key={i} style={{ color: 'var(--txt-ciano)', fontSize: '0.9em', marginBottom: 5, background: 'rgba(0,255,255,0.1)', padding: '5px 10px', borderLeft: '2px solid #0ff', display: 'flex', justifyContent: 'space-between' }}>
                                <span><strong style={{ color: 'var(--txt-forte)' }}>{e.nome || '(Sem nome)'}</strong> [{(e.atributo || '').replace(/_/g, ' ').toUpperCase()}] {(e.propriedade || '').toUpperCase()}: <strong style={{ color: 'var(--txt-ouro)' }}>{isMult ? '(x)' : '(+)'}</strong> <ValorDoEfeito efeito={e} onChange={novo => editarEfeitoTemp(i, novo)} />{textoContraDoEfeito(e)}</span>
                                <button onClick={() => removerEfeitoTemp(i)} style={{ background: 'transparent', color: 'var(--txt-vermelho)', border: 'none', cursor: 'pointer' }}>X</button>
                            </div>
                        );
                    })
                )}
            </div>
        </>
    );
}

export function ArsenalEfeitosPassivos() {
    const ctx = useArsenalForm();
    if (!ctx) return FALLBACK;
    const { nomeEfeitoPassivo, setNomeEfeitoPassivo, novoAtrPassivo, setNovoAtrPassivo, novoPropPassivo, setNovoPropPassivo, novoValPassivo, setNovoValPassivo, novoEscopoPassivo, setNovoEscopoPassivo, efeitosTempPassivosArsenal, addEfeitoPassivoTemp, removerEfeitoPassivoTemp, editarEfeitoPassivoTemp } = ctx;

    return (
        <>
            <h4 style={{ color: 'var(--txt-magenta)', marginTop: 15, marginBottom: 4, fontSize: '0.95em' }}>Efeitos Passivos</h4>
            <p style={{ color: 'var(--txt-mudo)', fontSize: '0.8em', margin: '0 0 6px' }}>Valem sempre que o item está equipado.</p>
            <input className="input-neon" type="text" placeholder="Nome do Efeito Passivo" value={nomeEfeitoPassivo} onChange={e => setNomeEfeitoPassivo(e.target.value)} />
            <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr 1fr auto', gap: 8, marginTop: 5 }}>
                <select className="input-neon" value={novoAtrPassivo} onChange={e => { setNovoAtrPassivo(e.target.value); setNovoPropPassivo(ajustarPropriedade(e.target.value, novoPropPassivo)); }}>
                    {ATRIBUTOS_AGRUPADOS_ITEM_SEM_ESTADO.map(grupo => (
                        <optgroup key={grupo.label} label={grupo.label} style={{ background: 'var(--fundo-select)', color: 'var(--txt-magenta)' }}>
                            {grupo.options.map(a => <option key={a} value={a}>{a.replace(/_/g, ' ').toUpperCase()}</option>)}
                        </optgroup>
                    ))}
                </select>
                <select className="input-neon" value={novoPropPassivo} onChange={e => setNovoPropPassivo(e.target.value)}>
                    {getPropriedadesDoAtributo(novoAtrPassivo).map(p => <option key={p} value={p}>{rotuloPropriedade(p)}</option>)}
                </select>
                <input className="input-neon" type="text" placeholder="Valor" value={novoValPassivo} onChange={e => setNovoValPassivo(e.target.value)} />
                <button className="btn-neon" style={{ padding: '5px 10px', borderColor: '#f0f', color: 'var(--txt-magenta)' }} onClick={addEfeitoPassivoTemp}>+ Passivo</button>
            </div>
            <AlvoDaReducao atributo={novoAtrPassivo} valor={novoEscopoPassivo} onChange={setNovoEscopoPassivo} />

            <div style={{ marginTop: 10 }}>
                {efeitosTempPassivosArsenal.length === 0 ? (
                    <p style={{ color: 'var(--txt-mudo)', fontSize: '0.9em', margin: 0 }}>Nenhum efeito passivo adicionado.</p>
                ) : (
                    efeitosTempPassivosArsenal.map((e, i) => {
                        if (!e) return null;
                        const prop = (e.propriedade || '').toLowerCase();
                        const isMult = ['mbase', 'mgeral', 'mformas', 'mabs', 'munico'].includes(prop);
                        return (
                            <div key={i} style={{ color: 'var(--txt-magenta)', fontSize: '0.9em', marginBottom: 5, background: 'rgba(255,0,255,0.1)', padding: '5px 10px', borderLeft: '2px solid #f0f', display: 'flex', justifyContent: 'space-between' }}>
                                <span>PASSIVO: <strong style={{ color: 'var(--txt-forte)' }}>{e.nome || '(Sem nome)'}</strong> [{(e.atributo || '').replace(/_/g, ' ').toUpperCase()}] {(e.propriedade || '').toUpperCase()}: <strong style={{ color: 'var(--txt-ouro)' }}>{isMult ? '(x)' : '(+)'}</strong> <ValorDoEfeito efeito={e} onChange={novo => editarEfeitoPassivoTemp(i, novo)} />{textoContraDoEfeito(e)}</span>
                                <button onClick={() => removerEfeitoPassivoTemp(i)} style={{ background: 'transparent', color: 'var(--txt-vermelho)', border: 'none', cursor: 'pointer' }}>X</button>
                            </div>
                        );
                    })
                )}
            </div>
        </>
    );
}

export function ArsenalForjarButton() {
    const ctx = useArsenalForm();
    if (!ctx) return FALLBACK;
    const { itemEditandoId, salvarNovoItem, cancelarEdicaoItem } = ctx;

    return (
        <div style={{ display: 'flex', gap: 10, marginTop: 10 }}>
            <button className="btn-neon btn-gold" onClick={salvarNovoItem} style={{ flex: 1 }}>
                {itemEditandoId ? 'Salvar Edicao' : 'Forjar Equipamento'}
            </button>
            {itemEditandoId && (
                <button className="btn-neon btn-red" onClick={cancelarEdicaoItem} style={{ flex: 1 }}>
                    Cancelar
                </button>
            )}
        </div>
    );
}

export function ArsenalInventarioList() {
    // 🛠️ Item que a Sexta-Feira acabou de montar: pisca e vem para o meio da tela (core/destaqueSexta.js).
    const destaqueSexta = useStore(s => s.destaqueSexta);
    const ctx = useArsenalForm();
    if (!ctx) return FALLBACK;
    const { inventario: inventarioCompleto, toggleEquiparItem, editarItem, deletarItem, salvarFormaItem, deletarFormaItem, ativarFormaItem, atualizarCampoItem } = ctx;
    // Só o Mestre/Co-Mestre diz que uma arma é gerada pelo próprio poder (libera ela no contrato da relíquia).
    const souMestre = useStore(s => s.isMestre);
    // Consumíveis e itens mundanos têm a própria página (Suprimentos); aqui só equipamentos.
    const inventario = inventarioCompleto.filter(i => i && i.tipo !== 'consumivel' && i.tipo !== 'mundano');

    return (
        <div id="lista-inventario-salvos" style={{ marginTop: 15 }}>
            <RascunhoSexta campo="inventario" />
            {inventario.length === 0 ? (
                <p style={{ color: 'var(--txt-mudo)' }}>Nenhum equipamento na sua forja.</p>
            ) : (
                inventario.map((p) => {
                    if (!p) return null;
                    const isEquipped = p.equipado;
                    const c = isEquipped ? '#ffcc00' : '#888';
                    const bg = isEquipped ? 'rgba(255,204,0,0.1)' : 'rgba(0,0,0,0.4)';
                    const icon = p.tipo === 'arma' ? '\u2694\uFE0F' : p.tipo === 'armadura' ? '\uD83D\uDEE1\uFE0F' : '\uD83D\uDD2E';


                    return (
                        <div key={p.id} className={`def-box${ehDestaque(destaqueSexta, 'inventario', p.id) ? ' destaque-sexta' : ''}`} ref={ehDestaque(destaqueSexta, 'inventario', p.id) ? rolarAteODestaque : undefined} style={{ borderLeft: `5px solid ${c}`, background: bg, marginBottom: 10 }}>
                            <div style={{ display: 'flex', justifyContent: 'space-between', flexWrap: 'wrap', gap: 15 }}>
                                <div>
                                    <h3 style={{ margin: 0, color: c, textShadow: `0 0 10px ${c}` }}>
                                        {icon} {p.nome || 'Item'}
                                    </h3>
                                    <p className="arsenal-item-tipo">
                                        {(p.tipo || '').toUpperCase()}{p.armaTipo ? ` (${p.armaTipo.charAt(0).toUpperCase() + p.armaTipo.slice(1)})` : ''}
                                    </p>
                                    {/* 📋 Ficha técnica (core/fichaTecnica.js): Dano, Alcance, Bônus, Raridade em blocos; efeitos em etiquetas. */}
                                    <FichaTecnica
                                        blocos={blocosDoItem(p)}
                                        efeitos={(p.efeitos || []).map(e => (e ? resumirEfeitoParaCartao(e) : '')).filter(Boolean)}
                                        passivos={(p.efeitosPassivos || []).map(e => (e ? resumirEfeitoParaCartao(e) : '')).filter(Boolean)}
                                        estados={etiquetasDeEstados(p.aplicaEstados)}
                                        regra={p.notasIA || ''}
                                        vazio="Sem efeito extra."
                                    />
                                </div>
                                <div className="arsenal-item-acoes">
                                    <button className="btn-neon" style={{ borderColor: c, color: c, padding: '5px 15px', fontSize: '1.1em', margin: 0 }} onClick={() => toggleEquiparItem(p.id)}>
                                        {isEquipped ? 'EQUIPADO' : 'GUARDADO'}
                                    </button>
                                    <button className="btn-neon btn-blue" style={{ padding: '5px 15px', fontSize: '1em', margin: 0 }} onClick={() => editarItem(p.id)}>EDITAR</button>
                                    <button className="btn-neon btn-red" style={{ padding: '5px 15px', fontSize: '1em', margin: 0 }} onClick={() => deletarItem(p.id)}>APAGAR</button>
                                </div>
                            </div>
                            <div className="arsenal-item-extras">
                                <label className="arsenal-item-extra">Qtd <input type="number" min="0" className="input-neon" value={p.quantidade ?? 1} onChange={e => atualizarCampoItem(p.id, 'quantidade', e.target.value === '' ? '' : (parseFloat(e.target.value) || 0))} /></label>
                                <label className="arsenal-item-extra">Kg <input type="number" min="0" step="0.1" className="input-neon" value={p.peso ?? 0} onChange={e => atualizarCampoItem(p.id, 'peso', e.target.value === '' ? '' : (parseFloat(e.target.value) || 0))} /></label>
                                {(p.tipo === 'arma' || (p.tipo === 'artefato' && String(p.armaTipo || '').trim())) && (souMestre ? (
                                    <label className="arsenal-item-extra" title="Arma criada pela própria energia/poder: o contrato da Arma Espiritual / Fantasma Nobre deixa empunhar.">
                                        <input type="checkbox" checked={p.geradaPorPoder === true} onChange={e => atualizarCampoItem(p.id, 'geradaPorPoder', e.target.checked)} /> ⚡ Gerada pelo próprio poder
                                    </label>
                                ) : p.geradaPorPoder === true && (
                                    <span className="arsenal-item-extra" title="Marcado pelo Mestre: o contrato da relíquia deixa empunhar esta arma.">⚡ Gerada pelo próprio poder</span>
                                ))}
                                <textarea className="input-neon arsenal-item-desc" rows={2} placeholder="Descrição do item..." value={p.desc || ''} onChange={e => atualizarCampoItem(p.id, 'desc', e.target.value)} />
                                {afetaPoderCalculado(p, { incluirPassivos: true }) && (
                                    <label className="arsenal-item-extra" title="Este item eleva o Poder Calculado. Equipá-lo é uma Ação Livre ou gasta uma Reação?">
                                        ⚡ Ao equipar
                                        <select className="input-neon" value={normalizarAcaoEquipar(p.equiparAcao)} onChange={e => atualizarCampoItem(p.id, 'equiparAcao', e.target.value)}>
                                            {ACOES_EQUIPAR_ITEM.map(a => <option key={a.id} value={a.id}>{a.rotulo}</option>)}
                                        </select>
                                    </label>
                                )}
                            </div>
                            <ToggleEfeitosAtivos itemId={p.id} />
                            <DurabilidadeItem itemId={p.id} />
                            {p.tipo === 'arma' && <DescricoesAtaqueEditor colecao="inventario" itemId={p.id} />}
                            {p.tipo === 'arma' && <TiposDanoEditor colecao="inventario" itemId={p.id} />}
                            {(p.tipo === 'arma' || p.tipo === 'artefato') && <MarcasEditor colecao="inventario" itemId={p.id} />}
                            <EstadosGolpeEditor colecao="inventario" itemId={p.id} />
                            <SuporteEditor colecao="inventario" itemId={p.id} />
                            {p.tipo === 'arma' && (
                                <FormasEditor
                                    itemRaridade={p.raridade}
                                    formas={p.formas || []}
                                    formaAtivaId={p.formaAtivaId || null}
                                    configAtivaId={p.configAtivaId || null}
                                    onSalvarForma={(forma) => salvarFormaItem(p.id, forma)}
                                    onDeletarForma={(formaId) => deletarFormaItem(p.id, formaId)}
                                    onAtivarForma={(formaId, configId) => ativarFormaItem(p.id, formaId, configId)}
                                />
                            )}
                        </div>
                    );
                })
            )}
        </div>
    );
}

// ➕ Formulário de forjar recolhido quando já há equipamentos (components/shared/FormularioRecolhivel.jsx).
export function ArsenalFormRecolhivel({ children }) {
    const ctx = useArsenalForm();
    const equipamentos = ((ctx && ctx.inventario) || []).filter(i => i && i.tipo !== 'consumivel' && i.tipo !== 'mundano');
    return (
        <FormularioRecolhivel
            rotulo="Forjar novo equipamento"
            forcarAberto={!ctx || !equipamentos.length || !!String(ctx.nomeItem || '').trim()
                || !!((ctx.efeitosTempArsenal || []).length || (ctx.efeitosTempPassivosArsenal || []).length)}
            editando={!!(ctx && ctx.itemEditandoId)}
        >
            {children}
        </FormularioRecolhivel>
    );
}
