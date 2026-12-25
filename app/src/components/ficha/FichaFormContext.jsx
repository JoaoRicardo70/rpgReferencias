import { itemAnulado } from '../../core/anulacao';
import { racaIdAposEdicaoDeTexto, composicaoComPrincipal } from '../../core/racas';
import { adicionarEscudo, removerEscudo, atualizarEscudo } from '../../core/escudos';
import { imuneAoEstado } from '../../core/efeitosCondicionais';
import { ESTADOS_NOVOS } from '../../core/estadosNovos';
import { nomeDoEstado } from '../../core/condicoes';
import { sincronizarDuracoes, definirDuracaoManual } from '../../core/duracaoEstados';
import { normalizarTipoAcao } from '../../core/acoesTecnica';
import React, { createContext, useContext, useState, useEffect, useCallback, useMemo } from 'react';
import { ELEMENTOS_SISTEMA } from '../../core/elementos.js';
import { alternarAlvoReducao, limitarReducaoFixa, TIPO_HABILIDADE_ATIVA, TIPO_HABILIDADE_PASSIVA } from '../../core/reducaoDano.js';
import { NATUREZAS_DEFESA, NATUREZA_OUTRA, chaveNaturezaEfeito } from '../../core/tiposDano.js';
import useStore from '../../stores/useStore';
import { getMaximo, getBuffs, getEfeitosDeClasse } from '../../core/attributes.js';
import { capturarMaximosAtuais, rescalarVitaisProporcional, getVidaTotalMaxDisplay, getTetoExibidoComFator } from '../../core/vitals.js';
import { getRegeneracaoManualPct, limitarRegeneracaoPct } from '../../core/regeneracao.js';
import { escalarEfeitosPorEstagio } from '../../core/estagios.js';
import { efeitosAtivosDoItem } from '../../core/efeitosItem.js';
import { salvarFichaSilencioso, salvarFirebaseImediato, uploadImagem } from '../../services/firebase-sync.js';
import { cobrarContrato, desligarOQuePerdeuRequisito } from '../../core/custoPorTurno';

export const STATS = ['forca', 'destreza', 'inteligencia', 'sabedoria', 'energiaEsp', 'carisma', 'stamina', 'constituicao'];
export const ENERGIAS = ['mana', 'aura', 'chakra', 'corpo', 'pontosVitais', 'pontosMortais'];

// 🔥 Mesmo divisor de exibição/edição usado em "Ficha Def/Marcados.jsx" e status/StatusSubComponents.jsx
// (FATOR_EXIBICAO_STATUS) -- Força/Destreza/etc. são gravados na escala BRUTA, 1000x maior que a
// escala mostrada/editada ao jogador. Usado só pelo Editor de Atributos (carregarAtributoNaTela/
// salvarAtributo) abaixo.
const FATOR_EXIBICAO_STATUS = 1000;

export const ATRIBUTO_OPTIONS = [
    { value: 'forca', label: 'Forca' }, { value: 'destreza', label: 'Destreza' }, { value: 'inteligencia', label: 'Inteligencia' },
    { value: 'sabedoria', label: 'Sabedoria' }, { value: 'energiaEsp', label: 'Energia Espiritual' }, { value: 'carisma', label: 'Carisma' },
    { value: 'stamina', label: 'Stamina' }, { value: 'constituicao', label: 'Constituicao' }, { value: 'vida', label: 'Vida' },
    { value: 'mana', label: 'Mana' }, { value: 'aura', label: 'Aura' }, { value: 'chakra', label: 'Chakra' }, { value: 'corpo', label: 'Corpo' },
    { value: 'pontosVitais', label: 'Pontos Vitais' }, { value: 'pontosMortais', label: 'Pontos Mortais' },
    { value: 'todos_status', label: 'TODOS OS STATUS' }, { value: 'todas_energias', label: 'TODAS AS ENERGIAS' },
    { value: 'geral', label: 'GERAL (Todos)' }, { value: 'dano', label: 'Dano (Mult do Poder Calculado)' }, { value: 'especial', label: 'Especial / Mecânica' }
];

export const CLASSES_OPTIONS = [
    { value: '', label: 'Nenhuma / Mundano' }, { value: 'saber', label: '⚔️ Saber' }, { value: 'archer', label: '🏹 Archer' },
    { value: 'lancer', label: '🗡️ Lancer' }, { value: 'rider', label: '🏇 Rider' }, { value: 'caster', label: '🧙‍♂️ Caster' },
    { value: 'assassin', label: '🔪 Assassin' }, { value: 'berserker', label: '狂 Berserker' }, { value: 'shielder', label: '🛡️ Shielder' },
    { value: 'ruler', label: '⚖️ Ruler' }, { value: 'avenger', label: '⛓️ Avenger' }, { value: 'alterego', label: '🎭 Alter Ego' },
    { value: 'foreigner', label: '🐙 Foreigner' }, { value: 'mooncancer', label: '🌕 Moon Cancer' }, { value: 'pretender', label: '🤥 Pretender' },
    { value: 'beast', label: '👹 Beast' }, { value: 'savior', label: '☀️ Savior' }
];

export const CONDICOES_BASE = [
    { id: 'sangrando', icone: '🩸', cor: '#ff003c' }, { id: 'queimado', icone: '🔥', cor: '#ff4400' },
    { id: 'exausto', icone: '😮‍💨', cor: '#aaaaaa' }, { id: 'envenenado', icone: '🤢', cor: '#00ff00' },
    { id: 'criogenia', icone: '❄️', cor: '#00ffff' }, { id: 'lento', icone: '🐢', cor: '#aadd00' },
    { id: 'imobilizado', icone: '⛓️', cor: '#888888' }, { id: 'incapacitado', icone: '☠️', cor: '#444444' },
    { id: 'vulneravel', icone: '🛡️', cor: '#ffaa00' }, { id: 'amedrontado', icone: '👻', cor: '#8a2be2' },
    { id: 'enlouquecido', icone: '🌀', cor: '#ff00ff' }, { id: 'necrosado', icone: '💀', cor: '#222222' },
    { id: 'cegosurdo', icone: '🙈', cor: '#dddddd' }, { id: 'petrificado', icone: '🗿', cor: '#555555' },
    { id: 'charmado', icone: '💖', cor: '#ff66b2' }, { id: 'provocado', icone: '💢', cor: '#ff5500' },
    // Estados novos (core/estadosNovos.js): mesma lista dos seletores do Mestre, do Compêndio e dos golpes.
    ...ESTADOS_NOVOS.map(e => ({ id: e.id, icone: e.icone, cor: e.cor }))
];

export const ELEMENTOS_BASE = ELEMENTOS_SISTEMA;

const FichaFormContext = createContext(null);

export function useFichaForm() {
    return useContext(FichaFormContext);
}

export function FichaFormProvider({ children }) {
    const minhaFicha = useStore(s => s.minhaFicha);
    const updateFicha = useStore(s => s.updateFicha);
    const personagens = useStore(s => s.personagens);
    const meuNome = useStore(s => s.meuNome);

    const [mesa, setMesa] = useState('presente'); 
    const [raca, setRaca] = useState('');
    const [classe, setClasse] = useState('');
    const [subClasse, setSubClasse] = useState(''); 
    const [alterEgoSlot1, setAlterEgoSlot1] = useState('');
    const [alterEgoSerId, setAlterEgoSerId] = useState(''); 
    const [classesMemorizadas, setClassesMemorizadas] = useState([]); 
    const [idade, setIdade] = useState('');
    const [fisico, setFisico] = useState('');
    const [sangue, setSangue] = useState('');
    const [alinhamento, setAlinhamento] = useState('');
    const [afiliacao, setAfiliacao] = useState('');
    const [dinheiro, setDinheiro] = useState('');
    const [salvandoBio, setSalvandoBio] = useState(false);
    
    const seresSelados = minhaFicha?.seresSelados || [];
    const [serNome, setSerNome] = useState('');
    const [serDescricao, setSerDescricao] = useState('');
    const [serElemento, setSerElemento] = useState('');
    const [serClasse, setSerClasse] = useState('');
    const [serZeraCusto, setSerZeraCusto] = useState(false);
    const [serEditandoId, setSerEditandoId] = useState(null);
    
    const [serEfeitos, setSerEfeitos] = useState([]);
    const [serEfeitosPassivos, setSerEfeitosPassivos] = useState([]);

    const [serNovoNomeEfeito, setSerNovoNomeEfeito] = useState('');
    const [serNovoAtr, setSerNovoAtr] = useState('forca');
    const [serNovoProp, setSerNovoProp] = useState('base');
    const [serNovoVal, setSerNovoVal] = useState('');

    const [serNovoNomeEfeitoPassivo, setSerNovoNomeEfeitoPassivo] = useState('');
    const [serNovoAtrPassivo, setSerNovoAtrPassivo] = useState('forca');
    const [serNovoPropPassivo, setSerNovoPropPassivo] = useState('base');
    const [serNovoValPassivo, setSerNovoValPassivo] = useState('');

    // ✨ Tira um buff temporário de Suporte da ficha (core/suporte.js).
    const removerBuffTemporario = useCallback((id) => {
        updateFicha(f => { f.buffsTemporarios = (f.buffsTemporarios || []).filter(b => String(b.id) !== String(id)); cobrarContrato(f); });
        salvarFichaSilencioso();
    }, [updateFicha]);

    // 🛡️ Escudos e Vida Temporária (core/escudos.js).
    const adicionarEscudoFicha = useCallback((dados) => { updateFicha(f => { adicionarEscudo(f, dados); }); salvarFichaSilencioso(); }, [updateFicha]);
    const removerEscudoFicha = useCallback((id) => { updateFicha(f => { removerEscudo(f, id); }); salvarFichaSilencioso(); }, [updateFicha]);
    const atualizarEscudoFicha = useCallback((id, patch) => { updateFicha(f => { atualizarEscudo(f, id, patch); }); salvarFichaSilencioso(); }, [updateFicha]);

    const modificarCondicao = useCallback((condId, delta) => {
        // 🛡️ Imunidade por efeito (ex.: imune_surpresa): marcar o estado à mão pede confirmação (quem decide é o Mestre).
        if (delta > 0 && imuneAoEstado(minhaFicha, condId) && !window.confirm(`Esta ficha tem um efeito de imunidade a ${nomeDoEstado(condId)}. Marcar mesmo assim?`)) return;
        updateFicha(f => {
            if (!f.condicoes) f.condicoes = [];
            const index = f.condicoes.findIndex(c => c.id === condId);
            if (index > -1) {
                f.condicoes[index].stacks += delta;
                if (f.condicoes[index].stacks <= 0) f.condicoes.splice(index, 1);
                else if (f.condicoes[index].stacks > 6) f.condicoes[index].stacks = 6; 
            } else if (delta > 0) {
                f.condicoes.push({ id: condId, stacks: 1 });
            }
            // ⏳ Estado que saiu à mão leva a duração junto (core/duracaoEstados.js).
            sincronizarDuracoes(f);
        });
        salvarFichaSilencioso();
    }, [updateFicha, minhaFicha]);

    // ⏳ Edita (ou tira, com vazio) os turnos de um estado ativo; vazio = permanente, até remover.
    const definirDuracaoEstadoFicha = useCallback((condId, turnos) => {
        updateFicha(f => { definirDuracaoManual(f, condId, turnos); });
        salvarFichaSilencioso();
    }, [updateFicha]);

    const toggleAfinidade = useCallback((categoria, elementoId) => {
        updateFicha(f => {
            if (!f.afinidades) f.afinidades = { resistencias: [], vulnerabilidades: [], imunidades: [], absorcoes: [] };
            const lista = f.afinidades[categoria] || [];
            if (lista.includes(elementoId)) {
                f.afinidades[categoria] = lista.filter(e => e !== elementoId);
            } else {
                Object.keys(f.afinidades).forEach(cat => {
                    f.afinidades[cat] = (f.afinidades[cat] || []).filter(e => e !== elementoId);
                });
                f.afinidades[categoria].push(elementoId);
            }
        });
        salvarFichaSilencioso();
    }, [updateFicha]);

    // 🛡️ Reduções de Dano em % (core/reducaoDano.js) — cada uma é aplicada em sequência.
    const adicionarReducaoDano = useCallback(() => {
        updateFicha(f => {
            if (!Array.isArray(f.reducoesDano)) f.reducoesDano = [];
            f.reducoesDano.push({ id: 'rd_' + Date.now().toString(36) + Math.random().toString(36).slice(2, 6), nome: '', descricao: '', tipo: TIPO_HABILIDADE_ATIVA, ativa: true, percentual: 10, elementos: ['todos'], elemento: 'todos' });
        });
        salvarFichaSilencioso();
    }, [updateFicha]);

    const atualizarReducaoDano = useCallback((id, campo, valor) => {
        updateFicha(f => {
            const r = (f.reducoesDano || []).find(x => x && x.id === id);
            if (!r) return;
            if (campo === 'percentual') r.percentual = Math.min(100, Math.max(-100, parseFloat(valor) || 0));
            else if (campo === 'fixo') { const n = limitarReducaoFixa(valor); if (n > 0) r.fixo = n; else delete r.fixo; }
            else if (campo === 'descricao') r.descricao = String(valor || '').slice(0, 500);
            else if (campo === 'ativa') r.ativa = !!valor;
            else if (campo === 'tipo') r.tipo = valor === TIPO_HABILIDADE_PASSIVA ? TIPO_HABILIDADE_PASSIVA : TIPO_HABILIDADE_ATIVA;
            else if (campo === 'nome') r.nome = String(valor || '').slice(0, 60);
            else if (campo === 'tipoAcao') r.tipoAcao = normalizarTipoAcao(valor);
            else if (campo === 'natureza') { if (NATUREZAS_DEFESA.some(n => n.id === valor)) r.natureza = valor; else delete r.natureza; }
            else if (campo === 'elemento') { r.elemento = String(valor || 'todos'); r.elementos = [r.elemento]; }
        });
        salvarFichaSilencioso();
    }, [updateFicha]);

    // Vários tipos de dano por habilidade: adiciona/remove um alvo ('todos', 'pol:yin', id de elemento...).
    const adicionarAlvoReducao = useCallback((id, alvo) => {
        updateFicha(f => {
            const r = (f.reducoesDano || []).find(x => x && x.id === id);
            if (!r) return;
            const atuais = Array.isArray(r.elementos) && r.elementos.length ? r.elementos : [r.elemento || 'todos'];
            r.elementos = alternarAlvoReducao(atuais, alvo, true);
            r.elemento = r.elementos[0];
        });
        salvarFichaSilencioso();
    }, [updateFicha]);

    const removerAlvoReducao = useCallback((id, alvo) => {
        updateFicha(f => {
            const r = (f.reducoesDano || []).find(x => x && x.id === id);
            if (!r) return;
            const atuais = Array.isArray(r.elementos) && r.elementos.length ? r.elementos : [r.elemento || 'todos'];
            r.elementos = alternarAlvoReducao(atuais, alvo, false);
            r.elemento = r.elementos[0];
        });
        salvarFichaSilencioso();
    }, [updateFicha]);

    // 🗡️ Natureza de uma Redução que vem de EFEITO (não tem cartão próprio): guardada na ficha pelo nome (core/tiposDano.js).
    const definirNaturezaEfeito = useCallback((nome, valor) => {
        updateFicha(f => {
            const mapa = { ...(f.naturezaReducoes || {}) };
            if (NATUREZAS_DEFESA.some(n => n.id === valor) && valor !== NATUREZA_OUTRA) mapa[chaveNaturezaEfeito(nome)] = valor; else delete mapa[chaveNaturezaEfeito(nome)];
            f.naturezaReducoes = mapa;
        });
        salvarFichaSilencioso();
    }, [updateFicha]);

    const removerReducaoDano = useCallback((id) => {
        updateFicha(f => { f.reducoesDano = (f.reducoesDano || []).filter(x => x && x.id !== id); });
        salvarFichaSilencioso();
    }, [updateFicha]);

    const overridesCompendio = useMemo(() => {
        let globais = { classes: {}, grands: {}, condicoes: {}, elementos: {}, regras: {} };
        if (personagens) {
            Object.values(personagens).forEach(p => {
                if (p && p.compendioOverrides) {
                    if (p.compendioOverrides.classes) Object.assign(globais.classes, p.compendioOverrides.classes);
                    if (p.compendioOverrides.grands) Object.assign(globais.grands, p.compendioOverrides.grands);
                    if (p.compendioOverrides.condicoes) Object.assign(globais.condicoes, p.compendioOverrides.condicoes);
                    if (p.compendioOverrides.elementos) Object.assign(globais.elementos, p.compendioOverrides.elementos);
                    if (p.compendioOverrides.regras) Object.assign(globais.regras, p.compendioOverrides.regras);
                }
            });
        }
        if (minhaFicha && minhaFicha.compendioOverrides) {
            if (minhaFicha.compendioOverrides.classes) Object.assign(globais.classes, minhaFicha.compendioOverrides.classes);
            if (minhaFicha.compendioOverrides.grands) Object.assign(globais.grands, minhaFicha.compendioOverrides.grands);
            if (minhaFicha.compendioOverrides.condicoes) Object.assign(globais.condicoes, minhaFicha.compendioOverrides.condicoes);
            if (minhaFicha.compendioOverrides.elementos) Object.assign(globais.elementos, minhaFicha.compendioOverrides.elementos);
            if (minhaFicha.compendioOverrides.regras) Object.assign(globais.regras, minhaFicha.compendioOverrides.regras);
        }
        return globais;
    }, [minhaFicha, personagens]);

    const mesclarComOverrides = useCallback((baseArray, tipo) => {
        const overridesObj = overridesCompendio[tipo] || {};
        const map = {};
        baseArray.forEach(item => map[item.id] = { ...item });
        Object.keys(overridesObj).forEach(k => {
            if (overridesObj[k].deletado) delete map[k];
            else if (map[k]) map[k] = { ...map[k], ...overridesObj[k] };
            else map[k] = overridesObj[k];
        });
        return Object.values(map);
    }, [overridesCompendio]);

    const condicoesDinamicas = useMemo(() => mesclarComOverrides(CONDICOES_BASE, 'condicoes'), [mesclarComOverrides]);
    const elementosDinamicos = useMemo(() => mesclarComOverrides(ELEMENTOS_BASE, 'elementos'), [mesclarComOverrides]);

    const grands = overridesCompendio.grands || {};
    const isGrand = classe && grands[`${classe}_${mesa}`] === meuNome;
    const grandIcone = isGrand ? grands[`${classe}_${mesa}_icone`] : null;

    const carregarBio = useCallback(() => {
        const bio = minhaFicha?.bio || {};
        setMesa(bio.mesa || 'presente'); setRaca(bio.raca || ''); setClasse(bio.classe || '');
        setSubClasse(bio.subClasse || ''); setAlterEgoSlot1(bio.alterEgoSlot1 || ''); setAlterEgoSerId(bio.alterEgoSerId || '');
        setClassesMemorizadas(bio.classesMemorizadas || []); setIdade(bio.idade || ''); setFisico(bio.fisico || '');
        setSangue(bio.sangue || ''); setAlinhamento(bio.alinhamento || ''); setAfiliacao(bio.afiliacao || ''); setDinheiro(bio.dinheiro || '');
    }, [minhaFicha?.bio]);

    useEffect(() => { carregarBio(); }, [carregarBio]);

    const comitarBio = useCallback((overrides = {}) => {
        updateFicha((ficha) => {
            if (!ficha.bio) ficha.bio = {};
            ficha.bio.mesa = overrides.mesa !== undefined ? overrides.mesa : mesa;
            { const novaRaca = overrides.raca !== undefined ? overrides.raca : raca; ficha.bio.racaId = racaIdAposEdicaoDeTexto(useStore.getState().cenario, ficha.bio.racaId, ficha.bio.raca, novaRaca); ficha.bio.raca = novaRaca; const stRaca = useStore.getState(); const comp = stRaca.isMestre ? composicaoComPrincipal(stRaca.cenario, ficha) : null; if (comp) ficha.bio.composicaoRacial = comp; }
            ficha.bio.classe = overrides.classe !== undefined ? overrides.classe : classe;
            ficha.bio.subClasse = overrides.subClasse !== undefined ? overrides.subClasse : subClasse; 
            ficha.bio.alterEgoSlot1 = overrides.alterEgoSlot1 !== undefined ? overrides.alterEgoSlot1 : alterEgoSlot1;
            ficha.bio.alterEgoSerId = overrides.alterEgoSerId !== undefined ? overrides.alterEgoSerId : alterEgoSerId;
            ficha.bio.classesMemorizadas = overrides.classesMemorizadas !== undefined ? overrides.classesMemorizadas : classesMemorizadas; 
            ficha.bio.idade = overrides.idade !== undefined ? overrides.idade : idade;
            ficha.bio.fisico = overrides.fisico !== undefined ? overrides.fisico : fisico;
            ficha.bio.sangue = overrides.sangue !== undefined ? overrides.sangue : sangue;
            ficha.bio.alinhamento = overrides.alinhamento !== undefined ? overrides.alinhamento : alinhamento;
            ficha.bio.afiliacao = overrides.afiliacao !== undefined ? overrides.afiliacao : afiliacao;
            ficha.bio.dinheiro = overrides.dinheiro !== undefined ? overrides.dinheiro : dinheiro;
        });
        salvarFichaSilencioso();
    }, [updateFicha, mesa, raca, classe, subClasse, alterEgoSlot1, alterEgoSerId, classesMemorizadas, idade, fisico, sangue, alinhamento, afiliacao, dinheiro]);

    const salvarBio = useCallback(() => { comitarBio(); setSalvandoBio(true); setTimeout(() => setSalvandoBio(false), 2000); }, [comitarBio]);
    const mudarSubClasseDireto = useCallback((novaSub) => { setSubClasse(novaSub); comitarBio({ subClasse: novaSub }); }, [comitarBio]);

    let multiplicadorFuriaClasse = 0;
    const scanFuria = (efs) => {
        if (!efs) return;
        efs.forEach(e => {
            if (!e) return;
            let p = (e.propriedade || '').toLowerCase().trim().normalize("NFD").replace(/[\u0300-\u036f]/g, "");
            if (p === 'furia_berserker') { let v = parseFloat(e.valor) || 0; if (v > multiplicadorFuriaClasse) multiplicadorFuriaClasse = v; }
        });
    };

    if (minhaFicha) {
        (minhaFicha.poderes || []).forEach(p => { if (!p || itemAnulado(minhaFicha, 'poderes', p.id)) return; if (p.ativa) scanFuria(escalarEfeitosPorEstagio(p.efeitos, p)); scanFuria(p?.efeitosPassivos); });
        (minhaFicha.inventario || []).forEach(i => { if (i && i.equipado) { scanFuria(efeitosAtivosDoItem(i)); scanFuria(i.efeitosPassivos); } });
        (minhaFicha.passivas || []).forEach(p => scanFuria(p.efeitos));
        (minhaFicha.seresSelados || []).forEach(s => { 
            if (s && s.ativo) { 
                scanFuria(s.efeitos); scanFuria(s.efeitosPassivos);
                if (s.formaAtivaId && s.formas) {
                    const frm = s.formas.find(f => f.id === s.formaAtivaId);
                    if (frm) { scanFuria(frm.efeitos); scanFuria(frm.efeitosPassivos); }
                }
            }
        });
        scanFuria(getEfeitosDeClasse(minhaFicha));
    }

    const rawMaxVida = minhaFicha ? getMaximo(minhaFicha, 'vida', true) : 1;
    // getVidaTotalMaxDisplay já decide a escala ignorando Formas (getMaximoSemFormas) — evita que
    // uma Forma temporária empurre "maxVida" através de uma fronteira de dígitos e infle
    // percAtualLostFloor artificialmente (disparando/ratchando furiaMax sem Vida perdida de
    // verdade). Usa o TOTAL de Vida (getTetoVida, nunca inflado além do bruto real), não uma barra só.
    const maxVida = minhaFicha ? getVidaTotalMaxDisplay(minhaFicha) : 1;
    const atualVida = minhaFicha?.vida?.atual ?? maxVida;
    const percAtualLostFloor = Math.floor(maxVida > 0 ? Math.max(0, ((maxVida - atualVida) / maxVida) * 100) : 0);
    const furiaMax = minhaFicha?.combate?.furiaMax || 0;
    const percEfetivoParaDisplay = Math.max(percAtualLostFloor, furiaMax);

    let multiplicadorFuriaVisor = 0;
    if (percEfetivoParaDisplay === 1) multiplicadorFuriaVisor = multiplicadorFuriaClasse;
    else if (percEfetivoParaDisplay >= 2) multiplicadorFuriaVisor = percEfetivoParaDisplay;

    useEffect(() => {
        if (multiplicadorFuriaClasse > 0 && percAtualLostFloor > furiaMax) {
            updateFicha(f => { if (!f.combate) f.combate = {}; f.combate.furiaMax = percAtualLostFloor; });
            salvarFichaSilencioso();
        }
    }, [percAtualLostFloor, furiaMax, multiplicadorFuriaClasse, updateFicha]);

    const [furiaAcalmadaMsg, setFuriaAcalmadaMsg] = useState(false);
    const acalmarFuria = useCallback((e) => {
        if (e) e.preventDefault();
        updateFicha(f => { if (!f.combate) f.combate = {}; f.combate.furiaMax = percAtualLostFloor; });
        salvarFichaSilencioso(); setFuriaAcalmadaMsg(true); setTimeout(() => setFuriaAcalmadaMsg(false), 2000);
    }, [updateFicha, percAtualLostFloor]);

    const toggleMemoriaPretender = useCallback((val) => {
        setClassesMemorizadas(prev => {
            const isRemoving = prev.includes(val);
            const novaLista = isRemoving ? prev.filter(v => v !== val) : [...prev, val];
            if (isRemoving && subClasse === val) { setSubClasse(''); comitarBio({ classesMemorizadas: novaLista, subClasse: '' }); } 
            else { comitarBio({ classesMemorizadas: novaLista }); }
            return novaLista;
        });
    }, [subClasse, comitarBio]);

    const descansoLongoPretender = useCallback((e) => {
        if (e) e.preventDefault();
        if (window.confirm('O Descanso Longo vai apagar todas as memórias de classe do Pretender e remover o seu Disfarce atual. Confirmar?')) {
            setClassesMemorizadas([]); setSubClasse(''); comitarBio({ classesMemorizadas: [], subClasse: '' });
        }
    }, [comitarBio]);

    const [selAtributo, setSelAtributo] = useState('forca');
    const [campos, setCampos] = useState({ base: 0, mBase: 1, regeneracao: 0 });

    // 🔥 CORREÇÃO: pra atributos de STATUS (Força/Destreza/etc.), este editor mostrava/aceitava o
    // valor BRUTO direto (ex.: "50000"), enquanto a Ficha Definitiva (Marcados.jsx) e o próprio
    // Status (StatusSubComponents.jsx) sempre exibem/editam esse MESMO campo já dividido por
    // FATOR_EXIBICAO_STATUS (ex.: "50") -- um Mestre/jogador acostumado com a Ficha Definitiva que
    // viesse editar por aqui digitando o valor "na escala que está acostumado" (ex.: "50") gravava
    // sem querer um valor 1000x menor do que pretendia. Energias (mana/aura/etc.) não usam essa
    // escala neste editor -- ficam de fora do divisor.
    const carregarAtributoNaTela = useCallback(() => {
        const s = selAtributo;
        const k = (s === 'todos_status') ? 'forca' : (s === 'todas_energias') ? 'mana' : s;
        if (!minhaFicha || !minhaFicha[k]) { setCampos({ base: 0, mBase: 1, regeneracao: 0 }); return; }
        const st = minhaFicha[k];
        const fator = (s === 'todos_status' || STATS.includes(k)) ? FATOR_EXIBICAO_STATUS : 1;
        // 💖 Regeneração é % do máximo por turno (core/regeneracao.js) — sem o divisor de exibição.
        let teto = 0;
        try { teto = getTetoExibidoComFator(k, minhaFicha); } catch (e) { /* atributo sem teto */ }
        setCampos({ base: (st.base || 0) / fator, mBase: st.mBase || 1, regeneracao: Math.round(getRegeneracaoManualPct(st, teto) * 100) / 100 });
    }, [selAtributo, minhaFicha]);

    useEffect(() => { carregarAtributoNaTela(); }, [carregarAtributoNaTela]);

    // 🔥 CORREÇÃO CRÍTICA (6ª rodada do vazamento de Energia): esta função tinha sua PRÓPRIA cópia,
    // separada, da lógica de compressão de notação — e, diferente de TODOS os outros lugares que
    // escrevem "atual" (core/vitals.js, StatusFormContext.jsx etc.), ela SOBRESCREVIA
    // incondicionalmente ficha[c].atual = mx a cada "SALVAR ATRIBUTOS", jogando fora
    // COMPLETAMENTE o valor atual (Vida/Energia) que o personagem tinha — bastava editar QUALQUER
    // campo de um vital (inclusive só a Regeneração) pra "atual" ser resetado. Agora usa
    // capturarMaximosAtuais/rescalarVitaisProporcional (já importadas neste arquivo pros toggles
    // de Ser Selado) — o mesmo travamento testado que NUNCA reduz "atual" por conta própria, só
    // clampa pra baixo se ele ultrapassar o novo teto.
    const salvarAtributo = useCallback(() => {
        const s = selAtributo;
        let chs = [];
        if (s === 'todos_status') chs = [...STATS];
        else if (s === 'todas_energias') chs = [...ENERGIAS];
        else chs = [s];
        const fator = (s === 'todos_status' || STATS.includes(s)) ? FATOR_EXIBICAO_STATUS : 1;
        const v = { b: (parseInt(campos.base) || 0) * fator, mb: parseFloat(campos.mBase) || 1, rg: limitarRegeneracaoPct(campos.regeneracao) };
        updateFicha((ficha) => {
            const vitaisAfetados = chs.filter(c => ['vida', 'mana', 'aura', 'chakra', 'corpo', 'pontosVitais', 'pontosMortais'].includes(c));
            const oldM = vitaisAfetados.length > 0 ? capturarMaximosAtuais(ficha, vitaisAfetados) : null;

            for (let i = 0; i < chs.length; i++) {
                const c = chs[i];
                if (!ficha[c]) ficha[c] = {};
                ficha[c].base = v.b; ficha[c].mBase = v.mb; ficha[c].regeneracaoPct = v.rg; ficha[c].regeneracao = 0;
            }

            if (vitaisAfetados.length > 0) rescalarVitaisProporcional(ficha, oldM, vitaisAfetados);
        });
        salvarFichaSilencioso(); alert('Salvo!');
    }, [selAtributo, campos, updateFicha]);

    const [dmBase, setDmBase] = useState(1.0); const [dmPotencial, setDmPotencial] = useState(1.0); const [dmGeral, setDmGeral] = useState(1.0);
    const [dmFormas, setDmFormas] = useState(1.0); const [dmAbsoluto, setDmAbsoluto] = useState(1.0); const [dmUnico, setDmUnico] = useState('1.0');
    const [danoBruto, setDanoBruto] = useState(0); const [salvandoMult, setSalvandoMult] = useState(false);

    useEffect(() => {
        const d = minhaFicha?.dano || {};
        setDmBase(d.mBase ?? 1.0); setDmPotencial(d.mPotencial ?? 1.0); setDmGeral(d.mGeral ?? 1.0);
        setDmFormas(d.mFormas ?? 1.0); setDmAbsoluto(d.mAbsoluto ?? 1.0); setDmUnico(d.mUnico ?? '1.0');
        setDanoBruto(d.danoBruto ?? 0); 
    }, [minhaFicha?.dano]);

    // Sem o Grimório (ignorarPoderes): este painel mostra só o que entra no Poder Calculado
    // (core/poder.js > getGlobalMultipliers) — efeitos de DANO do Grimório não mexem no Poder.
    const buffsDano = minhaFicha ? getBuffs(minhaFicha, 'dano', false, false, true) : { _hasBuff: {}, munico: [], fontesMgeral: [] };

    const salvarMultiplicadores = useCallback(() => {
        updateFicha((ficha) => {
            if (!ficha.dano) ficha.dano = {};
            ficha.dano.mBase = parseFloat(dmBase) || 1.0; ficha.dano.mPotencial = parseFloat(dmPotencial) || 1.0; ficha.dano.mGeral = parseFloat(dmGeral) || 1.0;
            ficha.dano.mFormas = parseFloat(dmFormas) || 1.0; ficha.dano.mAbsoluto = parseFloat(dmAbsoluto) || 1.0; ficha.dano.mUnico = dmUnico || '1.0';
            ficha.dano.danoBruto = parseFloat(danoBruto) || 0; 
        });
        salvarFichaSilencioso(); setSalvandoMult(true); setTimeout(() => setSalvandoMult(false), 2000);
    }, [dmBase, dmPotencial, dmGeral, dmFormas, dmAbsoluto, dmUnico, danoBruto, updateFicha]);

    const handleCampo = useCallback((field, val) => { setCampos(prev => ({ ...prev, [field]: val })); }, []);

    const sKeyForBuffs = (selAtributo === 'todos_status') ? 'forca' : (selAtributo === 'todas_energias') ? 'mana' : selAtributo;
    const buffsAtuais = minhaFicha ? getBuffs(minhaFicha, sKeyForBuffs) : null;

    const addSerEfeito = useCallback(() => {
        if (!serNovoVal || !serNovoNomeEfeito.trim()) { alert('Preencha o nome e o valor do efeito!'); return; }
        setSerEfeitos([...serEfeitos, { nome: serNovoNomeEfeito.trim(), atributo: serNovoAtr, propriedade: serNovoProp, valor: serNovoVal }]);
        setSerNovoVal(''); setSerNovoNomeEfeito('');
    }, [serNovoVal, serNovoNomeEfeito, serNovoAtr, serNovoProp, serEfeitos]);

    const removeSerEfeito = useCallback((index) => { setSerEfeitos(serEfeitos.filter((_, i) => i !== index)); }, [serEfeitos]);

    const addSerEfeitoPassivo = useCallback(() => {
        if (!serNovoValPassivo || !serNovoNomeEfeitoPassivo.trim()) { alert('Preencha o nome e o valor do passivo!'); return; }
        setSerEfeitosPassivos([...serEfeitosPassivos, { nome: serNovoNomeEfeitoPassivo.trim(), atributo: serNovoAtrPassivo, propriedade: serNovoPropPassivo, valor: serNovoValPassivo }]);
        setSerNovoValPassivo(''); setSerNovoNomeEfeitoPassivo('');
    }, [serNovoValPassivo, serNovoNomeEfeitoPassivo, serNovoAtrPassivo, serNovoPropPassivo, serEfeitosPassivos]);

    const removeSerEfeitoPassivo = useCallback((index) => { setSerEfeitosPassivos(serEfeitosPassivos.filter((_, i) => i !== index)); }, [serEfeitosPassivos]);

    const cancelarEdicaoSer = useCallback(() => {
        setSerEditandoId(null); setSerNome(''); setSerDescricao(''); setSerElemento(''); setSerClasse(''); setSerZeraCusto(false);
        setSerEfeitos([]); setSerEfeitosPassivos([]);
    }, []);

    const addSerSelado = useCallback(() => {
        if (!serNome.trim()) return;
        updateFicha(f => {
            if (!f.seresSelados) f.seresSelados = [];
            if (serEditandoId) {
                const s = f.seresSelados.find(x => x.id === serEditandoId);
                if (s) { 
                    s.nome = serNome; s.descricao = serDescricao; s.elemento = serElemento; s.classe = serClasse; s.zeraCusto = serZeraCusto;
                    s.efeitos = [...serEfeitos]; s.efeitosPassivos = [...serEfeitosPassivos];
                }
            } else {
                f.seresSelados.push({ 
                    id: Date.now().toString(), nome: serNome, descricao: serDescricao, elemento: serElemento, classe: serClasse, zeraCusto: serZeraCusto, ativo: false,
                    efeitos: [...serEfeitos], efeitosPassivos: [...serEfeitosPassivos], formas: [], formaAtivaId: null
                });
            }
        });
        salvarFichaSilencioso(); cancelarEdicaoSer();
    }, [serNome, serDescricao, serElemento, serClasse, serZeraCusto, serEfeitos, serEfeitosPassivos, serEditandoId, updateFicha, cancelarEdicaoSer]);

    const editarSerSelado = useCallback((id) => {
        const s = (minhaFicha?.seresSelados || []).find(x => x.id === id);
        if (!s) return;
        if (s.ativo) { alert("Desative a sincronização do Ser antes de editá-lo!"); return; }
        setSerEditandoId(s.id); setSerNome(s.nome); setSerDescricao(s.descricao || ''); setSerElemento(s.elemento || ''); setSerClasse(s.classe || ''); setSerZeraCusto(s.zeraCusto || false);
        setSerEfeitos([...(s.efeitos || [])]); setSerEfeitosPassivos([...(s.efeitosPassivos || [])]);
    }, [minhaFicha]);

    const removeSerSelado = useCallback((id) => {
        if(!window.confirm('Tem certeza que deseja exilar esta entidade e quebrar o pacto?')) return;
        updateFicha(f => {
            if (!f.seresSelados) return;
            const oldM = capturarMaximosAtuais(f);
            f.seresSelados = f.seresSelados.filter(x => x.id !== id);
            desligarOQuePerdeuRequisito(f, { semBloqueio: true });
            rescalarVitaisProporcional(f, oldM);
        });
        salvarFichaSilencioso();
    }, [updateFicha]);

    const toggleSerSelado = useCallback((id) => {
        updateFicha(f => {
            if (!f.seresSelados) return;
            const s = f.seresSelados.find(x => x.id === id);
            if (!s) return;
            const oldM = capturarMaximosAtuais(f);
            s.ativo = !s.ativo;
            if (!s.ativo) desligarOQuePerdeuRequisito(f);
            rescalarVitaisProporcional(f, oldM);
        });
        salvarFichaSilencioso();
    }, [updateFicha]);

    const salvarFormaSer = useCallback((serId, forma) => {
        updateFicha(f => {
            const s = (f.seresSelados || []).find(x => x.id === serId);
            if (!s) return;
            if (!s.formas) s.formas = [];
            const ix = s.formas.findIndex(x => x.id === forma.id);
            if (ix >= 0) s.formas[ix] = forma; else s.formas.push(forma);
        });
        salvarFichaSilencioso();
    }, [updateFicha]);

    const deletarFormaSer = useCallback((serId, formaId) => {
        if (!window.confirm("Deseja apagar esta forma/modo do Ser Selado?")) return;
        updateFicha(f => {
            const s = (f.seresSelados || []).find(x => x.id === serId);
            if (!s || !s.formas) return;
            const oldM = capturarMaximosAtuais(f);
            s.formas = s.formas.filter(x => x.id !== formaId);
            if (s.formaAtivaId === formaId) s.formaAtivaId = null;
            rescalarVitaisProporcional(f, oldM);
        });
        salvarFichaSilencioso();
    }, [updateFicha]);

    // formaId null = desativa a Forma (o botão DESATIVAR MODO do FormasEditor manda null).
    const ativarFormaSer = useCallback((serId, formaId, configId = null) => {
        updateFicha(f => {
            const s = (f.seresSelados || []).find(x => x.id === serId);
            if (!s) return;
            const oldM = capturarMaximosAtuais(f);
            // Pedir a MESMA forma (e configuração) já ativa desliga; `formaId` nulo também desliga.
            const jaAtiva = formaId && s.formaAtivaId === formaId && (!configId || (s.configAtivaId || null) === configId);
            s.formaAtivaId = jaAtiva ? null : (formaId || null);
            s.configAtivaId = s.formaAtivaId ? (configId || null) : null;
            if (s.formaAtivaId && !s.ativo) s.ativo = true;
            rescalarVitaisProporcional(f, oldM);
        });
        salvarFichaSilencioso();
    }, [updateFicha]);

    const value = useMemo(() => ({
        minhaFicha, updateFicha, personagens, meuNome,
        mesa, setMesa, raca, setRaca, classe, setClasse, subClasse, setSubClasse,
        alterEgoSlot1, setAlterEgoSlot1, alterEgoSerId, setAlterEgoSerId, classesMemorizadas, setClassesMemorizadas,
        idade, setIdade, fisico, setFisico, sangue, setSangue, alinhamento, setAlinhamento,
        afiliacao, setAfiliacao, dinheiro, setDinheiro, salvandoBio,
        overridesCompendio, grands, isGrand, grandIcone, comitarBio, salvarBio, mudarSubClasseDireto,
        multiplicadorFuriaClasse, rawMaxVida, maxVida, atualVida, percAtualLostFloor, furiaMax, percEfetivoParaDisplay,
        multiplicadorFuriaVisor, furiaAcalmadaMsg, acalmarFuria, toggleMemoriaPretender, descansoLongoPretender,
        selAtributo, setSelAtributo, campos, setCampos, handleCampo, carregarAtributoNaTela, salvarAtributo,
        dmBase, setDmBase, dmPotencial, setDmPotencial, dmGeral, setDmGeral,
        dmFormas, setDmFormas, dmAbsoluto, setDmAbsoluto, dmUnico, setDmUnico,
        danoBruto, setDanoBruto, salvandoMult, salvarMultiplicadores,
        buffsDano, sKeyForBuffs, buffsAtuais,
        seresSelados, serNome, setSerNome, serDescricao, setSerDescricao,
        serElemento, setSerElemento, serClasse, setSerClasse, serEditandoId, serZeraCusto, setSerZeraCusto,
        serEfeitos, serEfeitosPassivos, serNovoNomeEfeito, setSerNovoNomeEfeito, 
        serNovoAtr, setSerNovoAtr, serNovoProp, setSerNovoProp, serNovoVal, setSerNovoVal,
        serNovoNomeEfeitoPassivo, setSerNovoNomeEfeitoPassivo, 
        serNovoAtrPassivo, setSerNovoAtrPassivo, serNovoPropPassivo, setSerNovoPropPassivo, serNovoValPassivo, setSerNovoValPassivo,
        addSerEfeito, removeSerEfeito, addSerEfeitoPassivo, removeSerEfeitoPassivo,
        addSerSelado, editarSerSelado, removeSerSelado, toggleSerSelado, cancelarEdicaoSer,
        salvarFormaSer, deletarFormaSer, ativarFormaSer,
        modificarCondicao, definirDuracaoEstadoFicha, removerBuffTemporario, adicionarEscudoFicha, removerEscudoFicha, atualizarEscudoFicha, toggleAfinidade, condicoesDinamicas, elementosDinamicos, adicionarReducaoDano, atualizarReducaoDano, removerReducaoDano, definirNaturezaEfeito, adicionarAlvoReducao, removerAlvoReducao
    }), [
        minhaFicha, updateFicha, personagens, meuNome, mesa, raca, classe, subClasse, alterEgoSlot1, alterEgoSerId, classesMemorizadas,
        idade, fisico, sangue, alinhamento, afiliacao, dinheiro, salvandoBio, overridesCompendio, grands, isGrand, grandIcone,
        comitarBio, salvarBio, mudarSubClasseDireto, multiplicadorFuriaClasse, rawMaxVida, maxVida, atualVida, percAtualLostFloor, furiaMax, percEfetivoParaDisplay,
        multiplicadorFuriaVisor, furiaAcalmadaMsg, acalmarFuria, toggleMemoriaPretender, descansoLongoPretender, selAtributo, campos, handleCampo, carregarAtributoNaTela, salvarAtributo,
        dmBase, dmPotencial, dmGeral, dmFormas, dmAbsoluto, dmUnico, danoBruto, salvandoMult, salvarMultiplicadores, buffsDano, sKeyForBuffs, buffsAtuais,
        seresSelados, serNome, serDescricao, serElemento, serClasse, serEditandoId, serZeraCusto,
        serEfeitos, serEfeitosPassivos, serNovoNomeEfeito, serNovoAtr, serNovoProp, serNovoVal,
        serNovoNomeEfeitoPassivo, serNovoAtrPassivo, serNovoPropPassivo, serNovoValPassivo,
        addSerEfeito, removeSerEfeito, addSerEfeitoPassivo, removeSerEfeitoPassivo,
        addSerSelado, editarSerSelado, removeSerSelado, toggleSerSelado, cancelarEdicaoSer,
        salvarFormaSer, deletarFormaSer, ativarFormaSer, modificarCondicao, definirDuracaoEstadoFicha, removerBuffTemporario, adicionarEscudoFicha, removerEscudoFicha, atualizarEscudoFicha, toggleAfinidade, condicoesDinamicas, elementosDinamicos, adicionarReducaoDano, atualizarReducaoDano, removerReducaoDano, definirNaturezaEfeito, adicionarAlvoReducao, removerAlvoReducao
    ]);

    return (
        <FichaFormContext.Provider value={value}>
            {children}
        </FichaFormContext.Provider>
    );
}