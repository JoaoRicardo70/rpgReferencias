import React, { useEffect, useRef, useState } from 'react';
import { capturarMaximosAtuais, rescalarVitaisProporcional } from '../../core/vitals';
import { ATRIBUTOS_AGRUPADOS_SEM_ESTADO, getPropriedadesDoAtributo, ajustarPropriedade, rotuloPropriedade } from '../../core/efeitos-constants';
import { CLASSES_OPTIONS } from '../ficha/FichaFormContext';
import FormasEditor from '../shared/FormasEditor';
import ValorDoEfeito from '../shared/ValorDoEfeito';
import { comPontoDecimal, trocarEfeito } from '../../core/editarEfeito';
import { useFichaAtiva, useCallSaveAtivo } from './FichaAlvoContext';
import { normalizarValorDanoDados } from '../../core/danoDados';
import { desligarOQuePerdeuRequisito } from '../../core/custoPorTurno';

// ==========================================
// 👁️ REINO INTERIOR — PACTOS, ESPÍRITOS & ENTIDADES SELADAS
// Mesmo formato de dado de app/src/components/ficha/FichaFormContext.jsx
// (ficha.seresSelados), pra que o motor de Poder (core/attributes.js) já
// aplique os Buffs Ativos/Passivos e as Formas Místicas automaticamente,
// sem precisar de nenhuma mudança no core.
// ==========================================

// 🔥 "PODER DIRETO" aumenta o Poder Calculado do Scouter diretamente (core/poder.js
// > getPoderDiretoMultiplier), sem passar por nenhum Status/Energia/Vida — mesmo
// grupo extra que já existe só pra Poderes Clássicos (PoderesSubComponents.jsx).
// Fica de fora de ATRIBUTOS_AGRUPADOS_SEM_ESTADO (a lista compartilhada) de propósito: só
// ficha.poderes e ficha.seresSelados são lidos por getPoderDiretoMultiplier, então
// oferecer essa opção em Arsenal/Formas criaria um buff que pareceria funcionar
// na UI mas nunca faria nada.
const ATRIBUTOS_PACTOS = [
    ...ATRIBUTOS_AGRUPADOS_SEM_ESTADO,
    { label: '⚡ POTÊNCIA DO SCOUTER', options: ['poder_direto'] }
];

const CampoMagico = ({ valor, onChange, onBlur, placeholder, styleExtra = {}, type = "text", ariaLabel }) => (
    <input
        type={type} value={valor || ''} onChange={e => onChange(e.target.value)}
        onBlur={onBlur} placeholder={placeholder} aria-label={ariaLabel || placeholder}
        style={{ background: 'transparent', border: 'none', borderBottom: '1px dashed currentColor', fontFamily: 'inherit', fontSize: 'inherit', color: 'inherit', fontWeight: 'inherit', fontStyle: 'inherit', outline: 'none', padding: '5px', width: '100%', ...styleExtra }}
    />
);

const AreaMagica = ({ valor, onChange, onBlur, placeholder, styleExtra = {}, ariaLabel }) => (
    <textarea
        value={valor || ''} onChange={e => onChange(e.target.value)} placeholder={placeholder} aria-label={ariaLabel || placeholder}
        onBlur={onBlur}
        style={{ width: '100%', minHeight: '60px', background: 'transparent', border: 'none', borderBottom: '2px dotted currentColor', color: 'inherit', fontFamily: 'inherit', padding: '8px', outline: 'none', resize: 'vertical', whiteSpace: 'pre-wrap', ...styleExtra }}
    />
);

const estadoInicialDraft = { nome: '', descricao: '', elemento: '', classe: '', zeraCusto: false, efeitos: [], efeitosPassivos: [] };

const rotuloEfeito = (e) => `${e.nome}: ${String(e.atributo || '').replace(/_/g, ' ')} ${e.propriedade || ''}`.replace(/\s+/g, ' ').trim();

const textoEfeito = (e) => {
    const v = String(e.valor ?? '');
    const sinal = /^[-+]/.test(v) ? '' : '+';
    return `${e.nome}: ${String(e.atributo || '').replace(/_/g, ' ')} ${e.propriedade || ''} ${sinal}${v}`.replace(/\s+/g, ' ').trim();
};

// 🔥 Definido FORA do PactosPanel de propósito: um componente redefinido a cada
// render (dentro do corpo de outro componente) faz o React desmontar e remontar
// toda a subárvore a cada tecla digitada, derrubando o foco do campo de texto e
// embaralhando a digitação — por isso recebe addEfeito/removeEfeito por prop.
const EditorEfeitos = ({ titulo, tipo, isAtivo, draftBuffs, novo, setNovo, addEfeito, removeEfeito, editarEfeito }) => (
    <fieldset className={`pacto-efeitos pacto-efeitos--${tipo}`}>
        <legend className="pacto-efeitos-titulo">{titulo}</legend>
        <div className="pacto-efeitos-form">
            <CampoMagico valor={novo.nome} onChange={v => setNovo(n => ({ ...n, nome: v }))} placeholder="Nome do Efeito" ariaLabel={`Nome do efeito (${tipo})`} />
            <select className="pacto-select" aria-label={`Atributo do efeito (${tipo})`} value={novo.atributo} onChange={e => setNovo(n => ({ ...n, atributo: e.target.value, propriedade: ajustarPropriedade(e.target.value, n.propriedade) }))}>
                {ATRIBUTOS_PACTOS.map(g => <optgroup key={g.label} label={g.label}>{g.options.map(a => <option key={a} value={a}>{a.replace('_', ' ').toUpperCase()}</option>)}</optgroup>)}
            </select>
            <select className="pacto-select" aria-label={`Propriedade do efeito (${tipo})`} value={novo.propriedade} onChange={e => setNovo(n => ({ ...n, propriedade: e.target.value }))}>
                {getPropriedadesDoAtributo(novo.atributo).map(p => <option key={p} value={p}>{rotuloPropriedade(p)}</option>)}
            </select>
            <CampoMagico valor={novo.valor} onChange={v => setNovo(n => ({ ...n, valor: v }))} placeholder="Valor" ariaLabel={`Valor do efeito (${tipo})`} />
            <button type="button" className="pacto-botao" aria-label={`Adicionar efeito ${tipo}`} onClick={() => addEfeito(isAtivo)}>+</button>
        </div>
        {draftBuffs.length > 0 && (
            <ul className="pacto-chips">
                {draftBuffs.map((e, i) => (
                    <li key={i} className={`pacto-chip pacto-chip--${tipo}`}>
                        <span>{rotuloEfeito(e)}</span>
                        <ValorDoEfeito efeito={e} onChange={novoEfeito => editarEfeito(isAtivo, i, novoEfeito)} />
                        <button type="button" className="pacto-chip-remover" aria-label={`Remover ${e.nome}`} onClick={() => removeEfeito(isAtivo, i)}>X</button>
                    </li>
                ))}
            </ul>
        )}
    </fieldset>
);

// 📂 <details> que guarda o aberto/fechado em estado próprio: `abrir` (ex.: o Pacto foi sincronizado) só ABRE, nunca fecha
// na cara de quem está usando (um `open` controlado pelo React fecharia o cartão ao adormecer o Pacto ou ao forjar outro).
function Recolhivel({ className, abrir, children, resumo, resumoClassName }) {
    const [aberto, setAberto] = useState(!!abrir);
    useEffect(() => { if (abrir) setAberto(true); }, [abrir]);
    return (
        <details className={className} open={aberto} onToggle={e => { if (e.target === e.currentTarget) setAberto(e.currentTarget.open); }}>
            <summary className={resumoClassName}>{resumo}</summary>
            {children}
        </details>
    );
}

export default function PactosPanel() {
    // 🔥 GRIMÓRIO DA ENTIDADE: ver o mesmo comentário em Marcados.jsx > MarcadosPanel.
    const { ficha: minhaFicha, updateFicha } = useFichaAtiva();
    const callSave = useCallSaveAtivo();

    const seresSelados = minhaFicha?.seresSelados || [];
    const [editandoId, setEditandoId] = useState(null);
    const [draft, setDraft] = useState(estadoInicialDraft);
    const [novoAtivo, setNovoAtivo] = useState({ nome: '', atributo: 'forca', propriedade: 'base', valor: '' });
    const [novoPassivo, setNovoPassivo] = useState({ nome: '', atributo: 'forca', propriedade: 'base', valor: '' });
    // O formulário fica recolhido atrás de um botão (abre sozinho ao editar e quando ainda não há nenhum Pacto).
    const [formAberto, setFormAberto] = useState(false);
    const formRef = useRef(null);
    const mostrarForm = formAberto || !!editandoId || seresSelados.length === 0;
    const sincronizados = seresSelados.filter(x => x.ativo).length;

    const setCampoDraft = (campo, valor) => setDraft(d => ({ ...d, [campo]: valor }));

    const cancelarEdicao = () => { setFormAberto(false); setEditandoId(null); setDraft(estadoInicialDraft); setNovoAtivo({ nome: '', atributo: 'forca', propriedade: 'base', valor: '' }); setNovoPassivo({ nome: '', atributo: 'forca', propriedade: 'base', valor: '' }); };

    const addEfeito = (isAtivo) => {
        const rascunho = isAtivo ? novoAtivo : novoPassivo;
        if (!rascunho.nome.trim() || rascunho.valor === '') { alert('Preencha o nome e o valor do efeito!'); return; }
        const chave = isAtivo ? 'efeitos' : 'efeitosPassivos';
        const dado = rascunho.atributo === 'dano_dados' ? normalizarValorDanoDados(rascunho.valor) : null;
        if (rascunho.atributo === 'dano_dados' && !dado) { alert('Dado de dano inválido: escreva no formato NdM, por exemplo 20d6.'); return; }
        setDraft(d => ({ ...d, [chave]: [...d[chave], { nome: rascunho.nome.trim(), atributo: rascunho.atributo, propriedade: dado ? 'base' : rascunho.propriedade, valor: dado || comPontoDecimal(rascunho.valor) }] }));
        if (isAtivo) setNovoAtivo({ nome: '', atributo: 'forca', propriedade: 'base', valor: '' });
        else setNovoPassivo({ nome: '', atributo: 'forca', propriedade: 'base', valor: '' });
    };

    const removeEfeito = (isAtivo, index) => {
        const chave = isAtivo ? 'efeitos' : 'efeitosPassivos';
        setDraft(d => ({ ...d, [chave]: d[chave].filter((_, i) => i !== index) }));
    };

    // ✏️ Muda só o valor de um efeito já na lista (core/editarEfeito.js), sem apagar e criar de novo.
    const editarEfeito = (isAtivo, index, efeito) => {
        const chave = isAtivo ? 'efeitos' : 'efeitosPassivos';
        setDraft(d => ({ ...d, [chave]: trocarEfeito(d[chave], index, efeito) }));
    };

    const salvarPacto = () => {
        if (!draft.nome.trim()) { alert('Dê um nome à entidade/pacto!'); return; }
        // Sincronizado enquanto estava aberto na edição: a mesma trava do ⚙️ (editar um Pacto ativo mudaria os buffs sem reescalar os vitais).
        if (editandoId && seresSelados.find(x => x.id === editandoId)?.ativo) { alert('Desative a sincronização do Pacto antes de salvar as mudanças!'); return; }
        updateFicha(f => {
            if (!f.seresSelados) f.seresSelados = [];
            if (editandoId) {
                const s = f.seresSelados.find(x => x.id === editandoId);
                if (s) {
                    s.nome = draft.nome; s.descricao = draft.descricao; s.elemento = draft.elemento; s.classe = draft.classe; s.zeraCusto = draft.zeraCusto;
                    s.efeitos = [...draft.efeitos]; s.efeitosPassivos = [...draft.efeitosPassivos];
                }
            } else {
                f.seresSelados.push({
                    id: Date.now().toString(), nome: draft.nome, descricao: draft.descricao, elemento: draft.elemento, classe: draft.classe, zeraCusto: draft.zeraCusto, ativo: false,
                    efeitos: [...draft.efeitos], efeitosPassivos: [...draft.efeitosPassivos], formas: [], formaAtivaId: null, configAtivaId: null
                });
            }
        });
        callSave();
        cancelarEdicao();
    };

    const editarPacto = (id) => {
        const s = seresSelados.find(x => x.id === id);
        if (!s) return;
        if (s.ativo) { alert('Desative a sincronização do Pacto antes de editá-lo!'); return; }
        setEditandoId(s.id);
        setTimeout(() => { try { formRef.current?.scrollIntoView({ behavior: 'smooth', block: 'start' }); } catch (e) { /* sem rolagem suave */ } }, 0);
        setDraft({ nome: s.nome, descricao: s.descricao || '', elemento: s.elemento || '', classe: s.classe || '', zeraCusto: s.zeraCusto || false, efeitos: [...(s.efeitos || [])], efeitosPassivos: [...(s.efeitosPassivos || [])] });
    };

    const removerPacto = (id) => {
        if (!window.confirm('Tem certeza que deseja exilar esta entidade e quebrar o pacto?')) return;
        updateFicha(f => {
            if (!f.seresSelados) return;
            const oldM = capturarMaximosAtuais(f);
            f.seresSelados = f.seresSelados.filter(x => x.id !== id);
            desligarOQuePerdeuRequisito(f, { semBloqueio: true });
            rescalarVitaisProporcional(f, oldM);
        });
        callSave();
        if (id === editandoId) cancelarEdicao(); // o Pacto em edição deixou de existir
    };

    const toggleSincronizado = (id) => {
        updateFicha(f => {
            if (!f.seresSelados) return;
            const s = f.seresSelados.find(x => x.id === id);
            if (!s) return;
            const oldM = capturarMaximosAtuais(f);
            s.ativo = !s.ativo;
            if (!s.ativo) desligarOQuePerdeuRequisito(f);
            rescalarVitaisProporcional(f, oldM);
        });
        callSave();
    };

    const salvarFormaSer = (serId, forma) => {
        updateFicha(f => {
            const s = (f.seresSelados || []).find(x => x.id === serId);
            if (!s) return;
            if (!s.formas) s.formas = [];
            const ix = s.formas.findIndex(x => x.id === forma.id);
            if (ix >= 0) s.formas[ix] = forma; else s.formas.push(forma);
        });
        callSave();
    };

    const deletarFormaSer = (serId, formaId) => {
        if (!window.confirm('Deseja apagar esta forma/modo do Pacto?')) return;
        updateFicha(f => {
            const s = (f.seresSelados || []).find(x => x.id === serId);
            if (!s || !s.formas) return;
            const oldM = capturarMaximosAtuais(f);
            s.formas = s.formas.filter(x => x.id !== formaId);
            if (s.formaAtivaId === formaId) { s.formaAtivaId = null; s.configAtivaId = null; }
            rescalarVitaisProporcional(f, oldM);
        });
        callSave();
    };

    const ativarFormaSer = (serId, formaId, configId) => {
        updateFicha(f => {
            const s = (f.seresSelados || []).find(x => x.id === serId);
            if (!s) return;
            const oldM = capturarMaximosAtuais(f);
            const desativando = !formaId;
            s.formaAtivaId = desativando ? null : formaId;
            s.configAtivaId = desativando ? null : (configId || null);
            if (s.formaAtivaId && !s.ativo) s.ativo = true;
            rescalarVitaisProporcional(f, oldM);
        });
        callSave();
    };

    return (
        <div className="ficha-papel fade-in pactos-pagina">
            <header className="pactos-cabeca">
                <h1 className="pactos-titulo">👁️ Reino Interior</h1>
                <p className="pactos-subtitulo">Entidades Seladas, Pactos e Espíritos: sincronize um Pacto para os Buffs e as Formas dele entrarem no seu Poder Calculado.</p>
                {seresSelados.length > 0 && <p className="pactos-resumo" role="status">{seresSelados.length} entidade{seresSelados.length === 1 ? '' : 's'} · {sincronizados} sincronizada{sincronizados === 1 ? '' : 's'}</p>}
            </header>

            {seresSelados.length > 0 && (
                <div className="pactos-lista">
                    {seresSelados.map(ser => {
                        const qtdAtivos = (ser.efeitos || []).length;
                        const qtdPassivos = (ser.efeitosPassivos || []).length;
                        const qtdFormas = (ser.formas || []).length;
                        const formaAtiva = (ser.formas || []).find(f => f && f.id === ser.formaAtivaId);
                        return (
                            <Recolhivel key={ser.id} className={`pacto-cartao${ser.ativo ? ' pacto-cartao--ativo' : ''}`} abrir={!!ser.ativo || seresSelados.length === 1} resumoClassName="pacto-cartao-resumo" resumo={<>
                                    <h3 className="pacto-cartao-nome">{ser.nome}</h3>
                                    <span className="pacto-cartao-meta">
                                        {ser.elemento ? `Domínio: ${ser.elemento}` : 'Sem domínio'}{ser.zeraCusto ? ' · zera custo' : ''}
                                        {ser.classe ? ` · ${CLASSES_OPTIONS.find(o => o.value === ser.classe)?.label || ser.classe}` : ''}
                                        {formaAtiva ? ` · 🎭 ${formaAtiva.nome || 'Forma'}` : ''}
                                    </span>
                                    <span className={`pacto-estado${ser.ativo ? ' pacto-estado--ativo' : ''}`}>{ser.ativo ? '🌀 Sincronizado' : 'Adormecido'}</span>
                                </>}>
                                <div className="pacto-cartao-corpo">
                                    <div className="pacto-acoes">
                                        <button type="button" className={`pacto-botao pacto-botao--sync${ser.ativo ? ' ativo' : ''}`} aria-pressed={!!ser.ativo}
                                            title={ser.ativo ? 'Sincronizado: clique para adormecer' : 'Adormecido: clique para sincronizar'} onClick={() => toggleSincronizado(ser.id)}>
                                            {ser.ativo ? '🌀 SINCRONIZADO' : 'ADORMECIDO'}
                                        </button>
                                        <button type="button" className="pacto-botao" aria-label={`Editar ${ser.nome}`} title="Editar" onClick={() => editarPacto(ser.id)}>⚙️</button>
                                        <button type="button" className="pacto-botao pacto-botao--perigo" aria-label={`Quebrar o pacto com ${ser.nome}`} title="Quebrar o pacto" onClick={() => removerPacto(ser.id)}>X</button>
                                    </div>
                                    {ser.descricao && <p className="pacto-descricao">{ser.descricao}</p>}
                                    {(qtdAtivos > 0 || qtdPassivos > 0) && (
                                        <div className="pacto-buffs">
                                            <ul className="pacto-chips">
                                                {(ser.efeitos || []).map((e, idx) => <li key={`a-${idx}`} className="pacto-chip pacto-chip--ativo">{textoEfeito(e)}</li>)}
                                                {(ser.efeitosPassivos || []).map((e, idx) => <li key={`p-${idx}`} className="pacto-chip pacto-chip--passivo">Passivo · {textoEfeito(e)}</li>)}
                                            </ul>
                                            {!ser.ativo && <p className="pacto-dica">Sincronize o Pacto para estes buffs entrarem no Poder Calculado.</p>}
                                        </div>
                                    )}
                                    <Recolhivel className="pacto-formas" abrir={!!ser.formaAtivaId} resumoClassName="pacto-formas-resumo" resumo={<>🎭 Formas / Modos de Sincronização <span className="pacto-cartao-meta">{qtdFormas}{formaAtiva ? ' · uma ativa' : ''}</span></>}>
                                        <FormasEditor
                                            formas={ser.formas || []}
                                            formaAtivaId={ser.formaAtivaId || null}
                                            configAtivaId={ser.configAtivaId || null}
                                            onSalvarForma={(forma) => salvarFormaSer(ser.id, forma)}
                                            onDeletarForma={(formaId) => deletarFormaSer(ser.id, formaId)}
                                            onAtivarForma={(formaId, configId) => ativarFormaSer(ser.id, formaId, configId)}
                                        />
                                    </Recolhivel>
                                </div>
                            </Recolhivel>
                        );
                    })}
                </div>
            )}

            {!mostrarForm ? (
                <button type="button" className="pacto-botao pacto-botao--novo" onClick={() => setFormAberto(true)}>🔗 Vincular Nova Entidade</button>
            ) : (
                <section ref={formRef} className="pacto-form" aria-label={editandoId ? 'Editar entidade' : 'Vincular nova entidade'}>
                    <h2 className="pacto-form-titulo">{editandoId ? '⚙️ Editar Entidade' : '🔗 Vincular Nova Entidade'}</h2>
                    <div className="pacto-form-linha">
                        <label className="pacto-campo pacto-campo--largo">
                            <span className="pacto-rotulo">Nome da Entidade</span>
                            <CampoMagico valor={draft.nome} onChange={v => setCampoDraft('nome', v)} placeholder="Ex: Kurama, Sukuna, Sylphie" ariaLabel="Nome da Entidade" />
                        </label>
                        <label className="pacto-campo">
                            <span className="pacto-rotulo">Elemento / Essência</span>
                            <CampoMagico valor={draft.elemento} onChange={v => setCampoDraft('elemento', v)} placeholder="Ex: Vento" ariaLabel="Elemento / Essência" />
                        </label>
                        <label className="pacto-campo">
                            <span className="pacto-rotulo">Classe (Opcional)</span>
                            <select className="pacto-select" value={draft.classe} onChange={e => setCampoDraft('classe', e.target.value)}>
                                <option value="">Classe (Opcional)</option>
                                {CLASSES_OPTIONS.filter(o => o.value !== '').map(o => <option key={o.value} value={o.value}>{o.label}</option>)}
                            </select>
                        </label>
                    </div>
                    <label className="pacto-check">
                        <input type="checkbox" checked={draft.zeraCusto} onChange={e => setCampoDraft('zeraCusto', e.target.checked)} />
                        Zera custo do Elemento Base passivamente?
                    </label>
                    <AreaMagica valor={draft.descricao} onChange={v => setCampoDraft('descricao', v)} placeholder="História, condições do pacto, e narrativas do que acontece quando o poder dele transborda..." ariaLabel="Descrição do pacto" />
                    <EditorEfeitos titulo="💥 Buffs Ativos (injetados ao sincronizar)" tipo="ativo" isAtivo={true} draftBuffs={draft.efeitos} novo={novoAtivo} setNovo={setNovoAtivo} addEfeito={addEfeito} removeEfeito={removeEfeito} editarEfeito={editarEfeito} />
                    <EditorEfeitos titulo="🛡️ Buffs Passivos (passados para a hospedeira ao sincronizar)" tipo="passivo" isAtivo={false} draftBuffs={draft.efeitosPassivos} novo={novoPassivo} setNovo={setNovoPassivo} addEfeito={addEfeito} removeEfeito={removeEfeito} editarEfeito={editarEfeito} />
                    <div className="pacto-form-acoes">
                        <button type="button" className="pacto-botao pacto-botao--principal" onClick={salvarPacto}>{editandoId ? '💾 SALVAR MUDANÇAS' : '+ FORJAR PACTO'}</button>
                        {(editandoId || seresSelados.length > 0) && <button type="button" className="pacto-botao pacto-botao--perigo" onClick={cancelarEdicao}>CANCELAR</button>}
                    </div>
                </section>
            )}
        </div>
    );
}
