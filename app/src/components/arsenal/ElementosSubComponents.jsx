import { getLimiteDadosTecnica, danoMaximoDosDados } from '../../core/limiteDados';
import { textoFaixa } from '../../core/custoPadrao';
import useStore from '../../stores/useStore';
import { ehDestaque, rolarAteODestaque } from '../../core/destaqueSexta';
import RascunhoSexta from '../ia/RascunhoSexta';
import OrigemRequisitosCampos from '../shared/OrigemRequisitosCampos';
import RequisitosNoCartao from '../shared/RequisitosNoCartao';
import { ABAS_CARTAO } from '../../core/grimorioCartao';
import MarcasEditor from '../shared/MarcasEditor';
import SemDefesaCampos from '../shared/SemDefesaCampos';
import { itemAnulado, motivoItemAnulado } from '../../core/anulacao';
import { USOS_TECNICA, normalizarUsoTecnica } from '../../core/usoHabilidade';
import DescricoesAtaqueEditor from '../shared/DescricoesAtaqueEditor';
import TiposDanoEditor from '../shared/TiposDanoEditor';
import DadoPorAlvoEditor from '../shared/DadoPorAlvoEditor';
import SeBloqueadoEditor from '../shared/SeBloqueadoEditor';
import DadoPorCustoEditor from '../shared/DadoPorCustoEditor';
import GenjutsuEditor from '../shared/GenjutsuEditor';
import EnsinarBotao from '../shared/EnsinarBotao';
import EnsinamentosRecebidos from '../shared/EnsinamentosRecebidos';
import EstadosGolpeEditor, { ListaAplicaEstados } from '../shared/EstadosGolpeEditor';
import AoAcertarEditor from '../shared/AoAcertarEditor';
import SuporteEditor from '../shared/SuporteEditor';
import { TIPOS_ACAO_TECNICA } from '../../core/acoesTecnica';
import { GATILHOS_REACAO, EFEITOS_REACAO, efeitoUsaValor } from '../../core/reacoes';
import React, { useState } from 'react';
import ImportadorPrevia from '../poderes/ImportadorPrevia';
import LerDeImagemIA from '../shared/LerDeImagemIA';
import { TEXTO_DAS_IMAGENS } from '../../core/imagemIA';
import { montarPromptTecnicas, resumirTecnicaImportada } from '../../core/importadorTecnicas';
import { useElementosForm, emogis, cores, BONUS_OPTIONS, NIVEIS_DOMINIO } from './ElementosFormContext';
import { getNivelDominio, getFracaoDominio, calcularReducaoDanoElemental, custoMagiaComDominio } from '../../core/dominios';
import { getInfoPolaridade } from '../../core/polaridade';
import { bonusBuffTemporario } from '../../core/aoAcertar';
import FichaTecnica from '../shared/FichaTecnica';
import FormularioRecolhivel from '../shared/FormularioRecolhivel';
import { blocosDaTecnica, etiquetasDeEstados } from '../../core/fichaTecnica';
import { resumirEfeitoParaCartao } from '../../core/efeitoResumo';
import { SeletorBlocosCampo } from '../shared/SeletorBlocosTexto';
import { energiaDaTecnica, tecnicaEhFlexivel } from '../../core/energiaTecnica';

// De onde saiu o custo padrão (core/custoPadrao.js), para a dica do campo Custo.
function textoBaseCusto(p) {
    if (p.base === 'dados') return p.piso ? ` · dano ${p.dano} na faixa ${p.piso}–${p.limite}` : ` · dano ${p.dano} de ${p.limite}`;
    if (p.base === 'ciclo') return ` · ${p.ciclo}º`;
    return '';
}

const FALLBACK = <div style={{ opacity: 0.5, padding: 10 }}>Elementos provider não encontrado...</div>;

export function ElementosImportadorIA() {
    const ctx = useElementosForm();
    const [aberto, setAberto] = useState(false);
    const [textoDocs, setTextoDocs] = useState('');
    const [jsonResposta, setJsonResposta] = useState('');
    const [fase, setFase] = useState(1);
    const [promptGerado, setPromptGerado] = useState('');
    const [previa, setPrevia] = useState([]);

    if (!ctx) return null;
    const { lerImportacao, confirmarImportacao, nomesElementos, elemSelecionado } = ctx;

    // Lê a resposta da IA e abre a prévia (várias respostas podem ser somadas antes de gravar).
    const lerResposta = (texto) => {
        const fonte = typeof texto === 'string' ? texto : jsonResposta;
        const proxima = previa.reduce((m, it) => Math.max(m, it.chave), 0) + 1;
        const r = lerImportacao(fonte, proxima);
        if (!r.ok) { alert(r.erro); return false; }
        setPrevia(atual => [...atual, ...r.itens]);
        setJsonResposta('');
        setFase(3);
        return true;
    };
    const gravarPrevia = () => {
        const total = confirmarImportacao(previa);
        if (total === 0) { alert('Nenhum item marcado para gravar.'); return; }
        alert(`Grimório Atualizado!\n\n🌪️ Foram inscritos ${total} novos pergaminhos mágicos. Cada um está no capítulo do seu elemento.`);
        setPrevia([]);
        setTextoDocs('');
        setPromptGerado('');
        setFase(1);
        setAberto(false);
    };

    const gerarPrompt = async () => {
        if (!textoDocs.trim()) return alert("Cole o texto dos pergaminhos primeiro!");
        const prompt = montarPromptTecnicas(textoDocs, nomesElementos, elemSelecionado);
        setPromptGerado(prompt);
        let copiou = false;
        try { await navigator.clipboard.writeText(prompt); copiou = true; } catch (e) { copiou = false; }
        alert(copiou ? "Instrução mágica copiada! Envie para a sua IA e traga o código resultante." : "Não consegui copiar sozinho: copie a instrução que apareceu na caixa e cole na sua IA.");
        setFase(2);
    };

    return (
        <div style={{ marginBottom: '20px', width: '100%' }}>
            <button onClick={() => setAberto(!aberto)} style={{ width: '100%', padding: '10px' }}>
                {aberto ? 'Fechar Círculo de Invocação (IA)' : 'Abrir Círculo de Invocação (IA)'}
            </button>
            {aberto && (
                <div className="fade-in" style={{ marginTop: '10px', border: '1px dashed currentColor', padding: '15px', borderRadius: '8px', background: 'rgba(0,0,0,0.05)' }}>
                    {fase === 1 ? (
                        <>
                            <textarea value={textoDocs} onChange={e => setTextoDocs(e.target.value)} placeholder="Cole aqui os manuscritos, feitiços e grimórios extensos..." style={{ width: '100%', height: '120px', background: 'transparent', padding: '10px', resize: 'vertical' }} />
                            <SeletorBlocosCampo texto={textoDocs} onTexto={setTextoDocs} />
                            <button onClick={gerarPrompt} style={{ width: '100%', marginTop: '10px', padding: '8px' }}>1. Copiar Feitiço de Extração (Prompt)</button>
                            {/* Já tem o código pronto (ex.: uma transcrição feita fora): pula direto para colar o JSON e ver a prévia. */}
                            <button type="button" onClick={() => setFase(2)} style={{ width: '100%', marginTop: '6px', padding: '6px', opacity: 0.85 }}>Já tenho o Código Arcano (JSON): colar direto</button>
                            <LerDeImagemIA montarPrompt={() => montarPromptTecnicas(TEXTO_DAS_IMAGENS, nomesElementos, elemSelecionado)} onResposta={(texto) => { setJsonResposta(texto); const ok = lerResposta(texto); if (!ok) setFase(2); return ok; }} />
                        </>
                    ) : fase === 3 ? (
                        <ImportadorPrevia
                            itens={previa}
                            elementos={nomesElementos}
                            resumir={resumirTecnicaImportada}
                            onAtualizar={(chave, novo) => setPrevia(atual => atual.map(it => (it.chave === chave ? novo : it)))}
                            onRemover={(chave) => { const resto = previa.filter(it => it.chave !== chave); setPrevia(resto); if (resto.length === 0) setFase(2); }}
                            onConfirmar={gravarPrevia}
                            onVoltar={() => setFase(2)}
                            onAdicionarOutra={() => setFase(2)}
                        />
                    ) : (
                        <>
                            {promptGerado && <textarea readOnly value={promptGerado} onFocus={e => e.target.select()} aria-label="Instrução para a IA" style={{ width: '100%', height: '60px', background: 'transparent', padding: '10px', marginBottom: '10px', fontSize: '0.8em', opacity: 0.7 }} />}
                            <textarea value={jsonResposta} onChange={e => setJsonResposta(e.target.value)} placeholder="Cole o Código Arcano (JSON) devolvido pela IA..." style={{ width: '100%', height: '120px', background: 'transparent', fontFamily: 'monospace', padding: '10px', resize: 'vertical' }} />
                            <div style={{ display: 'flex', gap: '10px', marginTop: '10px' }}>
                                <button onClick={() => setFase(1)} style={{ flex: 1, padding: '8px' }}>Voltar</button>
                                {previa.length > 0 && <button onClick={() => setFase(3)} style={{ flex: 1, padding: '8px' }}>Ver prévia ({previa.length})</button>}
                                <button onClick={lerResposta} style={{ flex: 2, padding: '8px' }}>2. Ler resposta e ver a prévia</button>
                            </div>
                        </>
                    )}
                </div>
            )}
        </div>
    );
}

// ============================================================================
// 🔥 O NAVEGADOR COM ÍNDICE RÁPIDO 🔥
// ============================================================================
export function ElementosNavegacaoLivro() {
    const ctx = useElementosForm();
    if (!ctx) return null;
    const { abaAtual, setAbaAtual, cancelarEdicaoElem, abasDinamicas } = ctx;

    const chaves = Object.keys(abasDinamicas);
    const indexAtual = chaves.indexOf(abaAtual);
    const total = chaves.length;

    const irPara = (novoIndex) => {
        if (novoIndex >= 0 && novoIndex < total) {
            setAbaAtual(chaves[novoIndex]);
            cancelarEdicaoElem();
        }
    };

    const dadosAba = abasDinamicas[abaAtual];

    return (
        <div className="el-capitulos">
            <button type="button" className="el-capitulo-passo" onClick={() => irPara(indexAtual - 1)} disabled={indexAtual === 0} aria-label="Capítulo anterior">
                ⮜ <span className="el-capitulo-passo-texto">Anterior</span>
            </button>

            <div className="el-capitulo-centro">
                <select
                    className="el-capitulo-select"
                    value={abaAtual}
                    onChange={(e) => { setAbaAtual(e.target.value); cancelarEdicaoElem(); }}
                    title="Pular para um Capítulo"
                    aria-label="Capítulo"
                >
                    {chaves.map((k, i) => (
                        <option key={k} value={k}>
                            Capítulo {i + 1} de {total}: {abasDinamicas[k].label}
                        </option>
                    ))}
                </select>
                <h2 className="el-capitulo-titulo">
                    <span aria-hidden="true">{dadosAba.icon}</span> {dadosAba.label}
                </h2>
            </div>

            <button type="button" className="el-capitulo-passo" onClick={() => irPara(indexAtual + 1)} disabled={indexAtual === total - 1} aria-label="Próximo capítulo">
                <span className="el-capitulo-passo-texto">Próximo</span> ⮞
            </button>
        </div>
    );
}

// ============================================================================
// AS PÁGINAS COM O BOTÃO CRIAR
// ============================================================================
export function ElementosGrimorio() {
    const ctx = useElementosForm();
    if (!ctx) return FALLBACK;
    const { abaAtual, elemSelecionado, selecionarElemento, minhaFicha, abasDinamicas, criarElementoCustomizado } = ctx;
    const categoriasVisiveis = abasDinamicas[abaAtual]?.categorias || [];

    const handleCriar = () => {
        const nome = window.prompt(`Como se chama o novo Conhecimento/Caminho que quer forjar neste capítulo?`);
        if (nome) criarElementoCustomizado(nome);
    };

    return (
        <div key={abaAtual} className="fade-in el-afinidades">
            {categoriasVisiveis.length === 0 ? (
                <p className="gp-vazio el-centro">Páginas em branco neste capítulo...</p>
            ) : (
                categoriasVisiveis.map(categoria => (
                    <div key={categoria.titulo} className="el-grupo">
                        <h4 className="el-grupo-titulo">{categoria.titulo}</h4>
                        <div className="el-chips">
                            {categoria.itens.map(elem => {
                                const isActive = elem === elemSelecionado;
                                const nivelDom = getNivelDominio(minhaFicha, elem);
                                const domTexto = nivelDom ? `(Nv.${nivelDom})` : '';
                                const corBase = cores[elem] || 'currentColor';
                                const polaridade = getInfoPolaridade(elem);

                                return (
                                    // A cor de cada elemento é dado (cores[elemento]): entra como variável CSS.
                                    <button key={elem} type="button" className={`el-chip${isActive ? ' ativo' : ''}`} aria-pressed={isActive} style={{ '--cor-elemento': corBase }} onClick={() => selecionarElemento(elem)}>
                                        {emogis[elem] || '\u2728'} {elem}
                                        {nivelDom ? <span className="el-chip-nivel">{domTexto}</span> : null}
                                        {polaridade && <span className={`polaridade-selo polaridade-${polaridade.id}`} title={`Polaridade: ${polaridade.nome}`}>{polaridade.icone}</span>}
                                    </button>
                                );
                            })}
                        </div>
                    </div>
                ))
            )}

            {/* 🔥 BOTÃO DE CRIAÇÃO LIVRE 🔥 */}
            <div className="el-centro">
                <button type="button" className="el-forjar" onClick={handleCriar}>
                    + Forjar Novo Conhecimento Neste Capítulo
                </button>
            </div>
        </div>
    );
}

export function ElementosFormMagia() {
    const ctx = useElementosForm();
    if (!ctx) return FALLBACK;
    const {
        elemEditandoId, nomeElem, setNomeElem, descricaoElem, setDescricaoElem, elementosAfetados, setElementosAfetados,
        tipoMecanica, setTipoMecanica, savingAttr, setSavingAttr,
        energiaCombustao, setEnergiaCombustao, allowedEnergies, alcanceQuad, setAlcanceQuad, 
        areaQuad, setAreaQuad, alvosAfetados, setAlvosAfetados, duracaoZona, setDuracaoZona,
        bonusTipo, setBonusTipo, bonusValor, setBonusValor, custoValor, setCustoValor, custoSugerido, limiteDoCusto, custoManual, setCustoManual, custoAutomatico, isMestreElem, custoValorMax, setCustoValorMax, semComoPoder, setSemComoPoder, dadosQtd, setDadosQtd,
        dadosFaces, setDadosFaces, salvarNovoElem, cancelarEdicaoElem, formRef, limiteDados, setLimiteDados, tipoAcao, setTipoAcao, reacaoGatilho, setReacaoGatilho, reacaoEfeito, setReacaoEfeito, reacaoValor, setReacaoValor, elemSelecionado,
        nasceDeElem, setNasceDeElem, requisitosElem, setRequisitosElem, minhaFicha, usoElem, setUsoElem, estadosElem, setEstadosElem, semDefesaElem, setSemDefesaElem
    } = ctx;
    // 🎲 Limite de dados do nível do elemento (core/limiteDados.js).
    const limiteVisto = limiteDoCusto !== undefined ? limiteDoCusto : limiteDados; // o que vale de fato (core/custoPadrao.js)
    const limiteAtual = getLimiteDadosTecnica({ elemento: elemSelecionado, limiteDados: limiteVisto });
    const dadosAtuais = danoMaximoDosDados(dadosQtd, dadosFaces);
    // 💠 Sem teto de nível (Ancestrais, Ki, Nen, Respiração, Portões): o Limite de Dados é a régua do custo padrão, então só o Mestre mexe.
    const limiteDefineCusto = !!custoSugerido && !custoSugerido.faixa.nivel && !custoSugerido.faixa.porCiclo && custoSugerido.faixa.min !== custoSugerido.faixa.max;

    return (
        <div ref={formRef} style={{ border: '1px dashed currentColor', padding: '20px', borderRadius: '8px', background: 'rgba(0,0,0,0.03)' }}>
            <h3 style={{ marginBottom: 15 }}>{elemEditandoId ? `✎ Reescrevendo: ${nomeElem}` : '✎ Escrever Nova Magia'}</h3>
            
            <input type="text" placeholder="Nome do Feitiço/Técnica..." value={nomeElem} onChange={e => setNomeElem(e.target.value)} style={{ width: '100%', fontSize: '1.2em', fontWeight: 'bold' }} />
            
            <textarea placeholder="Descrição e Efeitos Narrativos (A forma como a magia afeta o tecido da realidade...)" value={descricaoElem} onChange={e => setDescricaoElem(e.target.value)} style={{ width: '100%', minHeight: '80px', marginTop: 15, padding: '10px', resize: 'vertical' }} />

            <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(140px, 1fr))', gap: 15, marginTop: 15, borderTop: '1px dotted currentColor', paddingTop: 15 }}>
                <div>
                    <label style={{ display: 'block', fontSize: '0.85em', fontWeight: 'bold', opacity: 0.8 }}>Mecânica Primária</label>
                    <select value={tipoMecanica} onChange={e => setTipoMecanica(e.target.value)} style={{ width: '100%' }}>
                        <option value="ataque">Rolagem de Acerto</option>
                        <option value="saving">Alvo Rola Saving Throw</option>
                        <option value="infusao">Infusão / Buff</option>
                        <option value="suporte">Suporte / Cura</option>
                    </select>
                </div>
                {tipoMecanica === 'saving' && (
                    <div>
                        <label style={{ display: 'block', fontSize: '0.85em', fontWeight: 'bold', opacity: 0.8 }}>Resistência Alvo</label>
                        <select value={savingAttr} onChange={e => setSavingAttr(e.target.value)} style={{ width: '100%' }}>
                            <option value="forca">Força</option><option value="destreza">Destreza</option><option value="constituicao">Constituição</option>
                            <option value="sabedoria">Sabedoria</option><option value="inteligencia">Inteligência</option><option value="stamina">Stamina</option>
                            <option value="carisma">Carisma</option><option value="energiaEsp">Energia Espiritual</option>
                        </select>
                    </div>
                )}
                <div>
                    <label style={{ display: 'block', fontSize: '0.85em', fontWeight: 'bold', opacity: 0.8 }}>Combustível (Energia)</label>
                    <select value={energiaCombustao} onChange={e => setEnergiaCombustao(e.target.value)} style={{ width: '100%' }}>
                        {allowedEnergies.map(opt => <option key={opt.value} value={opt.value}>{opt.label}</option>)}
                    </select>
                </div>
                <div>
                    <label style={{ display: 'block', fontSize: '0.85em', fontWeight: 'bold', opacity: 0.8 }}>Alcance (Q)</label>
                    <input type="number" min="0" step="0.5" value={alcanceQuad} onChange={e => setAlcanceQuad(e.target.value)} style={{ width: '100%', textAlign: 'center' }} />
                </div>
                <div>
                    <label style={{ display: 'block', fontSize: '0.85em', fontWeight: 'bold', opacity: 0.8 }}>Afeta/Consome</label>
                    <input type="text" placeholder="Ex: Fogo, Ilusões" value={elementosAfetados} onChange={e => setElementosAfetados(e.target.value)} style={{ width: '100%' }} />
                </div>
            </div>

            <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(130px, 1fr))', gap: 15, marginTop: 15, borderTop: '1px dotted currentColor', paddingTop: 15 }}>
                <div>
                    <label style={{ display: 'block', fontSize: '0.85em', fontWeight: 'bold', opacity: 0.8 }}>Raio / Área (Q)</label>
                    <input type="number" min="0" step="0.5" value={areaQuad} onChange={e => setAreaQuad(e.target.value)} style={{ width: '100%', textAlign: 'center' }} />
                </div>
                <div>
                    <label style={{ display: 'block', fontSize: '0.85em', fontWeight: 'bold', opacity: 0.8 }}>Filtro de Área</label>
                    <select value={alvosAfetados} onChange={e => setAlvosAfetados(e.target.value)} style={{ width: '100%' }}>
                        <option value="todos">Todos na Área</option>
                        <option value="inimigos">Apenas Inimigos</option>
                        <option value="aliados">Apenas Aliados</option>
                    </select>
                </div>
                <div>
                    <label style={{ display: 'block', fontSize: '0.85em', fontWeight: 'bold', opacity: 0.8 }}>Duração (Turnos)</label>
                    <input type="number" min="0" value={duracaoZona} onChange={e => setDuracaoZona(e.target.value)} style={{ width: '100%', textAlign: 'center' }} />
                </div>
            </div>

            <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(130px, 1fr))', gap: 15, marginTop: 15, borderTop: '1px dotted currentColor', paddingTop: 15 }}>
                <div><label style={{ display: 'block', fontSize: '0.8em', opacity: 0.7 }}>Atributo Bônus</label><select value={bonusTipo} onChange={e => setBonusTipo(e.target.value)} style={{width:'100%'}}>{BONUS_OPTIONS.map(b => <option key={b.value} value={b.value}>{b.label}</option>)}</select></div>
                <div><label style={{ display: 'block', fontSize: '0.8em', opacity: 0.7 }}>Valor Numérico</label><input type="text" value={bonusValor} onChange={e => setBonusValor(e.target.value)} disabled={bonusTipo === 'nenhum'} style={{width:'100%', textAlign:'center'}} /></div>
                <div><label style={{ display: 'block', fontSize: '0.8em', opacity: 0.7 }}>Custo (%)</label><input type="number" value={custoValor} onChange={e => setCustoValor(e.target.value)} disabled={energiaCombustao === 'livre' || !!custoAutomatico || (!!custoSugerido && !isMestreElem)} aria-label="Custo (%)" style={{width:'100%', textAlign:'center'}} />
                    {custoSugerido && energiaCombustao !== 'livre' && <small className="custo-sugerido-dica">{custoManual ? `✋ Custo manual (padrão: ${custoSugerido.custo}%)` : `💠 Automático · ${custoSugerido.faixa.rotulo} ${textoFaixa(custoSugerido.faixa)}${textoBaseCusto(custoSugerido)}`}</small>}
                    {custoSugerido && isMestreElem && energiaCombustao !== 'livre' && setCustoManual && <label className="custo-manual-toggle"><input type="checkbox" checked={!!custoManual} onChange={e => setCustoManual(e.target.checked)} /> ✋ Custo manual (Mestre)</label>}</div>
                <div><label style={{ display: 'block', fontSize: '0.8em', opacity: 0.7 }}>Custo Máx (%)</label><input type="number" min="0" value={custoValorMax} onChange={e => setCustoValorMax(e.target.value)} disabled={energiaCombustao === 'livre'} title="Margem de Custo: do Custo (%) até este máximo. Vale ao conjurar como Poder." style={{width:'100%', textAlign:'center'}} /></div>
                <div><label style={{ display: 'block', fontSize: '0.8em', opacity: 0.7 }}>Como Poder</label><label style={{ fontSize: '0.8em' }}><input type="checkbox" checked={!!semComoPoder} onChange={e => setSemComoPoder(e.target.checked)} /> Vetar</label></div>
                {setSemDefesaElem && tipoMecanica !== 'suporte' && <SemDefesaCampos valor={semDefesaElem} onChange={setSemDefesaElem} titulo="Defesa do alvo" />}
                {setUsoElem && <div><label style={{ display: 'block', fontSize: '0.8em', opacity: 0.7 }}>Como se usa</label><select value={normalizarUsoTecnica(usoElem)} onChange={e => setUsoElem(e.target.value)} title={(USOS_TECNICA.find(u => u.id === normalizarUsoTecnica(usoElem)) || USOS_TECNICA[0]).dica} style={{ width: '100%' }}>{USOS_TECNICA.map(u => <option key={u.id} value={u.id}>{u.rotulo}</option>)}</select></div>}
                <div><label style={{ display: 'block', fontSize: '0.8em', opacity: 0.7 }}>Ação gasta</label><select value={normalizarUsoTecnica(usoElem) === 'infusao' ? 'bonus' : tipoAcao} disabled={normalizarUsoTecnica(usoElem) === 'infusao'} onChange={e => setTipoAcao(e.target.value)} title="Que tipo de Ação custa usar esta técnica (o sistema desconta Ação, Ação Bônus e Reação)" style={{ width: '100%' }}>{TIPOS_ACAO_TECNICA.map(t => <option key={t.id} value={t.id}>{t.rotulo}</option>)}</select></div>
                {tipoAcao === 'reacao' && (<>
                <div><label style={{ display: 'block', fontSize: '0.8em', opacity: 0.7 }}>Reação: quando</label><select value={reacaoGatilho} onChange={ev => setReacaoGatilho(ev.target.value)} title="Quando esta Reação pode ser usada" style={{ width: '100%' }}>{GATILHOS_REACAO.map(x => <option key={x.id} value={x.id}>{x.rotulo}</option>)}</select></div>
                <div><label style={{ display: 'block', fontSize: '0.8em', opacity: 0.7 }}>Reação: efeito</label><select value={reacaoEfeito} onChange={ev => setReacaoEfeito(ev.target.value)} title="O que a Reação faz" style={{ width: '100%' }}>{EFEITOS_REACAO.map(x => <option key={x.id} value={x.id}>{x.rotulo}</option>)}</select></div>
                {efeitoUsaValor(reacaoEfeito) && <div><label style={{ display: 'block', fontSize: '0.8em', opacity: 0.7 }}>Valor ({reacaoEfeito === 'reduzir_dano' ? '%' : reacaoEfeito === 'redirecionar' ? 'quadrados' : '+CA'})</label><input type="number" min="0" value={reacaoValor} onChange={ev => setReacaoValor(ev.target.value)} style={{ width: '100%', textAlign: 'center' }} /></div>}
                </>)}
                <div><label style={{ display: 'block', fontSize: '0.8em', opacity: 0.7 }}>Extra (Qtd Dados)</label><input type="number" value={dadosQtd} onChange={e => setDadosQtd(e.target.value)} style={{width:'100%', textAlign:'center'}} /></div>
                <div><label style={{ display: 'block', fontSize: '0.8em', opacity: 0.7 }}>Extra (Faces)</label><input type="number" value={dadosFaces} onChange={e => setDadosFaces(e.target.value)} style={{width:'100%', textAlign:'center'}} /></div>
                <div><label style={{ display: 'block', fontSize: '0.8em', opacity: 0.7 }}>Limite de Dados (dano)</label><input type="number" min="0" value={limiteDefineCusto && !isMestreElem ? limiteVisto : limiteDados} onChange={e => setLimiteDados(e.target.value)} disabled={limiteDefineCusto && !isMestreElem} placeholder={limiteAtual ? String(limiteAtual) : 'sem limite'} title="Dano máximo vindo só dos dados (qtd x faces). Vazio usa o padrão do nível do elemento." style={{width:'100%', textAlign:'center'}} /></div>

            </div>
            
            {limiteAtual ? (<p className="limite-dados-aviso" data-excedeu={dadosAtuais > limiteAtual ? 'sim' : 'nao'}>🎲 Dados: {dadosAtuais} de {limiteAtual} de dano máximo{dadosAtuais > limiteAtual ? ' — acima do limite, os dados excedentes serão cortados.' : '.'}</p>) : null}

            {/* 🌳 Origem e Requisitos (core/requisitosHabilidade.js) */}
            {setNasceDeElem && setRequisitosElem && (
                <details className="origem-req-tecnica">
                    <summary>🌳 Origem e Requisitos{(nasceDeElem || (requisitosElem || []).length) ? ' ●' : ''}</summary>
                    <OrigemRequisitosCampos ficha={minhaFicha} chaveAtual={elemEditandoId !== null && elemEditandoId !== undefined ? `tecnica:${elemEditandoId}` : ''} origem={nasceDeElem} setOrigem={setNasceDeElem} requisitos={requisitosElem} setRequisitos={setRequisitosElem} />
                </details>
            )}

            {/* 🩸 Estados (debuffs) que a magia aplica em quem for atingido (core/estadosGolpe.js) — o mesmo editor do cartão. */}
            {setEstadosElem && (
                <details className="origem-req-tecnica estados-form-tecnica">
                    <summary>🩸 Estados (debuffs){(estadosElem || []).length ? ` (${estadosElem.length})` : ''}</summary>
                    <p className="descricoes-ataque-dica">Estados negativos que esta magia aplica em quem for atingido. O alvo pode resistir com um teste, contra uma CD ou contra o seu teste. Reflexo, Suporte e Ao acertar ficam no cartão, aba ⚔️ Combate.</p>
                    <ListaAplicaEstados lista={estadosElem} onChange={setEstadosElem} />
                </details>
            )}

            <div style={{ display: 'flex', gap: 10, marginTop: 20 }}>
                <button onClick={salvarNovoElem} style={{ flex: 1, padding: '10px' }}>{elemEditandoId ? '✍️ Concluir Revisão' : '📜 Gravar no Grimório'}</button>
                {elemEditandoId && <button onClick={cancelarEdicaoElem} style={{ padding: '10px', width: '100px', opacity: 0.8 }}>Cancelar</button>}
            </div>
        </div>
    );
}

export function ElementosMagiaCard({ magia }) {
    const ctx = useElementosForm();
    const isMestreCartao = useStore(s => s.isMestre);
    // 🛠️ Técnica que a Sexta-Feira acabou de montar: pisca e vem para o meio da tela (core/destaqueSexta.js).
    const destaqueSexta = useStore(s => s.destaqueSexta);
    // 📖 Seção aberta do cartão (core/grimorioCartao.js): Resumo, Combate ou Gerenciar.
    const [abaCartao, setAbaCartao] = useState('resumo');

    if (!ctx) return null;
    const { toggleEquiparElem, editarElem, deletarElem, profGlobal, getModificadorDoisDigitos, minhaFicha, elementosInatos, liberarRequisitosElem } = ctx;

    const elemText = magia.elemento || 'Neutro';
    // ⇄ Energia que paga a técnica agora (flexível = a última escolha; core/energiaTecnica.js).
    const energiaAtiva = energiaDaTecnica(minhaFicha, magia);
    const isInato = elementosInatos.includes(elemText.toLowerCase().trim());

    // 🎓 Antes lia ficha.dominios.elementais[elemText] — um caminho aninhado que nunca tinha
    // nenhuma UI escrevendo nele (resíduo de uma estrutura antiga, sempre 0/sem efeito). Agora lê
    // o MESMO Domínio real da Hierarquia (página 3 da Ficha) que já alimenta Overcharge/Fadiga/
    // Resistência Elemental em Poderes — ver core/dominios.js.
    const nivelDom = getNivelDominio(minhaFicha, elemText);
    const infoDom = NIVEIS_DOMINIO[nivelDom];

    // 🛡️ Quanto esse Domínio protege o personagem quando ELE é o alvo de um golpe deste elemento:
    // Resistência (desconto de Fadiga em golpes de Overcharge/combate) e Redução de Dano bruto
    // (calcularReducaoDanoElemental) — mostrado no "melhor caso" (contra um atacante sem nenhum
    // Domínio, nível 0), já que a redução real depende do Domínio de quem golpeia (ver
    // core/dominios.js > calcularReducaoDanoElemental).
    const resistenciaPct = Math.round(getFracaoDominio(minhaFicha, elemText) * 100);
    const reducaoDanoMaxPct = Math.round(calcularReducaoDanoElemental(nivelDom, 0) * 100);

    // 🎚️ As magias seguem o Domínio do elemento (core/dominios.js > custoMagiaComDominio): maestria = % do Domínio
    // e o custo cai junto (custo × (1 − %)); Domínio Absoluto (nível 9+) segue com Custo ZERO. É o MESMO custo que o combate cobra.
    const custoDom = custoMagiaComDominio(minhaFicha, magia, isInato);
    const pctDom = custoDom.pct;

    const isEquipped = magia.equipado;
    const corPura = cores[elemText] || 'currentColor';

    const bTipo = magia.bonusTipo || 'nenhum';
    const propText = bTipo === 'nenhum' ? 'Básico' : bTipo.replace('_', ' ').toUpperCase();
    const bValorStr = bTipo === 'nenhum' ? '' : `: ${bTipo.includes('mult_') ? 'x' : '+'}${magia.bonusValor || 0}`;
    
    const descontoDom = custoDom.base > 0 && custoDom.fator < 1 ? ` · −${Math.round((1 - custoDom.fator) * 100)}% pelo Domínio` : '';
    let txtCusto = `${custoDom.custo}% (${energiaAtiva?.toUpperCase()})${descontoDom}${tecnicaEhFlexivel(magia) ? ' · ⇄ flexível' : ''}`;
    if (isInato) txtCusto = `Livre (Ressonância Inata)`;
    else if (custoDom.base <= 0) txtCusto = `Livre`;
    else if (custoDom.absoluto) txtCusto = `Livre (Domínio Absoluto)`;

    const mec = magia.tipoMecanica || 'ataque';
    const alvoStr = magia.alvosAfetados === 'inimigos' ? 'Inimigos' : magia.alvosAfetados === 'aliados' ? 'Aliados' : 'Todos';
    
    let regente = 'inteligencia';
    let modBase = 0;
    if (energiaAtiva === 'corpo') {
        const modForca = getModificadorDoisDigitos('forca');
        const modDestreza = getModificadorDoisDigitos('destreza');
        modBase = Math.max(modForca, modDestreza);
    } else {
        const energiaToAttr = { 'mana': 'inteligencia', 'aura': 'energiaEsp', 'chakra': 'stamina', 'pontosVitais': 'constituicao', 'pontosMortais': 'inteligencia', 'livre': 'inteligencia', 'flexivel': 'inteligencia' };
        regente = energiaToAttr[energiaAtiva || 'mana'] || 'inteligencia';
        modBase = getModificadorDoisDigitos(regente);
    }

    // CD exibida já inclui debuffs de CD (Ao acertar > Enfraquece o alvo > CD), que são buffs temporários negativos.
    // ⚠️ AVISO: o debuff só aparece AQUI (card de magia). Outros pontos que calculam/mostram a CD (painel de Acerto/Defesa, rolagens, Sexta-Feira) podem usar a CD sem o debuff:
    // ao mudar a regra, procure todos os usos de 'cd' e unifique em uma função pura de core/ (hoje não há fonte única).
    const cd = 8 + modBase + profGlobal + bonusBuffTemporario(minhaFicha, 'cd');
    const bonusAcerto = modBase + profGlobal;

    const destacada = ehDestaque(destaqueSexta, 'ataquesElementais', magia.id);
    const abas = ABAS_CARTAO.filter(a => ['resumo', 'combate', 'gerenciar'].includes(a.id));
    const painel = (id) => `gp-painel${abaCartao === id ? '' : ' gp-painel--oculto'}`;
    return (
        // A cor do elemento é dado (cores[elemento]): entra como variável CSS, o resto vem das classes do cartão.
        <article className={`grimorio-poder gp-card gp-card--tecnica${isEquipped ? ' ativo' : ''}${destacada ? ' destaque-sexta' : ''}`}
            ref={destacada ? rolarAteODestaque : undefined} style={{ '--cor-elemento': corPura }} aria-label={magia.nome || 'Magia'}>

            <header className="gp-cab">
                <div className="gp-cab-texto">
                    <h3 className="gp-nome gp-nome--elemento">
                        {emogis[elemText] || '\u2728'} {magia.nome || 'Magia'}
                    </h3>
                    <div className="gp-selos">
                        <span className="grimorio-selo gp-selo-elemento">{elemText}{isInato ? ' · inato' : ''}</span>
                        {magia.uso === 'infusao' && <span className="uso-habilidade-selo" title="Desequipa sozinha quando o golpe termina">✨ Infusão: Ação Bônus, vale 1 golpe</span>}
                        {itemAnulado(minhaFicha, 'ataquesElementais', magia.id) && <span className="grimorio-selo gp-selo-anulado" title={`${motivoItemAnulado(minhaFicha, 'ataquesElementais', magia)} Não é preparada nem entra no golpe.`}>🚫 Anulada por enquanto</span>}
                        {(magia.marcas || []).includes('selo') && <span className="grimorio-selo" title="Golpe com marca Selo">🔏 Selo</span>}
                    </div>
                </div>
                <div className="gp-cab-acoes">
                    <button type="button" className={`btn-neon grimorio-btn gp-btn-elemento${isEquipped ? ' ativo' : ''}`} aria-pressed={!!isEquipped} onClick={() => toggleEquiparElem(magia.id)}>
                        {isEquipped ? '★ MEMORIZADA' : 'Preparar Magia'}
                    </button>
                </div>
            </header>

            <RequisitosNoCartao item={magia} tipo="tecnica" ficha={minhaFicha} isMestre={!!isMestreCartao} aoLiberar={liberarRequisitosElem} />

            {magia.descricao && <p className="gp-descricao">"{magia.descricao}"</p>}

            <div className="gp-abas" role="group" aria-label={`Seções de ${magia.nome || 'Magia'}`}>
                {abas.map(a => (
                    <button key={a.id} type="button" aria-pressed={abaCartao === a.id} className={`gp-aba${abaCartao === a.id ? ' ativa' : ''}`} onClick={() => setAbaCartao(a.id)}>
                        <span aria-hidden="true">{a.icone}</span> {a.rotulo}
                    </button>
                ))}
            </div>

            <section className={painel('resumo')} aria-label="Resumo">
                {/* 📋 Ficha técnica (core/fichaTecnica.js): Dados, Custo, Alcance, Área… em blocos; a regra especial no fim. */}
                <FichaTecnica
                    blocos={blocosDaTecnica(magia, { custoTexto: txtCusto })}
                    efeitos={(magia.efeitos || []).map(e => (e ? resumirEfeitoParaCartao(e) : '')).filter(Boolean)}
                    passivos={(magia.efeitosPassivos || []).map(e => (e ? resumirEfeitoParaCartao(e) : '')).filter(Boolean)}
                    estados={etiquetasDeEstados(magia.aplicaEstados)}
                    regra={magia.notasIA || ''}
                    vazio="Sem efeito numérico extra."
                />
                <div className="gp-linha-info gp-execucao">
                    <strong>Execução:</strong> {mec.toUpperCase()} {mec === 'saving' ? `(CD ${cd} - ${magia.savingAttr?.toUpperCase()})` : mec === 'ataque' ? `(+${bonusAcerto} Acerto)` : ''}
                    {/* Área e Zona já estão nos blocos da ficha técnica: aqui só quem a área atinge. */}
                    {magia.areaQuad > 0 && <span> · <strong>Alvos:</strong> {alvoStr}</span>}
                    {magia.elementosAfetados && <span> · <strong>Reage com:</strong> {magia.elementosAfetados}</span>}
                    <span> · <strong>Bônus:</strong> {propText}{bValorStr}</span>
                </div>

                {/* 🎚️ Maestria desta magia = % do Domínio do elemento (página 3; só o Mestre ajusta). */}
                <div className="gp-dominio" style={{ '--cor-dominio': infoDom ? infoDom.cor : 'currentColor' }}>
                    <span className="gp-dominio-titulo">
                        Maestria {pctDom}% · segue o Domínio de {elemText}{infoDom ? ` (Nv. ${nivelDom} - ${infoDom.nome})` : ' (sem Domínio)'}
                    </span>
                    <div className="forca-mini-barra gp-dominio-barra" role="progressbar" aria-label={`Maestria de ${magia.nome || 'Magia'}`} aria-valuemin={0} aria-valuemax={100} aria-valuenow={pctDom}>
                        <span style={{ width: `${pctDom}%` }} />
                    </div>
                    {infoDom && <span className="gp-dominio-desc">{infoDom.desc}</span>}
                    {nivelDom > 0 && (
                        <span className="gp-dominio-desc">
                            🛡️ Resistência a {elemText}: <strong>{resistenciaPct}%</strong>
                            {' '}| Redução de Dano (máx., vs. Domínio 0): <strong>{reducaoDanoMaxPct}%</strong>
                        </span>
                    )}
                </div>
            </section>

            <section className={painel('combate')} aria-label="Combate">
                <DescricoesAtaqueEditor colecao="ataquesElementais" itemId={magia.id} />
                <TiposDanoEditor colecao="ataquesElementais" itemId={magia.id} />
                <MarcasEditor colecao="ataquesElementais" itemId={magia.id} />
                <DadoPorAlvoEditor colecao="ataquesElementais" itemId={magia.id} />
                                <SeBloqueadoEditor colecao="ataquesElementais" itemId={magia.id} />
                                <DadoPorCustoEditor colecao="ataquesElementais" itemId={magia.id} />
                <GenjutsuEditor colecao="ataquesElementais" itemId={magia.id} />
                <EstadosGolpeEditor colecao="ataquesElementais" itemId={magia.id} comReflexo />
                <SuporteEditor colecao="ataquesElementais" itemId={magia.id} />
                <AoAcertarEditor colecao="ataquesElementais" itemId={magia.id} />
            </section>

            <section className={`${painel('gerenciar')} gp-gerenciar`} aria-label="Gerenciar">
                <div className="grimorio-poder-acoes-linha">
                    <button type="button" className="btn-neon grimorio-btn grimorio-btn--sm" onClick={() => editarElem(magia.id)}>Reescrever</button>
                    <button type="button" className="btn-neon btn-red grimorio-btn grimorio-btn--sm" onClick={() => deletarElem(magia.id)}>Rasgar</button>
                </div>
                <EnsinarBotao tipo="tecnica" item={magia} />
            </section>
        </article>
    );
}

export function ElementosMagiaLista() {
    const ctx = useElementosForm();
    if (!ctx) return FALLBACK;
    const { elemSelecionado, magiasDoGrupo, magiasConjuradasOutros } = ctx;

    return (
        <div className="grimorio-lista el-lista">
            <RascunhoSexta campo="ataquesElementais" />
            {magiasDoGrupo.length > 0 ? (
                <>
                    <h3 className="el-lista-titulo">
                        {emogis[elemSelecionado] || '\u2728'} Pergaminhos de {elemSelecionado} <span className="grimorio-pasta-total">({magiasDoGrupo.length})</span>
                    </h3>
                    {magiasDoGrupo.map(p => <ElementosMagiaCard key={p.id} magia={p} />)}
                </>
            ) : (
                <p className="grimorio-vazio">Nenhum escrito ou técnica mágica de {elemSelecionado} foi encontrado neste capítulo...</p>
            )}

            {magiasConjuradasOutros.length > 0 && (
                <>
                    <h3 className="el-lista-titulo el-lista-titulo--outras">
                        Outras Magias Preparadas
                    </h3>
                    {magiasConjuradasOutros.map(p => <ElementosMagiaCard key={p.id} magia={p} />)}
                </>
            )}
        </div>
    );
}

// ➕ Formulário de Técnica recolhido quando o elemento aberto já tem Técnicas (components/shared/FormularioRecolhivel.jsx).
export function ElementosFormRecolhivel() {
    const ctx = useElementosForm();
    if (!ctx) return <ElementosFormMagia />;
    return (
        <FormularioRecolhivel
            rotulo={`Criar Técnica de ${ctx.elemSelecionado || 'elemento'}`}
            forcarAberto={!(ctx.magiasDoGrupo || []).length || !!String(ctx.nomeElem || '').trim() || !!String(ctx.descricaoElem || '').trim()}
            editando={!!ctx.elemEditandoId}
        >
            <ElementosFormMagia />
        </FormularioRecolhivel>
    );
}
