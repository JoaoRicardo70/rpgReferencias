import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import useStore, { sanitizarNome } from '../../stores/useStore';
import { salvarModelo } from '../../services/registro-sync';
import { salvarFichaSilencioso, salvarFichaAlvoSilencioso, iniciarSincronizacaoFichaAlvo, pararSincronizacaoFichaAlvo } from '../../services/firebase-sync';
import Recolhivel from '../shared/Recolhivel';
import { montarModelo } from '../../core/modelosCapacidade';
import { TIPO_TECNICA, TIPO_PODER } from '../../core/ensinar';
import * as Tec from '../../core/pacotesTecnicas';
import * as Pod from '../../core/pacotesPoderes';

// 📦 Pacotes prontos no Grimório Supremo (só Mestre/Co-Mestre): técnicas (core/pacotesTecnicas.js) e poderes (core/pacotesPoderes.js).
// Põe todos como modelos (sem dono) e/ou entrega todos a um personagem. Pula os que já existem (mesmo nome), então clicar de novo não duplica.
const ehNpc = (f) => !!(f && (f.isNPC || (f.bio && f.bio.mesa === 'npc')));

// O que muda entre um pacote de técnicas e um de poderes. `entregar` devolve { novos, completados }.
const API_TECNICAS = {
    tipo: TIPO_TECNICA, singular: 'técnica', plural: 'técnicas',
    itens: Tec.tecnicasDoPacote, foraDosModelos: Tec.tecnicasForaDosModelos, desatualizados: Tec.modelosDesatualizados, paraModelo: Tec.itemParaModelo,
    faltamNaFicha: (f, itens) => Tec.tecnicasForaDaFicha(f, itens).length,
    entregar: (f, itens) => ({ novos: Tec.adicionarPacoteNaFicha(f, itens), completados: 0 }),
    textoEntregue: ({ novos: n }, quem) => `✔ ${n} técnica${n === 1 ? '' : 's'} no Grimório de ${quem}, cada uma no capítulo do seu elemento.`,
};
const API_PODERES = {
    tipo: TIPO_PODER, singular: 'poder', plural: 'poderes',
    itens: Pod.poderesDoPacote, foraDosModelos: Pod.poderesForaDosModelos, desatualizados: (itens, modelos) => Pod.modelosDesatualizados(itens, modelos).map(d => ({ tecnica: d.poder, modelo: d.modelo })), paraModelo: Pod.itemParaModelo,
    faltamNaFicha: (f, itens) => { const p = Pod.planoDeEntrega(f, itens); return new Set([...p.novos, ...p.completar.map(c => c.poder), ...p.renomear.map(c => c.poder), ...p.atualizar.map(c => c.poder)]).size; },
    entregar: (f, itens) => Pod.adicionarPoderesNaFicha(f, itens),
    // Poderes novos com efeitos "sempre" valem JÁ (mesmo desligados), e também as passivas que a atualização acrescenta aos que
    // já estão na ficha: mostra quais antes de entregar.
    confirmar: (f, itens, quem) => {
        const plano = Pod.planoDeEntrega(f, itens);
        const ja = [...Pod.passivasQueValemJa(plano.novos), ...Pod.passivasDaAtualizacao(plano.atualizar)];
        if (ja.length === 0) return true;
        const linhas = ja.map(p => `• ${p.nome}: ${p.efeitos.join(', ')}`).join('\n');
        return window.confirm(`Estes poderes têm efeitos que valem SEMPRE e já contam na ficha de ${quem} ao entrar ou ser atualizados (mesmo desligados):\n\n${linhas}\n\nSe a ficha já tem esses bônus escritos com outro nome, eles somam duas vezes. Entregar mesmo assim?`);
    },
    textoEntregue: ({ novos = 0, completados = 0, renomeados = 0, atualizados = 0 }, quem) => {
        const partes = [];
        if (novos) partes.push(`${novos} poder${novos === 1 ? '' : 'es'} novo${novos === 1 ? '' : 's'} (desligado${novos === 1 ? '' : 's'}; os efeitos "sempre" já contam)`);
        if (completados) partes.push(`${completados} que já existia${completados === 1 ? '' : 'm'} sem texto ganh${completados === 1 ? 'ou' : 'aram'} a descrição e as habilidades de dentro`);
        if (renomeados) partes.push(`${renomeados} com o nome antigo ganh${renomeados === 1 ? 'ou' : 'aram'} o nome novo`);
        if (atualizados) partes.push(`${atualizados} que já existia${atualizados === 1 ? '' : 'm'} ganh${atualizados === 1 ? 'ou' : 'aram'} os efeitos novos do pacote`);
        return `✔ No Grimório de ${quem}: ${partes.join('; ')}. Os efeitos que já estavam na ficha não mudaram.`;
    },
};

function LinhaPacote({ pacote, modelos, carregado, api = API_TECNICAS }) {
    const personagens = useStore(s => s.personagens);
    const meuNome = useStore(s => s.meuNome);
    const minhaFicha = useStore(s => s.minhaFicha);
    const updateFichaAlvo = useStore(s => s.updateFichaAlvo);
    const tecnicas = useMemo(() => api.itens(pacote), [api, pacote]);
    const faltamModelos = useMemo(() => api.foraDosModelos(tecnicas, modelos), [api, tecnicas, modelos]);
    const desatualizados = useMemo(() => api.desatualizados(tecnicas, modelos), [api, tecnicas, modelos]);
    const [aluno, setAluno] = useState('');
    const [aviso, setAviso] = useState('');
    const [ocupado, setOcupado] = useState(false);
    const trava = useRef(false);

    const eu = sanitizarNome(meuNome || '');
    const fichaDe = useCallback((n) => (n && n === eu ? minhaFicha : (personagens || {})[n]), [eu, minhaFicha, personagens]);
    const nomes = useMemo(() => {
        const lista = Object.keys(personagens || {}).filter(n => personagens[n]);
        if (eu && minhaFicha && !lista.includes(eu)) lista.push(eu);
        return lista.sort((a, b) => Number(ehNpc(fichaDe(a))) - Number(ehNpc(fichaDe(b))) || a.localeCompare(b, 'pt-BR'));
    }, [personagens, eu, minhaFicha, fichaDe]);
    // Ficha de outro escolhida: sincroniza como o Grimório da Entidade, para a entrega não se perder no debounce.
    useEffect(() => {
        if (!aluno || aluno === eu) return undefined;
        iniciarSincronizacaoFichaAlvo(aluno);
        return () => pararSincronizacaoFichaAlvo(aluno);
    }, [aluno, eu]);
    const faltamNaFicha = aluno ? api.faltamNaFicha(fichaDe(aluno), tecnicas) : 0;

    const adicionarModelos = useCallback(async () => {
        if (trava.current) return; // duplo clique não grava duas vezes
        trava.current = true;
        setOcupado(true);
        setAviso('');
        let mapa = { ...(modelos || {}) };
        let feitos = 0;
        let erro = '';
        try {
            for (let i = 0; i < faltamModelos.length; i++) {
                const m = montarModelo({ item: api.paraModelo(faltamModelos[i]), tipo: api.tipo, modelos: mapa, agora: Date.now() + i });
                if (!m.ok) { erro = `${faltamModelos[i].nome}: ${m.erro}`; break; }
                if (!(await salvarModelo(m.modelo))) { erro = 'Não consegui gravar (sem conexão ou o servidor recusou).'; break; }
                mapa = { ...mapa, [m.modelo.id]: m.modelo };
                feitos++;
                if (feitos % 10 === 0) setAviso(`Gravando... ${feitos} de ${faltamModelos.length}`);
            }
        } finally {
            trava.current = false;
            setOcupado(false);
        }
        setAviso(erro ? `Parei em ${feitos} de ${faltamModelos.length}. ${erro} Clique de novo para continuar.` : `✔ ${feitos} ${feitos === 1 ? api.singular : api.plural} no Grimório Supremo, como modelos (📐).`);
    }, [api, faltamModelos, modelos]);

    // ♻️ Modelos já criados que ficaram diferentes do pacote (ex.: dano ajustado depois): regrava mantendo o id (as cópias já
    // entregues nas fichas não mudam, como em "Atualizar modelo").
    const atualizarModelos = useCallback(async () => {
        if (trava.current || desatualizados.length === 0) return;
        const nomes = desatualizados.map(d => d.tecnica.nome);
        if (!window.confirm(`Atualizar ${nomes.length} modelo(s) do pacote com a versão do pacote?\n\n${nomes.slice(0, 15).join(', ')}${nomes.length > 15 ? ` e mais ${nomes.length - 15}` : ''}\n\nCada modelo é SUBSTITUÍDO inteiro: o que você editou à mão nele (texto, dados, efeitos, imagem) se perde. ${api.plural === 'técnicas' ? 'As técnicas já entregues' : 'Os poderes já entregues'} nas fichas não mudam.`)) return;
        trava.current = true;
        setOcupado(true);
        setAviso('');
        let mapa = { ...(modelos || {}) };
        let feitos = 0;
        let erro = '';
        try {
            for (let i = 0; i < desatualizados.length; i++) {
                const { tecnica, modelo } = desatualizados[i];
                const m = montarModelo({ item: api.paraModelo(tecnica), tipo: api.tipo, modelos: mapa, anterior: modelo, agora: Date.now() + i });
                if (!m.ok) { erro = `${tecnica.nome}: ${m.erro}`; break; }
                if (!(await salvarModelo(m.modelo))) { erro = 'Não consegui gravar (sem conexão ou o servidor recusou).'; break; }
                mapa = { ...mapa, [m.modelo.id]: m.modelo };
                feitos++;
            }
        } finally {
            trava.current = false;
            setOcupado(false);
        }
        setAviso(erro ? `Atualizei ${feitos} de ${desatualizados.length}. ${erro}` : `✔ ${feitos} modelo${feitos === 1 ? '' : 's'} atualizado${feitos === 1 ? '' : 's'}.`);
    }, [api, desatualizados, modelos]);

    const entregar = useCallback(() => {
        if (!aluno) return;
        if (api.confirmar && !api.confirmar(fichaDe(aluno), tecnicas, aluno)) return;
        let r = { novos: 0, completados: 0, renomeados: 0, atualizados: 0 };
        const aplicou = updateFichaAlvo(aluno, (f) => { r = api.entregar(f, tecnicas); });
        if (!aplicou) { setAviso(`Não consegui abrir a ficha de ${aluno}.`); return; }
        const n = r.novos + r.completados + (r.renomeados || 0) + (r.atualizados || 0);
        if (n > 0) { if (aluno === eu) salvarFichaSilencioso(); else salvarFichaAlvoSilencioso(aluno); }
        setAviso(n ? api.textoEntregue(r, aluno) : `${aluno} já tem ${api.plural === 'técnicas' ? 'todas' : 'todos'}.`);
    }, [api, aluno, eu, fichaDe, tecnicas, updateFichaAlvo]);

    return (
        <div className="registro-item pacote-tecnicas">
            <div className="registro-item-topo">
                <strong>{pacote.rotulo}</strong>
                <span className="registro-tag">{tecnicas.length} {api.plural}</span>
            </div>
            <p className="registro-desc">{pacote.descricao}</p>
            <div className="pacote-acoes">
                <button type="button" className="btn-neon registro-botao" disabled={!carregado || ocupado || faltamModelos.length === 0} onClick={adicionarModelos}>
                    {!carregado ? 'Lendo o Grimório Supremo...' : faltamModelos.length === 0 ? `✔ ${api.plural === 'técnicas' ? 'Todas já estão' : 'Todos já estão'} no Grimório Supremo` : `📐 Adicionar ${faltamModelos.length} ao Grimório Supremo`}
                </button>
                {carregado && desatualizados.length > 0 && (
                    <button type="button" className="btn-neon registro-botao" disabled={ocupado} onClick={atualizarModelos}>♻️ Atualizar {desatualizados.length} modelo{desatualizados.length === 1 ? '' : 's'} do pacote</button>
                )}
            </div>
            <div className="pacote-acoes">
                <select className="input-neon" value={aluno} onChange={e => { setAluno(e.target.value); setAviso(''); }} aria-label={`Entregar ${pacote.rotulo} para`}>
                    <option value="">{api.plural === 'técnicas' ? 'Entregar todas para...' : 'Entregar todos para...'}</option>
                    {nomes.map(n => <option key={n} value={n}>{ehNpc(fichaDe(n)) ? '👹' : '🧑'} {n}</option>)}
                </select>
                <button type="button" className="btn-neon registro-botao" disabled={!aluno || faltamNaFicha === 0} onClick={entregar}>
                    {aluno && faltamNaFicha === 0 ? `✔ Já tem ${api.plural === 'técnicas' ? 'todas' : 'todos'}` : `🎁 Entregar${aluno ? ` ${faltamNaFicha}` : ''}`}
                </button>
            </div>
            {aviso && <p className="conceder-resultado" role="status">{aviso}</p>}
        </div>
    );
}

// `carregado`: o Registro já respondeu (antes disso `modelos` vem vazio e o botão ofereceria tudo de novo, duplicando).
export default function PacotesTecnicas({ modelos, carregado = false }) {
    const isMestre = useStore(s => s.isMestre);
    const total = Tec.PACOTES_TECNICAS.length + Pod.PACOTES_PODERES.length;
    if (isMestre !== true || total === 0) return null;
    return (
        <Recolhivel className="def-box combate-cartao combate-recolhivel registro-pacotes" resumoClassName="combate-recolhivel-resumo" resumo={<>
            <span className="combate-cartao-titulo">📦 Pacotes prontos</span>
            <span className="combate-resumo-info">{total} pacote{total === 1 ? '' : 's'}</span>
        </>}>
            <p className="combate-nota">Transcrições prontas das fichas. Adicione ao Grimório Supremo (viram modelos que você dá, ensina ou libera como qualquer outro) ou entregue tudo de uma vez a um personagem. O que já existe é pulado; um poder que já existe sem texto só ganha a descrição e as habilidades de dentro.</p>
            {Tec.PACOTES_TECNICAS.length > 0 && <h4 className="pacotes-subtitulo">⚔️ Técnicas</h4>}
            {Tec.PACOTES_TECNICAS.map(p => <LinhaPacote key={p.id} pacote={p} modelos={modelos} carregado={carregado} api={API_TECNICAS} />)}
            {Pod.PACOTES_PODERES.length > 0 && <h4 className="pacotes-subtitulo">✨ Poderes (Grimório)</h4>}
            {Pod.PACOTES_PODERES.map(p => <LinhaPacote key={p.id} pacote={p} modelos={modelos} carregado={carregado} api={API_PODERES} />)}
        </Recolhivel>
    );
}
