import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import useStore, { sanitizarNome } from '../../stores/useStore';
import { salvarModelo } from '../../services/registro-sync';
import { salvarFichaSilencioso, salvarFichaAlvoSilencioso, iniciarSincronizacaoFichaAlvo, pararSincronizacaoFichaAlvo } from '../../services/firebase-sync';
import Recolhivel from '../shared/Recolhivel';
import { montarModelo } from '../../core/modelosCapacidade';
import { TIPO_TECNICA } from '../../core/ensinar';
import { PACOTES_TECNICAS, tecnicasDoPacote, tecnicasForaDosModelos, tecnicasForaDaFicha, adicionarPacoteNaFicha, itemParaModelo, modelosDesatualizados } from '../../core/pacotesTecnicas';

// 📦 Pacotes prontos de técnicas no Grimório Supremo (só Mestre/Co-Mestre): põe todas como modelos (sem dono) e/ou entrega todas
// no Grimório de um personagem. Pula as que já existem (mesmo nome), então clicar de novo não duplica.
const ehNpc = (f) => !!(f && (f.isNPC || (f.bio && f.bio.mesa === 'npc')));

function LinhaPacote({ pacote, modelos, carregado }) {
    const personagens = useStore(s => s.personagens);
    const meuNome = useStore(s => s.meuNome);
    const minhaFicha = useStore(s => s.minhaFicha);
    const updateFichaAlvo = useStore(s => s.updateFichaAlvo);
    const tecnicas = useMemo(() => tecnicasDoPacote(pacote), [pacote]);
    const faltamModelos = useMemo(() => tecnicasForaDosModelos(tecnicas, modelos), [tecnicas, modelos]);
    const desatualizados = useMemo(() => modelosDesatualizados(tecnicas, modelos), [tecnicas, modelos]);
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
    const faltamNaFicha = aluno ? tecnicasForaDaFicha(fichaDe(aluno), tecnicas).length : 0;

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
                const m = montarModelo({ item: itemParaModelo(faltamModelos[i]), tipo: TIPO_TECNICA, modelos: mapa, agora: Date.now() + i });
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
        setAviso(erro ? `Parei em ${feitos} de ${faltamModelos.length}. ${erro} Clique de novo para continuar.` : `✔ ${feitos} técnica${feitos === 1 ? '' : 's'} no Grimório Supremo, como modelos (📐).`);
    }, [faltamModelos, modelos]);

    // ♻️ Modelos já criados que ficaram diferentes do pacote (ex.: dano ajustado depois): regrava mantendo o id (as cópias já
    // entregues nas fichas não mudam, como em "Atualizar modelo").
    const atualizarModelos = useCallback(async () => {
        if (trava.current || desatualizados.length === 0) return;
        const nomes = desatualizados.map(d => d.tecnica.nome);
        if (!window.confirm(`Atualizar ${nomes.length} modelo(s) do pacote com a versão do pacote?\n\n${nomes.slice(0, 15).join(', ')}${nomes.length > 15 ? ` e mais ${nomes.length - 15}` : ''}\n\nCada modelo é SUBSTITUÍDO inteiro: o que você editou à mão nele (texto, dados, efeitos, imagem) se perde. As técnicas já entregues nas fichas não mudam.`)) return;
        trava.current = true;
        setOcupado(true);
        setAviso('');
        let mapa = { ...(modelos || {}) };
        let feitos = 0;
        let erro = '';
        try {
            for (let i = 0; i < desatualizados.length; i++) {
                const { tecnica, modelo } = desatualizados[i];
                const m = montarModelo({ item: itemParaModelo(tecnica), tipo: TIPO_TECNICA, modelos: mapa, anterior: modelo, agora: Date.now() + i });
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
    }, [desatualizados, modelos]);

    const entregar = useCallback(() => {
        if (!aluno) return;
        let n = 0;
        const aplicou = updateFichaAlvo(aluno, (f) => { n = adicionarPacoteNaFicha(f, tecnicas); });
        if (!aplicou) { setAviso(`Não consegui abrir a ficha de ${aluno}.`); return; }
        if (n > 0) { if (aluno === eu) salvarFichaSilencioso(); else salvarFichaAlvoSilencioso(aluno); }
        setAviso(n ? `✔ ${n} técnica${n === 1 ? '' : 's'} no Grimório de ${aluno}, cada uma no capítulo do seu elemento.` : `${aluno} já tem todas.`);
    }, [aluno, eu, tecnicas, updateFichaAlvo]);

    return (
        <div className="registro-item pacote-tecnicas">
            <div className="registro-item-topo">
                <strong>{pacote.rotulo}</strong>
                <span className="registro-tag">{tecnicas.length} técnicas</span>
            </div>
            <p className="registro-desc">{pacote.descricao}</p>
            <div className="pacote-acoes">
                <button type="button" className="btn-neon registro-botao" disabled={!carregado || ocupado || faltamModelos.length === 0} onClick={adicionarModelos}>
                    {!carregado ? 'Lendo o Grimório Supremo...' : faltamModelos.length === 0 ? '✔ Todas já estão no Grimório Supremo' : `📐 Adicionar ${faltamModelos.length} ao Grimório Supremo`}
                </button>
                {carregado && desatualizados.length > 0 && (
                    <button type="button" className="btn-neon registro-botao" disabled={ocupado} onClick={atualizarModelos}>♻️ Atualizar {desatualizados.length} modelo{desatualizados.length === 1 ? '' : 's'} do pacote</button>
                )}
            </div>
            <div className="pacote-acoes">
                <select className="input-neon" value={aluno} onChange={e => { setAluno(e.target.value); setAviso(''); }} aria-label={`Entregar ${pacote.rotulo} para`}>
                    <option value="">Entregar todas para...</option>
                    {nomes.map(n => <option key={n} value={n}>{ehNpc(fichaDe(n)) ? '👹' : '🧑'} {n}</option>)}
                </select>
                <button type="button" className="btn-neon registro-botao" disabled={!aluno || faltamNaFicha === 0} onClick={entregar}>
                    {aluno && faltamNaFicha === 0 ? '✔ Já tem todas' : `🎁 Entregar${aluno ? ` ${faltamNaFicha}` : ''}`}
                </button>
            </div>
            {aviso && <p className="conceder-resultado" role="status">{aviso}</p>}
        </div>
    );
}

// `carregado`: o Registro já respondeu (antes disso `modelos` vem vazio e o botão ofereceria tudo de novo, duplicando).
export default function PacotesTecnicas({ modelos, carregado = false }) {
    const isMestre = useStore(s => s.isMestre);
    if (isMestre !== true || PACOTES_TECNICAS.length === 0) return null;
    return (
        <Recolhivel className="def-box combate-cartao combate-recolhivel registro-pacotes" resumoClassName="combate-recolhivel-resumo" resumo={<>
            <span className="combate-cartao-titulo">📦 Pacotes prontos de técnicas</span>
            <span className="combate-resumo-info">{PACOTES_TECNICAS.length} pacote{PACOTES_TECNICAS.length === 1 ? '' : 's'}</span>
        </>}>
            <p className="combate-nota">Transcrições prontas das fichas. Adicione ao Grimório Supremo (viram modelos que você dá, ensina ou libera como qualquer outro) ou entregue todas de uma vez no Grimório de um personagem. As que já existem são puladas.</p>
            {PACOTES_TECNICAS.map(p => <LinhaPacote key={p.id} pacote={p} modelos={modelos} carregado={carregado} />)}
        </Recolhivel>
    );
}
