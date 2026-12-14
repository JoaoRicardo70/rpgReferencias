import React, { useCallback, useMemo, useRef, useState } from 'react';
import useStore, { sanitizarNome } from '../../stores/useStore';
import { listarFormas, maximoDeEstagios, apararCapacidade, liberacaoNecessaria, motivoSemAcessoDeRaca, ehNpcFicha as ehNpc } from '../../core/concessaoCapacidades';
import { jogadorJaTem } from '../../core/registroCapacidades';
import { listarHabilidades } from '../../core/habilidadesPoder';
import { darCapacidade, ensinarCapacidade } from '../../services/concessaoCapacidades';
import { derivadasDe } from '../../core/requisitosHabilidade';
import { poderEhCopiavel } from '../../core/categoriasPoder';

// 🎁 Painel "Dar / Ensinar" de um item do Grimório Supremo (só Mestre/Co-Mestre).
const NIVEL_PADRAO = 50;

export default function ConcederPainel({ cap }) {
    const personagens = useStore(s => s.personagens);
    const meuNome = useStore(s => s.meuNome);
    const minhaFicha = useStore(s => s.minhaFicha);
    const cenario = useStore(s => s.cenario);
    const formas = useMemo(() => (cap.tipo === 'poder' ? listarFormas(cap.item) : []), [cap]);
    const habilidades = useMemo(() => (cap.tipo === 'poder' ? listarHabilidades(cap.item) : []), [cap]);
    const estagioMax = useMemo(() => (cap.tipo === 'poder' ? maximoDeEstagios(cap.item) : null), [cap]);
    const [alvos, setAlvos] = useState([]);
    const [nivel, setNivel] = useState(NIVEL_PADRAO);
    // Por padrão vão todas as Formas e todos os Modos: aqui ficam só os DESMARCADOS.
    const [fora, setFora] = useState({});
    const [estagio, setEstagio] = useState('');
    const [confirmar, setConfirmar] = useState(null); // { acao, avisos, excecao }
    const [resultado, setResultado] = useState('');
    const [ocupado, setOcupado] = useState(false);
    const trava = useRef(false);

    const eu = sanitizarNome(meuNome);
    const fichaDe = useCallback((n) => (n === eu ? minhaFicha : (personagens || {})[n]), [eu, minhaFicha, personagens]);
    // 🌳 As que nascem desta na ficha do dono (core/requisitosHabilidade.js): vão junto por padrão (desmarcar = fica).
    const derivadas = useMemo(() => {
        if (cap.ehModelo || !cap.item || cap.item.id === undefined) return [];
        const fichaDono = fichaDe(cap.dono);
        return derivadasDe(fichaDono, cap.tipo === 'tecnica' ? 'tecnica' : 'poder', cap.item.id).filter(d => d.tipo !== 'poder' || poderEhCopiavel(d.item));
    }, [cap, fichaDe]);
    const nomes = useMemo(
        () => Object.keys(personagens || {}).filter(n => n !== cap.dono && personagens[n]).sort((a, b) => Number(ehNpc(personagens[a])) - Number(ehNpc(personagens[b])) || a.localeCompare(b, 'pt-BR')),
        [personagens, cap.dono]
    );

    const alternarAlvo = (n) => { setConfirmar(null); setAlvos(a => (a.includes(n) ? a.filter(x => x !== n) : [...a, n])); };
    const alternarFora = (chave) => { setConfirmar(null); setFora(f => ({ ...f, [chave]: !f[chave] })); };

    const itemEscolhido = () => {
        const escolha = { estagioMaximo: estagio, habilidadesFora: habilidades.filter(h => fora[`h${h.id}`]).map(h => h.id) };
        if (formas.length > 0) {
            escolha.formas = {};
            formas.forEach((f) => {
                if (fora[`f${f.indice}`]) return;
                escolha.formas[f.indice] = f.modos.length > 1 ? f.modos.filter(m => !fora[`f${f.indice}m${m.indice}`]).map(m => m.indice) : true;
            });
        }
        return apararCapacidade(cap.item, cap.tipo, escolha);
    };

    const executar = async (acao, excecaoConfirmada) => {
        if (trava.current) return; // duplo clique não dá duas vezes
        trava.current = true;
        setOcupado(true);
        setConfirmar(null);
        try {
            const dados = { cap, item: itemEscolhido(), nivel: String(nivel).trim() === '' ? NIVEL_PADRAO : nivel, alvos, excecaoConfirmada };
            const r = await (acao === 'dar' ? darCapacidade(dados) : ensinarCapacidade(dados));
            // As derivadas marcadas vão para quem recebeu a principal; a ligação entre elas vai pelo nome.
            let derivadasFeitas = 0;
            const falhasDerivadas = [];
            for (const d of derivadas.filter(x => !fora[`d${x.tipo}${x.item.id}`])) {
                if (r.dados.length === 0) break;
                const capD = { chave: `${cap.chave}>${d.tipo}:${d.item.id}`, dono: cap.dono, ehNpc: cap.ehNpc, ehModelo: cap.ehModelo, tipo: d.tipo, item: d.item, nome: String(d.item.nome || '').trim() };
                const rd = await (acao === 'dar' ? darCapacidade : ensinarCapacidade)({ cap: capD, item: d.item, nivel: dados.nivel, alvos: r.dados, excecaoConfirmada, semFeed: true });
                derivadasFeitas += rd.dados.length > 0 ? 1 : 0;
                rd.falhas.forEach(f => falhasDerivadas.push(`${capD.nome} para ${f.nome} (${f.erro})`));
            }
            const partes = [];
            if (derivadasFeitas > 0) partes.push(`🌳 +${derivadasFeitas} derivada(s).`);
            if (falhasDerivadas.length > 0) partes.push(`Derivadas que não foram: ${falhasDerivadas.join('; ')}.`);
            if (r.dados.length) partes.push(`${acao === 'dar' ? '✔ Entregue a' : '✔ Oferta enviada a'} ${r.dados.join(', ')}.`);
            if (r.falhas.length) partes.push(`Não foi: ${r.falhas.map(f => `${f.nome} (${f.erro})`).join('; ')}.`);
            setResultado(partes.join(' '));
            setAlvos([]);
        } catch (e) {
            setResultado('Não consegui concluir (sem conexão ou o servidor recusou). Confira as fichas antes de repetir.');
        } finally {
            trava.current = false;
            setOcupado(false);
        }
    };

    // Antes de agir, avisa o que será liberado na ficha e as exceções de Raça.
    const pedir = (acao) => {
        setResultado('');
        const item = itemEscolhido();
        const avisos = [];
        let excecao = false;
        alvos.forEach((n) => {
            const ficha = fichaDe(n);
            if (!ficha || jogadorJaTem(ficha, cap) || (acao === 'ensinar' && ehNpc(ficha))) return;
            const liberacao = liberacaoNecessaria(item, cap.tipo, ficha);
            if (liberacao) avisos.push(`${n}: ${liberacao.rotulo} será liberado na ficha.`);
            if (acao === 'dar' && motivoSemAcessoDeRaca({ item, tipo: cap.tipo, ficha, dono: cap.dono, fichaDono: fichaDe(cap.dono), cenario, liberacao })) {
                excecao = true;
                avisos.push(`${n}: a Raça não dá acesso; será concedida como exceção.`);
            }
        });
        if (avisos.length > 0) setConfirmar({ acao, avisos, excecao });
        else executar(acao, false);
    };

    return (
        <div className="conceder-painel">
            <div className="registro-liberar" role="group" aria-label="Quem vai receber">
                {nomes.map(n => {
                    const tem = jogadorJaTem(fichaDe(n), cap);
                    return (
                        <button key={n} type="button" className={`registro-chip${alvos.includes(n) ? ' ativo' : ''}`} aria-pressed={alvos.includes(n)} disabled={tem} title={tem ? 'Já tem' : undefined} onClick={() => alternarAlvo(n)}>
                            {ehNpc(personagens[n]) ? '👹 ' : ''}{n}{tem ? ' ✔' : ''}
                        </button>
                    );
                })}
                {nomes.length === 0 && <span className="registro-vazio">Ninguém para receber.</span>}
            </div>

            {formas.length > 0 && (
                <fieldset className="conceder-formas">
                    <legend>Formas que vão</legend>
                    {formas.map(f => (
                        <div key={f.indice} className="conceder-forma">
                            <label><input type="checkbox" checked={!fora[`f${f.indice}`]} onChange={() => alternarFora(`f${f.indice}`)} /> {f.nome}</label>
                            {f.modos.length > 1 && !fora[`f${f.indice}`] && (
                                <div className="conceder-modos">
                                    {f.modos.map(m => (
                                        <label key={m.indice}><input type="checkbox" checked={!fora[`f${f.indice}m${m.indice}`]} onChange={() => alternarFora(`f${f.indice}m${m.indice}`)} /> {m.nome}</label>
                                    ))}
                                </div>
                            )}
                        </div>
                    ))}
                </fieldset>
            )}

            {habilidades.length > 0 && (
                <fieldset className="conceder-formas">
                    <legend>Habilidades que vão</legend>
                    {habilidades.map(h => (
                        <div key={h.id} className="conceder-forma">
                            <label><input type="checkbox" checked={!fora[`h${h.id}`]} onChange={() => alternarFora(`h${h.id}`)} /> {h.nome}</label>
                        </div>
                    ))}
                </fieldset>
            )}

            {derivadas.length > 0 && (
                <fieldset className="conceder-formas">
                    <legend>🌳 Nascem desta (vão junto)</legend>
                    {derivadas.map(d => (
                        <div key={`${d.tipo}${d.item.id}`} className="conceder-forma">
                            <label><input type="checkbox" checked={!fora[`d${d.tipo}${d.item.id}`]} onChange={() => alternarFora(`d${d.tipo}${d.item.id}`)} /> {d.item.nome || 'Sem nome'}{d.tipo === 'tecnica' ? ' (Técnica)' : ''}</label>
                        </div>
                    ))}
                </fieldset>
            )}

            <div className="conceder-linha">
                <label>{cap.tipo === 'poder' ? 'Maestria inicial' : 'Nível de aprendizado'}
                    <input className="input-neon" type="number" min="0" max="100" value={nivel} onChange={e => setNivel(e.target.value)} />
                </label>
                {estagioMax !== null && (
                    <label>Estágio máximo
                        <input className="input-neon" type="number" min="1" max={estagioMax || undefined} placeholder={estagioMax ? String(estagioMax) : 'sem limite'} value={estagio} onChange={e => setEstagio(e.target.value)} />
                    </label>
                )}
                <button type="button" className="btn-neon btn-green registro-botao" disabled={ocupado || alvos.length === 0} onClick={() => pedir('dar')}>🎁 Dar agora</button>
                <button type="button" className="registro-botao" disabled={ocupado || alvos.length === 0} onClick={() => pedir('ensinar')}>🎓 Ensinar (oferta)</button>
            </div>

            {confirmar && (
                <div className="conceder-confirmar" role="alertdialog" aria-label="Confirmar">
                    {confirmar.avisos.map(a => <p key={a}>{a}</p>)}
                    <button type="button" className="btn-neon btn-green registro-botao" onClick={() => executar(confirmar.acao, confirmar.excecao)}>Confirmar</button>
                    <button type="button" className="registro-botao" onClick={() => setConfirmar(null)}>Cancelar</button>
                </div>
            )}
            {resultado && <p className="conceder-resultado" role="status">{resultado}</p>}
        </div>
    );
}
