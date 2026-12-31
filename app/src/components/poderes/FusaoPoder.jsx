import React, { useMemo, useState } from 'react';
import useStore from '../../stores/useStore';
import { useFichaAtiva, useCallSaveAtivo } from '../Ficha Def/FichaAlvoContext';
import { CATEGORIAS_PODER, idCategoriaPoder } from '../../core/categoriasPoder';
import { opcoesDeOrigem } from '../../core/requisitosHabilidade';
import { resumirEfeitoParaCartao } from '../../core/efeitoResumo';
import {
    LIMITE_NOME_FUSAO, MAX_ORIGENS_FUSAO, MIN_ORIGENS_FUSAO, atualizarFusao, categoriasDaFusao, criarFusao, definirFusaoPerfeita, definirValorImperfeita, itensParaFundir, lerFusao, previaFusao,
} from '../../core/fusao';
import { multiplicadoresDaFusao, valorManualValido } from '../../core/fusaoConta';

const categoriaDe = (p) => CATEGORIAS_PODER.find(c => c.id === idCategoriaPoder(p.categoria));

function ListaEfeitos({ titulo, efeitos }) {
    return (
        <div className="fusao-previa-lado">
            <b>{titulo}</b>
            <ul>{efeitos.map((e, i) => <li key={i}>{e.nome ? `${e.nome}: ` : ''}{resumirEfeitoParaCartao(e)}</li>)}</ul>
        </div>
    );
}

// 🔀 Junta Formas, Poderes e Habilidades num item novo (core/fusao.js). Fica no topo da lista do Grimório.
export function FusaoPainel() {
    const { ficha, updateFicha } = useFichaAtiva();
    const callSave = useCallSaveAtivo();
    const adicionarAviso = useStore(s => s.adicionarAviso);
    const [aberto, setAberto] = useState(false);
    const [ids, setIds] = useState([]);
    const [nome, setNome] = useState('');
    const [categoria, setCategoria] = useState('forma');
    const [origem, setOrigem] = useState('');

    const itens = useMemo(() => itensParaFundir(ficha), [ficha]);
    const previa = useMemo(() => (aberto ? previaFusao(ficha, ids) : null), [aberto, ficha, ids]);
    const origens = useMemo(() => (aberto ? opcoesDeOrigem(ficha) : []), [aberto, ficha]);
    if (itens.length < MIN_ORIGENS_FUSAO) return null;

    const escolhidos = itens.filter(p => ids.includes(String(p.id)));
    const possiveis = categoriasDaFusao(escolhidos);
    const categorias = CATEGORIAS_PODER.filter(c => possiveis.includes(c.id));
    const categoriaValida = possiveis.includes(categoria) ? categoria : possiveis[0];
    const alternar = (id) => setIds(atual => (atual.includes(id) ? atual.filter(x => x !== id) : [...atual, id]));
    const fechar = () => { setAberto(false); setIds([]); setNome(''); setCategoria('forma'); setOrigem(''); };
    const fundir = () => {
        let r = { ok: false, motivo: 'Não foi possível gravar: o personagem aberto não existe mais.' };
        updateFicha((f) => { r = criarFusao(f, { ids, nome, categoria: categoriaValida, nasceDe: origens.find(o => o.valor === origem)?.origem || null }); });
        if (!r.ok) { adicionarAviso?.(r.motivo, 'alerta'); return; }
        callSave();
        adicionarAviso?.(`🔀 "${nome.trim()}" criada em ${CATEGORIAS_PODER.find(c => c.id === categoriaValida)?.nome || 'Formas'}. Nasce Imperfeita e desligada.`, 'info');
        fechar();
    };

    return (
        <div className="fusao-painel">
            <button type="button" className="hab-titulo" aria-expanded={aberto} onClick={() => (aberto ? fechar() : setAberto(true))}>{aberto ? '▼' : '▶'} 🔀 Fundir Poderes e Formas</button>
            {aberto && (
                <div className="hab-form">
                    <p className="grimorio-form-dica hab-form-largo">Escolha de {MIN_ORIGENS_FUSAO} a {MAX_ORIGENS_FUSAO}. Entram os efeitos ativos, na Forma e no estágio de agora. Os originais continuam na ficha, mas não ficam ligados junto com a Fusão. Depois, para mudar um valor, mude o original e refaça a Fusão; o que você acrescentar à mão vale nos dois estados.</p>
                    <div className="hab-form-largo fusao-itens" role="group" aria-label="Itens para fundir">
                        {itens.map((p) => {
                            const id = String(p.id);
                            const marcado = ids.includes(id);
                            return (
                                <label key={id} className={`fusao-item${marcado ? ' marcado' : ''}`}>
                                    <input type="checkbox" checked={marcado} disabled={!marcado && escolhidos.length >= MAX_ORIGENS_FUSAO} onChange={() => alternar(id)} />
                                    <span aria-hidden="true">{categoriaDe(p)?.icone || '✨'}</span> {p.nome || 'Sem nome'}
                                </label>
                            );
                        })}
                    </div>
                    <label>Nome da Fusão
                        <input className="input-neon" type="text" maxLength={LIMITE_NOME_FUSAO} value={nome} onChange={e => setNome(e.target.value)} placeholder="Ex: Mergulho Duplo" />
                    </label>
                    <label>Vira
                        <select className="input-neon" value={categoriaValida} onChange={e => setCategoria(e.target.value)}>
                            {categorias.map(c => <option key={c.id} value={c.id}>{c.singular}</option>)}
                        </select>
                    </label>
                    <label>Nasce de
                        <select className="input-neon" value={origem} onChange={e => setOrigem(e.target.value)}>
                            <option value="">Nada</option>
                            {origens.map(o => <option key={o.valor} value={o.valor}>{o.nome}</option>)}
                        </select>
                    </label>
                    {ids.length >= MIN_ORIGENS_FUSAO && previa?.motivo && <p className="hab-form-largo fusao-motivo" role="alert">{previa.motivo}</p>}
                    {previa?.itens && (
                        <div className="hab-form-largo fusao-previa">
                            <ListaEfeitos titulo="Imperfeita" efeitos={previa.imperfeita} />
                            <ListaEfeitos titulo="Perfeita (o Mestre libera)" efeitos={previa.perfeita} />
                        </div>
                    )}
                    <div className="hab-form-largo hab-acoes">
                        <button type="button" className="btn-neon btn-green" disabled={!previa?.itens || !nome.trim()} onClick={fundir}>🔀 Fundir</button>
                        <button type="button" className="btn-neon" onClick={fechar}>Cancelar</button>
                    </div>
                </div>
            )}
        </div>
    );
}

// Valor da Imperfeita posto à mão. Grava ao sair do campo ou com Enter; vazio volta para a soma.
// Decimal com vírgula na tela: com ponto, "2.125" seria lido como milhar.
const paraTela = (v) => String(v ?? '').replace('.', ',');
function ValorImperfeita({ mult, aoGravar }) {
    const [texto, setTexto] = useState(paraTela(mult.manual));
    const { atributo, propriedade, quando } = mult.efeito;
    const [visto, setVisto] = useState(mult.manual);
    if (visto !== mult.manual) { setVisto(mult.manual); setTexto(paraTela(mult.manual)); }
    const gravar = () => {
        const n = valorManualValido(texto);
        const igual = texto.trim() === '' ? mult.manual === null : n !== null && String(n) === mult.manual;
        if (igual || !aoGravar(mult.chave, texto, mult.chaveAntiga)) setTexto(paraTela(mult.manual));
    };
    return (
        <label className="fusao-valor" title="Vale só enquanto a Fusão está Imperfeita. Vazio = soma automática. Não vale nos estágios com efeitos próprios. A Perfeita continua multiplicando os valores das origens.">
            {String(atributo || '').replace(/_/g, ' ').toUpperCase()} {String(propriedade || '').toUpperCase()}{quando && quando !== 'sempre' ? ` (quando ${String(quando).replace(/[_:]/g, ' ')})` : ''} na Imperfeita: x
            <input className="input-neon" type="text" inputMode="decimal" value={texto} placeholder={paraTela(mult.automatico)}
                onChange={e => setTexto(e.target.value)} onBlur={gravar} onKeyDown={e => { if (e.key === 'Enter') e.currentTarget.blur(); }} />
        </label>
    );
}

// No cartão da Fusão: de onde veio, o estado, e os botões (a Perfeita é só do Mestre).
export function FusaoNoCartao({ poder }) {
    const { ficha, updateFicha } = useFichaAtiva();
    const callSave = useCallSaveAtivo();
    const isMestre = useStore(s => s.isMestre);
    const adicionarAviso = useStore(s => s.adicionarAviso);
    const fusao = useMemo(() => lerFusao(poder), [poder]);
    const multiplicadores = useMemo(() => multiplicadoresDaFusao(poder), [poder]);
    if (!fusao || !ficha) return null;
    const perfeita = !fusao.perfeita;
    const liberar = () => { updateFicha((f) => { definirFusaoPerfeita(f, poder.id, perfeita); }); callSave(); };
    const gravarValor = (chave, valor, chaveAntiga) => {
        let ok = false;
        updateFicha((f) => { ok = definirValorImperfeita(f, poder.id, chave, valor, chaveAntiga); });
        if (ok) callSave();
        else adicionarAviso?.('Digite um número a partir de 1, ou deixe vazio para somar.', 'alerta');
        return ok;
    };
    const atualizar = () => {
        if (!window.confirm(`Refazer "${poder.nome}" com os valores de agora de ${fusao.origens.map(o => o.nome).join(' e ')}?\n\nO que você acrescentou à mão na Fusão continua, inclusive o valor da Imperfeita.`)) return;
        let ok = false;
        updateFicha((f) => { ok = atualizarFusao(f, poder.id); });
        if (ok) callSave();
        else adicionarAviso?.('Não dá para refazer: um dos itens da Fusão não está mais na ficha, virou Singularidade ou tem o mesmo nome de outro.', 'alerta');
    };
    return (
        <div className="fusao-cartao">
            <span className="hab-selo">🔀 Fusão {fusao.perfeita ? 'Perfeita' : 'Imperfeita'}: {fusao.origens.map(o => o.nome).join(' + ')}</span>
            {!fusao.perfeita && multiplicadores.map(m => <ValorImperfeita key={m.chave} mult={m} aoGravar={gravarValor} />)}
            <span className="hab-acoes">
                {isMestre && <button type="button" className={`btn-neon ${perfeita ? 'btn-gold' : ''}`} onClick={liberar}>{perfeita ? '✨ Liberar Fusão Perfeita' : 'Voltar para Imperfeita'}</button>}
                <button type="button" className="btn-neon" onClick={atualizar}>🔄 Refazer com os valores de agora</button>
            </span>
        </div>
    );
}
