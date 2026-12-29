import React, { useCallback, useRef, useState } from 'react';
import useStore from '../../stores/useStore';
import { useFichaAtiva, useCallSaveAtivo } from '../Ficha Def/FichaAlvoContext';
import useGastarAcao from '../../hooks/useGastarAcao';
import { enviarParaFeed } from '../../services/firebase-sync';
import { registrarGastoDeEnergia } from '../../core/zenkaiMedicao';
import { aplicarEfeitosDaHabilidade, habilidadeAgride, motivoNaoAgredir } from '../../services/habilidadesEfeitos';
import { aplicarVisaoEnganada, ehNomeFantasma } from '../../core/ilusoes';
import { rolarDados, habilidadeEhSecreta, temEfeitosAutomaticos, precisaDeAlvos, maximoDeAlvos, normalizarDados, normalizarValorDano, LIMITE_EFEITO_MESA } from '../../core/habilidadesPoder';
import { ehUsoDireto, habilidadeDoItem, motivoNaoPodeUsarDireto, usarDireto, descreverDireto, normalizarDireto } from '../../core/usoDireto';
import EfeitosHabilidadeCampos, { efeitosParaFormulario } from './EfeitosHabilidadeCampos';
import useCegueira, { useNomeNaTela, mascararNomesAgora } from '../shared/useCegueira';
import { idAlvoPersonagem } from '../../core/alvoCombate';
import { ATRIBUTOS_ANULAVEIS, itensAnulaveis } from '../../core/anulacao';
import { habilidadeRevelaRaca } from '../../core/racasVisibilidade';
import { invocacoesDe, descreverInvocacao, ocultoPara } from '../../core/invocacao';
import { invocarCopias, dispensarInvocacoes } from '../../services/invocacao';

// 🎯 Botão Usar de uma Habilidade de uso direto (core/usoDireto.js): escolhe os alvos e aplica os efeitos na hora.
// `compacto` (Mapa): só o nome, os selos e o botão.
const ESPERA_INVOCACAO_MS = 8000;

// Habilidade/Técnica que o alvo não anuncia (secreta ou Genjutsu, no item ou no uso direto).
const itemSecreto = (item) => !!item && (habilidadeEhSecreta(item) || habilidadeEhSecreta(item.direto) || !!item.genjutsu);

export function UsoDiretoUsar({ poder, compacto = false }) {
    const { ficha, updateFicha, nome, souEuMesmo } = useFichaAtiva();
    const personagens = useStore(s => s.personagens);
    const cenario = useStore(s => s.cenario);
    const isMestre = useStore(s => s.isMestre);
    const callSave = useCallSaveAtivo();
    const gastarAcao = useGastarAcao();
    const cegueira = useCegueira();
    const nomeNaTela = useNomeNaTela();
    const [alvos, setAlvos] = useState(null); // null = não está mirando
    const [aviso, setAviso] = useState('');
    // 🚫 O que anular no alvo (Habilidade com `anula`, core/anulacao.js): { item: 'campo:id', atributo }.
    const [anular, setAnular] = useState({ item: '', atributo: '' });
    const trava = useRef(0);
    const cenaId = cenario?.ativa || 'default';

    const p = poder;
    const h = habilidadeDoItem(p);

    // O jogador não vê na lista quem está oculto no Mapa nem quem uma ilusão escondeu dele.
    const possiveisAlvos = () => {
        const { isMestre, meuNome, alvoSelecionado } = useStore.getState();
        const visiveis = aplicarVisaoEnganada(personagens || {}, { ilusoes: cenario?.ilusoes, meuNome, cenaId, personagens, isMestre }) || {};
        // 👥 Oculto no Mapa: o Mestre vê todos; o dono de cópias invisíveis (core/invocacao.js) vê as dele.
        const outros = Object.keys(visiveis).filter(n => n && n !== nome && visiveis[n] && !ehNomeFantasma(n)
            && !ocultoPara({ nome: n, ficha: visiveis[n], tokensOcultos: cenario?.tokensOcultos, isMestre, meuNome })).sort((a, b) => a.localeCompare(b, 'pt-BR'));
        // 🕶️ Cego sem distinguir: só eu e o vulto mirado no Mapa (quem não percebe nada não tem vulto).
        if (cegueira !== null && cegueira < 2) return [nome, ...outros.filter(n => cegueira === 1 && alvoSelecionado === idAlvoPersonagem(n))];
        return [nome, ...outros];
    };

    const usar = useCallback(async (escolhidos = [], anulacao = null) => {
        const agora = Date.now();
        if (agora - trava.current < 500) return; // duplo clique não gasta duas vezes
        const motivo = motivoNaoPodeUsarDireto(ficha, p, { cenaId, cenario });
        if (motivo) { setAviso(motivo); return; }
        trava.current = agora; // só um clique que vai usar de verdade trava o próximo
        if (!gastarAcao({ tipoAcao: h.tipo })) return;
        let r = null;
        updateFicha((f) => {
            r = usarDireto(f, p.id, { cenaId, cenario });
            if (r.ok && r.gastos.length > 0 && Number(f.iniciativa) > 0) registrarGastoDeEnergia(f, { drenos: r.gastos });
        });
        if (!r || !r.ok) { setAviso(r?.motivo || 'Não foi possível usar.'); return; }
        callSave();
        const rolagem = rolarDados(h.dados);
        const partes = [];
        if (rolagem) partes.push(`🎲 ${rolagem.dados}: ${rolagem.total}`);
        if (h.efeitoMesa) partes.push(`Mestre resolve: ${h.efeitoMesa}`);
        if (r.textoCusto) partes.push(r.textoCusto);
        let textosMestre = [];
        let avisosEnergia = null; // só quem distingue as energias lê (core/vantagemEnergia.js)
        if (temEfeitosAutomaticos(h)) {
            try {
                const efeitos = aplicarEfeitosDaHabilidade({ hab: h, poder: p, alvos: escolhidos, anulacao, usuario: { nome, souEuMesmo, updateFicha, salvar: callSave } });
                partes.push(...efeitos.textos);
                textosMestre = efeitos.textosMestre;
                avisosEnergia = efeitos.avisosEnergia;
            } catch (e) {
                console.error('Efeitos da Habilidade falharam', e);
                partes.push('⚠️ Não consegui aplicar os efeitos: confira os alvos e aplique à mão.');
            }
        }
        // 👥 Cópias no Mapa (core/invocacao.js): entram ao lado de quem usou; o alvo designado é o primeiro alvo que não é ele.
        // Invisíveis: o Feed público não conta quantas são nem quem atacam (vai só para o Mestre e para quem usou).
        const soParaMim = [];
        if (h.invoca) {
            const destino = h.invoca.invisivel ? soParaMim : partes;
            try {
                const alvoDesignado = escolhidos.find(n => n !== nome) || '';
                // Sem conexão o Firebase segura as escritas: não deixa o Feed esperando por elas.
                const semResposta = new Promise(res => setTimeout(() => res({ erro: 'A mesa não respondeu: as cópias entram quando a conexão voltar.' }), ESPERA_INVOCACAO_MS));
                const r = await Promise.race([invocarCopias({ dono: nome, fichaDono: ficha, poder: p, invoca: h.invoca, alvo: alvoDesignado }), semResposta]);
                if (r.erro) destino.push(`⚠️ ${r.erro}`);
                else destino.push(`${r.rolagem ? `🎲 ${r.rolagem}: ${r.quantidade} · ` : ''}${descreverInvocacao(h.invoca, r.quantidade, alvoDesignado)}`);
            } catch (e) {
                console.error('Invocação falhou', e);
                destino.push('⚠️ Não consegui pôr as cópias no Mapa.');
            }
            if (soParaMim.length) textosMestre = [...textosMestre, ...soParaMim];
        }
        const secreta = habilidadeEhSecreta(h);
        // Em segredo a linha vai marcada como privada: só o Mestre a vê no feed (core/dadosMestre.js).
        const linha = [`⚡ ${nome} usou ${h.nome}`, ...partes, ...(h.genjutsu ? ['🌀 Genjutsu: aplique em Mestre > Combate > Ilusões'] : [])].join(' · ');
        enviarParaFeed({ tipo: 'sistema', nome: 'SISTEMA', texto: linha, ...(textosMestre.length ? { textoMestre: textosMestre.join(' · ') } : {}), ...(avisosEnergia ? { avisosEnergia } : {}), ...(secreta ? { privado: true, rotuloPrivado: '🔒 Habilidade em segredo: só o Mestre vê' } : {}) });
        setAviso([`✔ Usada${secreta ? ' (só o Mestre foi avisado)' : ''}`, ...partes, ...soParaMim].join(' · '));
    }, [ficha, p, h, cenaId, cenario, gastarAcao, updateFicha, callSave, nome, souEuMesmo]);

    if (!ehUsoDireto(p) || !h || h.tipo === 'passiva') return null;

    // Com efeitos automáticos em alvos, primeiro escolhe quem recebe.
    const pedirUso = () => {
        if (!precisaDeAlvos(h)) { usar(temEfeitosAutomaticos(h) ? [nome] : []); return; }
        const motivo = motivoNaoPodeUsarDireto(ficha, p, { cenaId, cenario });
        if (motivo) { setAviso(motivo); return; }
        setAviso('');
        setAlvos([]);
    };
    const marcarAlvo = (alvo) => {
        setAnular(a => ({ ...a, item: '' })); // a lista de habilidades a anular é do alvo: mudou o alvo, escolhe de novo
        mudarAlvos(alvo);
    };
    const mudarAlvos = (alvo) => setAlvos((atual) => {
        const lista = atual || [];
        if (lista.includes(alvo)) return lista.filter(x => x !== alvo);
        const max = maximoDeAlvos(h);
        return max === 1 ? [alvo] : (lista.length < max ? [...lista, alvo] : lista);
    });
    const confirmarAlvos = () => {
        const escolhidos = alvos || [];
        // Se o PvP barra todos os alvos, não gasta o uso.
        const motivo = habilidadeAgride(h) && escolhidos.every(a => motivoNaoAgredir(nome, a)) ? motivoNaoAgredir(nome, escolhidos[0]) : '';
        if (motivo) { setAviso(motivo); return; }
        // 🚫 Anular: quem usou escolhe o que negar no alvo (ao menos uma coisa).
        let anulacao = null;
        if (h.anula) {
            const [campo, ...resto] = String(anular.item || '').split(':');
            const idItem = resto.join(':');
            const alvoAnulado = escolhidos.find(n => n !== nome);
            const item = alvoAnulado ? opcoesAnular(alvoAnulado).find(i => i.campo === campo && String(i.id) === idItem) : null;
            // A habilidade escolhida é a do primeiro alvo (alvoRef); o atributo vale para todos.
            const original = item ? itensDoAlvo(alvoAnulado, item) : null;
            // Item que os jogadores não veem (só o Mestre consegue escolher): o nome dele não vai para o Feed público, nem ao acabar.
            const secreta = !!original && (itemSecreto(original) || habilidadeRevelaRaca(cenario, fichaDoAlvo(alvoAnulado), original, { souDono: false, souMestre: false }));
            anulacao = { ...(item ? { ref: { ...item, ...(secreta ? { secreta: true } : {}) }, alvoRef: alvoAnulado } : {}), ...(anular.atributo ? { atributo: anular.atributo } : {}) };
            if (!anulacao.ref && !anulacao.atributo) { setAviso('Escolha a habilidade ou o atributo a anular.'); return; }
        }
        setAlvos(null);
        setAnular({ item: '', atributo: '' });
        usar(escolhidos, anulacao);
    };
    const itensDoAlvo = (n, ref) => {
        const f = fichaDoAlvo(n);
        const lista = f && f[ref.campo] ? (Array.isArray(f[ref.campo]) ? f[ref.campo] : Object.values(f[ref.campo])) : [];
        return lista.find(x => x && String(x.id) === String(ref.id)) || null;
    };
    const fichaDoAlvo = (n) => (n === useStore.getState().meuNome ? useStore.getState().minhaFicha : (personagens || {})[n]) || null;
    const alvoDaAnulacao = h && h.anula && alvos ? alvos.find(n => n !== nome) : null;
    // O jogador só escolhe entre o que pode ver do alvo (sem habilidade secreta, Genjutsu nem de Raça oculta); o Mestre vê tudo.
    function opcoesAnular(alvo) {
        const fichaAlvo = fichaDoAlvo(alvo);
        return itensAnulaveis(fichaAlvo, isMestre ? null : (item) => itemSecreto(item)
            || habilidadeRevelaRaca(cenario, fichaAlvo, item, { souDono: false, souMestre: false }));
    }
    // 👥 Cópias desta Habilidade que já estão no campo (o dono e o Mestre podem dispensar).
    const minhasCopias = h && h.invoca ? invocacoesDe(personagens, nome, p.id) : [];
    const dispensar = async () => {
        try {
            const nomes = await dispensarInvocacoes(nome, p.id);
            // Invisíveis: o Feed público não conta quantas eram.
            if (nomes.length) enviarParaFeed({ tipo: 'sistema', nome: 'SISTEMA', texto: h.invoca && h.invoca.invisivel ? `👥 ${nome} dispensou as cópias de ${p.nome}.` : (h.invoca && h.invoca.quem ? `👻 ${nome} dispensou ${h.invoca.nome}.` : `👥 ${nome} dispensou ${nomes.length} cópia(s) de ${p.nome}.`) });
            setAviso(nomes.length ? `✔ ${nomes.length} cópia(s) dispensada(s)` : 'Nenhuma cópia no campo.');
        } catch (e) {
            console.error('Dispensar falhou', e);
            setAviso('⚠️ Não consegui tirar as cópias do Mapa.');
        }
    };

    const motivoAgora = motivoNaoPodeUsarDireto(ficha, p, { cenaId, cenario });
    return (
        <div className={`uso-direto${compacto ? ' uso-direto--compacto' : ''}`}>
            <div className="uso-direto-cabeca">
                {compacto && <strong>{p.nome}</strong>}
                <button type="button" className="btn-neon btn-green grimorio-btn" aria-label={`Usar ${p.nome}`} title={motivoAgora || undefined} aria-disabled={!!motivoAgora} onClick={pedirUso}>⚡ Usar</button>
                {compacto && descreverDireto(ficha, p, cenaId).map(s => <span key={s} className="hab-selo">{s}</span>)}
                {minhasCopias.length > 0 && (
                    <button type="button" className="btn-neon grimorio-btn grimorio-btn--sm" onClick={dispensar} title={minhasCopias.join(', ')}>
                        👥 Dispensar {minhasCopias.length}
                    </button>
                )}
            </div>
            {alvos !== null && (
                <div className="hab-alvos" role="group" aria-label={`Alvos de ${p.nome}`}>
                    <span className="hab-alvos-rotulo">{maximoDeAlvos(h) === 1 ? 'Quem é o alvo?' : `Alvos (até ${maximoDeAlvos(h)}):`}</span>
                    {possiveisAlvos().map(n => (
                        <button key={n} type="button" className={`registro-chip${alvos.includes(n) ? ' ativo' : ''}`} aria-pressed={alvos.includes(n)} onClick={() => marcarAlvo(n)}>{n === nome ? `${n} (eu)` : nomeNaTela(n)}</button>
                    ))}
                    {alvoDaAnulacao && (
                        <span className="hab-anular">
                            {h.anula.habilidade && (
                                <label>🚫 Habilidade
                                    <select className="input-neon" value={anular.item} onChange={e => setAnular(a => ({ ...a, item: e.target.value }))}>
                                        <option value="">— nenhuma —</option>
                                        {opcoesAnular(alvoDaAnulacao).map(i => <option key={`${i.campo}:${i.id}`} value={`${i.campo}:${i.id}`}>{i.nome}{i.campo === 'ataquesElementais' ? ' (Técnica)' : ''}</option>)}
                                    </select>
                                </label>
                            )}
                            {h.anula.atributo && (
                                <label>🚫 Atributo
                                    <select className="input-neon" value={anular.atributo} onChange={e => setAnular(a => ({ ...a, atributo: e.target.value }))}>
                                        <option value="">— nenhum —</option>
                                        {ATRIBUTOS_ANULAVEIS.map(a => <option key={a.id} value={a.id}>{a.rotulo}</option>)}
                                    </select>
                                </label>
                            )}
                        </span>
                    )}
                    <span className="hab-acoes">
                        <button type="button" className="btn-neon btn-green" disabled={alvos.length === 0} onClick={confirmarAlvos}>Confirmar</button>
                        <button type="button" className="btn-neon" onClick={() => { setAlvos(null); setAnular({ item: '', atributo: '' }); }}>Cancelar</button>
                    </span>
                </div>
            )}
            {aviso && <p className="hab-aviso" role="status">{mascararNomesAgora(aviso)}</p>}
        </div>
    );
}

const doItem = (p) => {
    const d = normalizarDireto(p.direto);
    return { passiva: !!d.passiva, dados: d.dados || '', efeitoMesa: d.efeitoMesa || '', secreta: !!d.secreta, ...efeitosParaFormulario(d) };
};

// ⚙️ Os efeitos do uso direto, no cartão (o resto, como custo, usos, recarga e Ação, fica no formulário do Grimório).
export function UsoDiretoEditor({ poder }) {
    const { ficha, updateFicha } = useFichaAtiva();
    const callSave = useCallSaveAtivo();
    const cenario = useStore(s => s.cenario);
    const [aberto, setAberto] = useState(false);
    const [f, setF] = useState(null);
    const [erro, setErro] = useState('');
    if (!ehUsoDireto(poder)) return null;
    const mudar = (campo, valor) => setF(a => ({ ...a, [campo]: valor }));
    const abrir = () => { setF(doItem(poder)); setErro(''); setAberto(true); };
    const salvar = () => {
        if (!f.passiva && f.dados.trim() && !normalizarDados(f.dados)) { setErro('Dado inválido: use o formato 1d4 ou 2d6+3.'); return; }
        if (!f.passiva && String(f.dano.valor).trim() && !normalizarValorDano(f.dano.valor)) { setErro('Dano inválido: use um número (300) ou dados (4d10+20).'); return; }
        const direto = normalizarDireto(f);
        updateFicha((fi) => {
            const p = (fi.poderes || []).find(x => x && String(x.id) === String(poder.id));
            if (p) p.direto = direto;
        });
        callSave();
        setAberto(false);
    };
    const selos = descreverDireto(ficha, poder, cenario?.ativa || 'default');
    return (
        <div className="uso-direto-editor">
            <button type="button" className="hab-titulo" aria-expanded={aberto} onClick={() => (aberto ? setAberto(false) : abrir())}>
                {aberto ? '▼' : '▶'} 🎯 Efeitos do uso direto
            </button>
            {!aberto && selos.length > 0 && <div className="uso-direto-selos">{selos.map(s => <span key={s} className="hab-selo">{s}</span>)}</div>}
            {aberto && f && (
                <div className="hab-form">
                    <label className="hab-form-largo"><input type="checkbox" checked={f.passiva} onChange={e => mudar('passiva', e.target.checked)} /> Passiva: vale sozinha, não tem botão Usar</label>
                    {!f.passiva && (
                        <>
                            <label>Dado
                                <input className="input-neon hab-form-curto" placeholder="1d4" value={f.dados} onChange={e => mudar('dados', e.target.value)} />
                            </label>
                            <label><input type="checkbox" checked={f.secreta} onChange={e => mudar('secreta', e.target.checked)} /> Não anunciar no feed</label>
                        </>
                    )}
                    <input className="input-neon hab-form-largo" aria-label="Efeito que o Mestre resolve" placeholder="Efeito que o app não calcula: sai no aviso de uso" maxLength={LIMITE_EFEITO_MESA} value={f.efeitoMesa} onChange={e => mudar('efeitoMesa', e.target.value)} />
                    {!f.passiva && <EfeitosHabilidadeCampos f={f} mudar={mudar} comAnulaInvoca />}
                    <p className="grimorio-form-dica hab-form-largo">A Ação gasta, o custo (cobrado ao usar), os usos e a recarga ficam no formulário (Reescrever).</p>
                    {erro && <p className="hab-aviso hab-form-largo" role="alert">{erro}</p>}
                    <div className="hab-form-largo hab-acoes">
                        <button type="button" className="btn-neon btn-green" onClick={salvar}>Salvar efeitos</button>
                        <button type="button" className="btn-neon" onClick={() => setAberto(false)}>Cancelar</button>
                    </div>
                </div>
            )}
        </div>
    );
}

// 🎯 No Mapa: as Habilidades de uso direto (as passivas não aparecem). O Usar diz o que falta quando não dá.
export function UsoDiretoLista() {
    const { ficha } = useFichaAtiva();
    const itens = (ficha?.poderes || []).filter(p => ehUsoDireto(p) && !normalizarDireto(p.direto).passiva);
    if (itens.length === 0) return null;
    return (
        <div className="hab-poder uso-direto-lista">
            <div className="hab-titulo">🎯 Uso direto</div>
            {itens.map(p => <UsoDiretoUsar key={p.id} poder={p} compacto />)}
        </div>
    );
}
