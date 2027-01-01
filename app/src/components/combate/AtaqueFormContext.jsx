import { itemAnulado } from '../../core/anulacao';
import { marcasDasFontes } from '../../core/marcas';
import React, { createContext, useContext, useState, useEffect, useCallback, useMemo, useRef } from 'react';
import { ELEMENTOS_DO_GOLPE } from '../../core/elementos';
import { detectarElementoDoGolpe, SEM_ELEMENTO } from '../../core/elementoDoGolpe';
import { nivelNaInteracao } from '../../core/vantagemElemental';
import useStore from '../../stores/useStore';
import { poderBloqueado } from '../../core/racas';
import { getEfeitosDeClasse } from '../../core/attributes';
import { getVitalMxDisplay, getVidaTotalMaxDisplay, danoExibidoParaBruto, FATOR_EXIBICAO_VITAIS } from '../../core/vitals';
import { calcularDano } from '../../core/engine';
import { imbuirArma } from '../../core/imbuirArma';
import { somarBuffTemporario } from '../../core/suporte';
import { montarHabilidadesDoGolpe, temFatores } from '../../core/configGolpe';
import { escalarEfeitosPorEstagio } from '../../core/estagios';
import { efeitosAtivosDoItem } from '../../core/efeitosItem';
import { tiposRastreadosDe, acoesEmFalta, gastarAcoes, avisosDoGasto } from '../../core/acoesTecnica';
import { reacaoAguardandoDano, getReacaoDaTecnica } from '../../core/reacoes';
import { montarAtaqueSalvo, resolverAtaqueSalvo, VERSAO_ATAQUE_SALVO } from '../../core/ataquesSalvos';
import { golpeEquipado, limitePoderDoGolpe, ehBerserker, calcularGanhoBerserker, getNivelClasse } from '../../core/classesMecanicas';
import { tipoDoGolpeDaFicha } from '../../core/tipoGolpe';
import { resolverDanoVerdadeiroDoGolpe, textoDanoVerdadeiroDoPoder } from '../../core/reducaoDano';
import { juntarTiposDano, normalizarTiposDano } from '../../core/tiposDano';
import { passosDoCenario, aplicarReducoesSequenciais } from '../../core/reducaoDano';
import { getPoderParaDisputa, getPoderDoAlvo, calcularDisputaPoder, aplicarDisputaAoDano, descreverDisputa, classificarEfetividade } from '../../core/disputaPoder';
import { enviarParaFeed, salvarCenarioCompleto } from '../../services/firebase-sync';
import { useFichaAtiva, useCallSaveAtivo } from '../Ficha Def/FichaAlvoContext';
import { escalarDanoPelaVida, getVidaMaxExibidaAlvo, getFatorVida, getPontosVidaTotal } from '../../core/danoProporcional';
import { resolverAlvoCombate, reduzirDanoNoAlvo, ehAlvoPersonagem, montarAlvoPersonagem } from '../../core/alvoCombate';
import { podeAplicarDanoNoAlvo, podeAplicarDanoEmArea } from '../../services/ajustePoderReacao';
import { temDefesaPendente } from '../../services/escolhaDefesa';
import { aplicarOpcoesNasHabilidades, energiaDaArmaNoGolpe } from '../../core/opcoesGolpe';
import { registrarAtaqueNoTurno } from '../../core/ataquesNoTurno';
import { ultimoAcertoTs } from '../../core/deflexao';
import { danoComEvasao, textoDaParte } from '../../core/evasao';
import { fichaComReducaoDeCusto, limparReducaoCusto, limparSemEncadeio } from '../../core/ofertaFollowUp';
import { reutilizacaoDoGolpe, calcularReusos, dadoExtraDoReuso, rotuloDoReuso, limitarReusosPorAlvos, LIMITE_DANOS_POR_GOLPE } from '../../core/reutilizacao';
import { gravarVidaDoAlvo } from '../../services/danoAlvo';
import { criarPosGolpe, danoComEstadosDoAlvo } from '../../services/posGolpe';
import { fatorCustoDosEstados } from '../../core/condicoes';
import { coletarEstadosDoGolpe } from '../../core/estadosGolpe';
import { fonteDeEstadosDaArma } from '../../core/armaEspiritualEfeitos';
import { armaVirtualDaArmaEspiritual } from '../../core/armaEspiritualDano';
import { classificarAtaque, energiasDoGolpe } from '../../core/identificacao';
import { separarEnergias, detalheDaEnergia } from '../../core/energiaEscondida';
import { habilidadeEhSecreta } from '../../core/habilidadesPoder';
import { montarNarrativa } from '../../core/descricaoAtaque';
import { calcularFaixasCritico, classificarCritico, maiorDadoDaRolagem, explicarCritico } from '../../core/critico';
import { escaparHtml } from '../../core/escaparHtml';
import { aplicarDanoNaVidaDaFicha, textoDosGatilhos, perguntarGatilhosDeDano, criarEscolhaDoDono } from '../../services/danoVida';
import { paraBarra, paraPontos } from '../../core/vidaCombate';
import { fatorDaFicha } from '../../services/vidaCombate';
import { dispararEventoMeu, aplicarExternosDeGatilhos } from '../../services/gatilhosEventos';
import { registrarGastoDeEnergia } from '../../core/zenkaiMedicao';
import { coletarAoAcertar, aplicarAoAcertarNoRascunho, aplicarRoubadoNoRascunho } from '../../core/aoAcertar';
import { valoresDeEfeitos, menorValorDeEfeitos, montarContextoDeCombate, fontesDoEfeito } from '../../core/efeitosCondicionais';
import { mascararNomesAgora } from '../shared/useCegueira';
import { resolverGolpeNoClone } from '../../services/ilusoes';
import { pedirEmpurrao } from '../../services/empurrao';
import { dadosDoGolpe } from '../../core/arremessoAutomatico';
import { maiorEmpurrao } from '../../core/empurrao';
import { acertarDependentes, desligarPoderNoRascunho } from '../../core/custoPorTurno';
import { alternarEquipReliquia, chaveReliquiaEmUso } from '../../core/acessoArmaEspiritual';
import { consumirNoFimDoGolpe, fontesComTipoEscolhido, fontesComEscolha } from '../../core/usoHabilidade';
// 🛡️ Domínio Simples: os golpes de quem o tem ignoram as Resistências de quem está dentro (core/dominioSimples.js).
import { dominioSimplesAlcanca } from '../../core/dominioSimples';
import { absorverGastoDoGolpe } from '../../services/absorverGasto';
import { avaliarRequisitos } from '../../core/requisitosHabilidade';
import { capacidadesDoGolpe } from '../../core/singularidade';
import { energiaDaTecnica, gravarEnergiaNaTecnica } from '../../core/energiaTecnica';
import { chaveDaEAEmUso, absorverAlma } from '../../core/absorcaoEA';

// 🌀 Dano rolado com uma figura falsa mirada (core/ilusoes.js): a figura reage como o Mestre escolheu.
function golpearCloneMirado(dano) {
    const st = useStore.getState?.();
    if (st && st.miradoFantasma) resolverGolpeNoClone({ atacante: st.meuNome, idFantasma: st.miradoFantasma, dano });
}

const AVISO_DEFESA_PENDENTE = '🛡️ Aguardando a escolha de defesa (Esquiva ou Bloqueio) do alvo. Role o Dano depois do resultado do Acerto.';

// A defesa que o alvo escolheu no Acerto vale também para as condições 'alvo_defende_com' do Dano.
function comDefesaEscolhida(alvo, acerto) {
    if (!alvo) return null;
    const item = acerto && Array.isArray(acerto.alvosArea) ? acerto.alvosArea.find(a => a && a.nome === alvo.nome) : null;
    return item && item.tipoDefesa ? { ...alvo, tipoDefesa: item.tipoDefesa } : alvo;
}

const AtaqueFormContext = createContext(null);


export const STATS_LIST = [
    { value: 'forca', label: 'Forca' }, { value: 'destreza', label: 'Destreza' }, { value: 'inteligencia', label: 'Inteligencia' },
    { value: 'sabedoria', label: 'Sabedoria' }, { value: 'energiaEsp', label: 'Energia Esp.' }, { value: 'carisma', label: 'Carisma' },
    { value: 'stamina', label: 'Stamina' }, { value: 'constituicao', label: 'Constituicao' },
];

export const ENERGIA_LIST = [
    { value: 'mana', label: 'Mana' }, { value: 'aura', label: 'Aura' }, { value: 'chakra', label: 'Chakra' }, { value: 'corpo', label: 'Corpo' },
];

export function useAtaqueForm() {
    const ctx = useContext(AtaqueFormContext);
    if (!ctx) return null;
    return ctx;
}

export function AtaqueFormProvider({ children }) {
    // 🎭 Ficha, nome e save do ATOR: eu mesmo, ou o NPC em que o Mestre está atuando (FichaAlvoProvider do Mapa).
    const { ficha: minhaFicha, updateFicha, nome: meuNome, souEuMesmo } = useFichaAtiva();
    const salvarFichaSilencioso = useCallSaveAtivo();
    // Nome que aparece no feed: o do ator (eu ou o NPC em que o Mestre está atuando).
    const nomeNoFeed = meuNome;
    const souMestre = useStore(s => s.isMestre);
    const personagens = useStore(s => s.personagens); 
    const setAbaAtiva = useStore(s => s.setAbaAtiva);
    const abaAtiva = useStore(s => s.abaAtiva);
    const feedCombate = useStore(s => s.feedCombate);
    const alvoSelecionado = useStore(s => s.alvoSelecionado);
    const divisorPoderMesa = useStore(s => s.divisorPoderMesa);
    // 🔥 No store (não useState local) de propósito: o Mapa monta um AtaqueFormProvider PRÓPRIO,
    // separado do da aba Ataque, só enquanto a aba do Mapa está em foco (ver MapaPanel.jsx >
    // mapaEmFoco) — um useState local perderia esse valor (voltando a desmarcado) toda vez que o
    // provider do Mapa desmontasse/remontasse ao trocar de aba, o que já foi relatado como bug.
    const ignorarTravaAcerto = useStore(s => s.ignorarTravaAcerto);
    const setIgnorarTravaAcerto = useStore(s => s.setIgnorarTravaAcerto);

    const ac = minhaFicha.ataqueConfig || {};

    const [armaStatusUsados, setArmaStatusUsados] = useState(ac.armaStatusUsados || ['forca']);
    const [armaEnergiaCombustao, setArmaEnergiaCombustao] = useState(ac.armaEnergiaCombustao || 'mana');
    const [armaPercEnergia, setArmaPercEnergia] = useState(ac.armaPercEnergia || 0);

    const [critNormalMin, setCritNormalMin] = useState(ac.criticoNormalMin || 16);
    const [critNormalMax, setCritNormalMax] = useState(ac.criticoNormalMax || 18);
    const [critFatalMin, setCritFatalMin] = useState(ac.criticoFatalMin || 19);
    const [critFatalMax, setCritFatalMax] = useState(ac.criticoFatalMax || 20);

    const [autoCritNormal, setAutoCritNormal] = useState(false);
    const [autoCritFatal, setAutoCritFatal] = useState(false);
    const [forcarCritNormal, setForcarCritNormal] = useState(false);
    const [forcarCritFatal, setForcarCritFatal] = useState(false);
    
    // 🌈 null = automático: o elemento da Técnica usada no golpe (core/elementoDoGolpe.js).
    const [elementoEscolhido, setElementoAtivo] = useState(null);
    // 💀 Dano Verdadeiro: ignora Reduções, Resistências, Imunidades e Domínio do alvo (core/reducaoDano.js).
    const [danoVerdadeiro, setDanoVerdadeiro] = useState(false);
    // 🗡️ Tipos de Dano marcados neste golpe (somam aos dos Poderes/Técnicas/arma) e ajuste de circunstância em % (só o Mestre).
    const [tiposDanoGolpe, setTiposDanoGolpe] = useState([]);
    // 🗡️ Tipo escolhido na hora para cada fonte com `tiposDanoEscolha` (core/usoHabilidade.js): { 'p:12': 'cortante' }.
    const [escolhaTiposGolpe, setEscolhaTiposGolpe] = useState({});
    const [ajusteGolpe, setAjusteGolpe] = useState('');
    const marcasDoGolpeRef = useRef({ tipos: [], ajuste: 0, escolhas: {} }); // os golpes de Reuso valem as marcas do 1º golpe

    const [skillConfigs, setSkillConfigs] = useState({});
    const [podeRolarDano, setPodeRolarDano] = useState(true);
    const [furiaAcalmadaMsg, setFuriaAcalmadaMsg] = useState(false);

    const [customFormula, setCustomFormula] = useState('');
    const [formulaProporcional, setFormulaProporcional] = useState(false); // 🎲 só neste golpe: cada ponto rolado vale uma fração da Vida do alvo
    const [customLetalidade, setCustomLetalidade] = useState(0);
    const [customEnergiaTipo, setCustomEnergiaTipo] = useState('nenhum');
    const [customEnergiaCusto, setCustomEnergiaCusto] = useState(0);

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

    const elementosDinamicos = useMemo(() => {
        const baseArray = ELEMENTOS_DO_GOLPE;
        const overridesObj = overridesCompendio['elementos'] || {};
        const map = {};
        baseArray.forEach(item => map[item.id] = { ...item });
        Object.keys(overridesObj).forEach(k => {
            if (overridesObj[k].deletado) delete map[k];
            else if (map[k]) map[k] = { ...map[k], ...overridesObj[k] };
            else map[k] = overridesObj[k];
        });
        return Object.values(map);
    }, [overridesCompendio]);

    const multiplicadorFuriaClasse = useMemo(() => {
        let maxFuria = 0;
        const scanFuria = (efs) => {
            if (!efs) return;
            efs.forEach(e => {
                if (!e) return;
                let p = (e.propriedade || '').toLowerCase().trim().normalize("NFD").replace(/[\u0300-\u036f]/g, "");
                if (p === 'furia_berserker') {
                    let v = parseFloat(e.valor) || 0;
                    if (v > maxFuria) maxFuria = v;
                }
            });
        };

        if (minhaFicha) {
            (minhaFicha.poderes || []).forEach(p => { if (!p || itemAnulado(minhaFicha, 'poderes', p.id)) return; if (p.ativa) scanFuria(escalarEfeitosPorEstagio(p.efeitos, p)); scanFuria(p?.efeitosPassivos); });
            (minhaFicha.inventario || []).forEach(i => { if (i && i.equipado) { scanFuria(efeitosAtivosDoItem(i)); scanFuria(i.efeitosPassivos); } });
            (minhaFicha.passivas || []).forEach(p => scanFuria(p.efeitos));
            scanFuria(getEfeitosDeClasse(minhaFicha));
        }

        return maxFuria;
    }, [minhaFicha]);

    // getVidaTotalMaxDisplay já decide a escala ignorando Formas (getMaximoSemFormas) — evita que
    // uma Forma temporária empurre "maxVida" através de uma fronteira de dígitos e infle
    // percAtualLostFloor artificialmente (disparando Fúria Berserker sem o personagem ter perdido
    // Vida de verdade). Usa o TOTAL de Vida (getTetoVida, nunca inflado além do bruto real), não uma barra só.
    const maxVida = minhaFicha ? getVidaTotalMaxDisplay(minhaFicha) : 1;

    const atualVida = minhaFicha?.vida?.atual ?? maxVida;
    const percAtualLostFloor = Math.floor(maxVida > 0 ? Math.max(0, ((maxVida - atualVida) / maxVida) * 100) : 0);
    const furiaMax = minhaFicha?.combate?.furiaMax || 0;
    const percEfetivoParaDisplay = Math.max(percAtualLostFloor, furiaMax);

    const souBerserker = ehBerserker(minhaFicha);
    const multiplicadorFuriaVisor = useMemo(() => {
        // Classe Berserker: escada própria (x1,5 a x20, core/classesMecanicas.js); o bônus mostrado é o ganho (fator - 1).
        if (souBerserker) return Math.round(calcularGanhoBerserker(percEfetivoParaDisplay, getNivelClasse(minhaFicha)) * 1000) / 1000;
        if (percEfetivoParaDisplay === 1) return multiplicadorFuriaClasse;
        else if (percEfetivoParaDisplay >= 2) return percEfetivoParaDisplay;
        return 0;
    }, [percEfetivoParaDisplay, multiplicadorFuriaClasse, souBerserker, minhaFicha, personagens]);

    // 🎯 Alvo do golpe: um personagem de verdade (id 'pj:<nome>', core/alvoCombate.js).
    const alvoAtaque = useMemo(
        () => resolverAlvoCombate(alvoSelecionado, { personagens, meuNome, divisorPoderMesa, fichaAtor: minhaFicha, atorEhMestre: souMestre }),
        [alvoSelecionado, personagens, meuNome, divisorPoderMesa, minhaFicha, souMestre]
    );

    // ⚖️ Disputa de Poder (core/disputaPoder.js): o Poder Atual de quem ataca contra o do alvo
    // decide quanto do dano chega. Prévia só quando há uma entidade como alvo (calcularPoderAtual é
    // pesado: sem alvo não roda a cada mudança da ficha); os disparos calculam na hora do golpe.
    const disputaAlvo = useMemo(
        () => (alvoAtaque ? calcularDisputaPoder(getPoderParaDisputa(minhaFicha, divisorPoderMesa, golpeEquipado(minhaFicha)), getPoderDoAlvo(alvoAtaque), limitePoderDoGolpe(minhaFicha)) : null),
        [alvoAtaque, minhaFicha, divisorPoderMesa]
    );

    const armaInventario = useMemo(() => (minhaFicha.inventario || []).find(i => i.equipado && i.tipo === 'arma'), [minhaFicha.inventario]);
    // ⚔️ A Arma Espiritual equipada (virtual) também conta como arma; ela rola à parte no calcularDano.
    const armaEspiritualEquipada = useMemo(() => armaVirtualDaArmaEspiritual(minhaFicha), [minhaFicha]);
    const armaEquipada = armaInventario || armaEspiritualEquipada || undefined;
    // ♾️ Raridade da arma do golpe para a Adaptação Infinita de quem recebe (a relíquia virtual não tem raridade: Espiritual ou Fantasma Nobre).
    const raridadeDaArma = armaEquipada ? String(armaEquipada.raridade || (armaEquipada === armaEspiritualEquipada ? (chaveReliquiaEmUso(minhaFicha) === 'fantasmaNobre' ? 'fantasma nobre' : 'espiritual') : '')) : '';
    // 🔒 Habilidades de Raça bloqueadas (não despertou / Domínio insuficiente) não entram no golpe, mesmo que estejam ligadas.
    const cenarioRacas = useStore(s => s.cenario);
    // 🌳 O que perdeu o requisito (core/requisitosHabilidade.js) não entra no golpe, mesmo se ainda estiver marcado como ligado.
    const poderesAtivos = useMemo(() => (minhaFicha.poderes || []).filter(p => p && p.ativa && !poderBloqueado(cenarioRacas, minhaFicha, p).bloqueado && !itemAnulado(minhaFicha, 'poderes', p.id) && avaliarRequisitos(minhaFicha, p, cenarioRacas).ok), [minhaFicha, cenarioRacas]);
    const magiasOfensivas = useMemo(() => (minhaFicha.ataquesElementais || []).filter(m => m && m.equipado && m.tipoMecanica !== 'suporte' && !itemAnulado(minhaFicha, 'ataquesElementais', m.id) && avaliarRequisitos(minhaFicha, m, cenarioRacas).ok), [minhaFicha, cenarioRacas]);
    const elementoAtivo = useMemo(() => elementoEscolhido || detectarElementoDoGolpe({ poderes: poderesAtivos, tecnicas: magiasOfensivas, ficha: minhaFicha, comArma: !!armaEquipada }), [elementoEscolhido, poderesAtivos, magiasOfensivas, minhaFicha, armaEquipada]);
    const fontesComEscolhaDeTipo = useMemo(() => fontesComEscolha(poderesAtivos, magiasOfensivas), [poderesAtivos, magiasOfensivas]);

    useEffect(() => {
        if (multiplicadorFuriaClasse > 0 && percAtualLostFloor > furiaMax) {
            updateFicha(f => { if (!f.combate) f.combate = {}; f.combate.furiaMax = percAtualLostFloor; });
            salvarFichaSilencioso();
        }
    }, [percAtualLostFloor, furiaMax, multiplicadorFuriaClasse, updateFicha]);

    useEffect(() => {
        if (!alvoAtaque) {
            setPodeRolarDano(true);
            return;
        }
        const meuUltimoAcerto = [...feedCombate].reverse().find(f => f.nome === nomeNoFeed && f.tipo === 'acerto');

        if (meuUltimoAcerto) {
            let acertou = false;
            if (meuUltimoAcerto.alvosArea && meuUltimoAcerto.alvosArea.length > 0) {
                acertou = meuUltimoAcerto.alvosArea.some(a => a.acertou);
            } else if (alvoAtaque && meuUltimoAcerto.alvoNome === alvoAtaque.nome) {
                acertou = meuUltimoAcerto.acertouAlvo;
            } else if (!alvoAtaque && !meuUltimoAcerto.alvoNome) {
                acertou = true;
            }
            setPodeRolarDano(acertou);
        } else {
            setPodeRolarDano(false);
        }
    }, [feedCombate, nomeNoFeed, alvoAtaque]);

    useEffect(() => {
        const ac2 = minhaFicha.ataqueConfig || {};
        setArmaStatusUsados(ac2.armaStatusUsados || ['forca']); setArmaEnergiaCombustao(ac2.armaEnergiaCombustao || 'mana');
        setArmaPercEnergia(ac2.armaPercEnergia || 0); setCritNormalMin(ac2.criticoNormalMin || 16);
        setCritNormalMax(ac2.criticoNormalMax || 18); setCritFatalMin(ac2.criticoFatalMin || 19);
        setCritFatalMax(ac2.criticoFatalMax || 20);
    }, [minhaFicha.ataqueConfig]);

    // 💥 Crítico e Crítico Fatal (core/critico.js): faixas da ficha abaixadas pelos efeitos MARGEM_CRITICO / MARGEM_CRITICO_FATAL (o menor N
    // vale) e Crítico automático por efeito (ex.: contra alvo Surpreso, com a condição do efeito checada no alvo escolhido).
    // A defesa que o alvo escolheu no último Acerto vale para as condições 'alvo_defende_com' do Crítico.
    const contextoCritico = useMemo(() => {
        const acerto = [...feedCombate].reverse().find(x => x && x.nome === nomeNoFeed && x.tipo === 'acerto');
        return montarContextoDeCombate(minhaFicha, comDefesaEscolhida(alvoAtaque, acerto), meuNome, acerto);
    }, [minhaFicha, alvoAtaque, meuNome, feedCombate, nomeNoFeed]);
    const faixasCritico = useMemo(() => calcularFaixasCritico(
        { normalMin: critNormalMin, normalMax: critNormalMax, fatalMin: critFatalMin, fatalMax: critFatalMax },
        menorValorDeEfeitos(minhaFicha, 'margem_critico', contextoCritico),
        menorValorDeEfeitos(minhaFicha, 'margem_critico_fatal', contextoCritico)
    ), [minhaFicha, contextoCritico, critNormalMin, critNormalMax, critFatalMin, critFatalMax]);
    const criticoPorEfeito = useMemo(() => {
        const soma = (atributo) => valoresDeEfeitos(minhaFicha, atributo, { contexto: contextoCritico }).reduce((s, v) => s + v, 0);
        return { normal: soma('critico_automatico') > 0, fatal: soma('critico_fatal_automatico') > 0 };
    }, [minhaFicha, contextoCritico]);

    useEffect(() => {
        const lastAcerto = [...feedCombate].reverse().find(f => f.nome === nomeNoFeed && f.tipo === 'acerto');
        if (lastAcerto && (lastAcerto.dadoNatural || lastAcerto.rolagem)) {
            // O dado natural vem pronto do Acerto; entradas antigas do feed (sem ele) ainda têm o texto da rolagem lido pelo formato antigo.
            const natural = Number(lastAcerto.dadoNatural);
            const dado = Number.isFinite(natural) && natural > 0 ? natural : maiorDadoDaRolagem(lastAcerto.rolagem);
            const crit = classificarCritico(dado, faixasCritico);
            setAutoCritFatal(crit === 'fatal');
            setAutoCritNormal(crit === 'normal');
        } else {
            setAutoCritFatal(false); setAutoCritNormal(false);
        }
    }, [feedCombate, nomeNoFeed, faixasCritico]);

    useEffect(() => {
        const configs = {};
        poderesAtivos.forEach(p => { configs[p.id] = { statusUsados: p.statusUsados || (temFatores(p) ? [] : ['forca']), energiaCombustao: p.energiaCombustao || 'mana', comoPoder: !!p.comoPoder, percComoPoder: p.percComoPoder, ...(p.percCusto !== undefined && { percCusto: p.percCusto }) }; });
        magiasOfensivas.forEach(m => { configs[m.id] = { statusUsados: m.statusUsados || ['inteligencia'], energiaCombustao: energiaDaTecnica(minhaFicha, m), comoPoder: !!m.comoPoder, percComoPoder: m.percComoPoder, ...(m.percCusto !== undefined && { percCusto: m.percCusto }) }; });
        setSkillConfigs(configs);
    }, [minhaFicha.poderes, minhaFicha.ataquesElementais]);

    const acalmarFuria = useCallback((e) => {
        e.preventDefault(); updateFicha(f => { if (!f.combate) f.combate = {}; f.combate.furiaMax = percAtualLostFloor; });
        salvarFichaSilencioso(); setFuriaAcalmadaMsg(true); setTimeout(() => setFuriaAcalmadaMsg(false), 2000);
    }, [updateFicha, percAtualLostFloor]);

    const updateSkillConfig = useCallback((id, field, value) => { setSkillConfigs(prev => ({ ...prev, [id]: { ...prev[id], [field]: value } })); }, []);
    const toggleSkillStat = useCallback((id, statValue) => {
        setSkillConfigs(prev => {
            const current = prev[id]?.statusUsados || ['forca'];
            const updated = current.includes(statValue) ? current.filter(v => v !== statValue) : [...current, statValue];
            // Com N x atributo (statusFatores) pode ficar sem nenhum status marcado: o 1x implícito de Força não volta.
            const aceitaVazio = temFatores(poderesAtivos.find(p => p.id === id));
            return { ...prev, [id]: { ...prev[id], statusUsados: updated.length > 0 || aceitaVazio ? updated : ['forca'] } };
        });
    }, [poderesAtivos]);

    // ⚔️ Equipar/desequipar a relíquia pelo Livro: o MESMO flag do Altar da Relíquia (equipada). `chave`: 'armaEspiritual' ou
    // 'fantasmaNobre' (sem ela, a que está em uso). Equipar uma guarda a outra (core/acessoArmaEspiritual.js).
    const alternarArmaEspiritual = useCallback((chave) => {
        let guardadas = [];
        updateFicha(f => {
            alternarEquipReliquia(f, typeof chave === 'string' ? chave : chaveReliquiaEmUso(f));
            guardadas = acertarDependentes(f).guardadas;
        });
        salvarFichaSilencioso();
        if (guardadas.length > 0) alert(`Pelo contrato, ${guardadas.join(', ')} saiu da mão.`);
    }, [updateFicha, salvarFichaSilencioso]);

    const toggleArmaStat = useCallback((statValue) => {
        setArmaStatusUsados(prev => {
            if (prev.includes(statValue)) return prev.filter(v => v !== statValue);
            return [...prev, statValue];
        });
    }, []);

    const salvarConfigAtaque = useCallback(() => {
        updateFicha((ficha) => {
            if (!ficha.ataqueConfig) ficha.ataqueConfig = {};
            ficha.ataqueConfig.armaStatusUsados = armaStatusUsados; ficha.ataqueConfig.armaEnergiaCombustao = armaEnergiaCombustao;
            ficha.ataqueConfig.armaPercEnergia = parseFloat(armaPercEnergia) || 0; ficha.ataqueConfig.criticoNormalMin = parseInt(critNormalMin) || 16;
            ficha.ataqueConfig.criticoNormalMax = parseInt(critNormalMax) || 18; ficha.ataqueConfig.criticoFatalMin = parseInt(critFatalMin) || 19;
            ficha.ataqueConfig.criticoFatalMax = parseInt(critFatalMax) || 20;

            if (ficha.poderes) ficha.poderes.forEach(p => { if (p && skillConfigs[p.id]) { p.statusUsados = skillConfigs[p.id].statusUsados; p.energiaCombustao = skillConfigs[p.id].energiaCombustao; p.comoPoder = !!skillConfigs[p.id].comoPoder; p.percComoPoder = skillConfigs[p.id].percComoPoder; if (skillConfigs[p.id].percCusto !== undefined) p.percCusto = skillConfigs[p.id].percCusto; else if ('percCusto' in skillConfigs[p.id]) delete p.percCusto; } });
            if (ficha.ataquesElementais) ficha.ataquesElementais.forEach(m => { if (m && skillConfigs[m.id]) { m.statusUsados = skillConfigs[m.id].statusUsados; gravarEnergiaNaTecnica(m, skillConfigs[m.id].energiaCombustao); m.comoPoder = !!skillConfigs[m.id].comoPoder; m.percComoPoder = skillConfigs[m.id].percComoPoder; if (skillConfigs[m.id].percCusto !== undefined) m.percCusto = skillConfigs[m.id].percCusto; else if ('percCusto' in skillConfigs[m.id]) delete m.percCusto; } });
        });
        salvarFichaSilencioso();
    }, [updateFicha, armaStatusUsados, armaEnergiaCombustao, armaPercEnergia, critNormalMin, critNormalMax, critFatalMin, critFatalMax, skillConfigs]);

    const salvarFormula = useCallback(() => {
        const nomeForm = window.prompt("Como deseja nomear esta fórmula de ataque?");
        if (!nomeForm || !nomeForm.trim()) return;

        updateFicha(ficha => {
            if (!ficha.ataqueConfig) ficha.ataqueConfig = {};
            if (!ficha.ataqueConfig.formulasSalvas) ficha.ataqueConfig.formulasSalvas = [];
            ficha.ataqueConfig.formulasSalvas.push({
                id: Date.now(),
                versao: VERSAO_ATAQUE_SALVO,
                nome: nomeForm.trim(),
                formula: customFormula,
                letalidade: parseInt(customLetalidade) || 0,
                energiaTipo: customEnergiaTipo,
                energiaCusto: parseFloat(customEnergiaCusto) || 0
            });
        });
        salvarFichaSilencioso();
    }, [customFormula, customLetalidade, customEnergiaTipo, customEnergiaCusto, updateFicha]);

    const deletarFormula = useCallback((id) => {
        updateFicha(ficha => {
            if (ficha.ataqueConfig && ficha.ataqueConfig.formulasSalvas) {
                ficha.ataqueConfig.formulasSalvas = ficha.ataqueConfig.formulasSalvas.filter(f => f.id !== id);
            }
        });
        salvarFichaSilencioso();
    }, [updateFicha]);

    const rolarDanoCustomizado = useCallback((formulaOverride, letalidadeOverride, energiaTipoOverride, energiaCustoOverride) => {
        // A fórmula livre não usa as Técnicas: sem escolha, não tem elemento.
        const elementoAtivo = elementoEscolhido || SEM_ELEMENTO;
        // 🛡️ Regra de PvP (core/alvoCombate.js): jogador x jogador só em combate.
        if (alvoAtaque && alvoAtaque.bloqueado) { alert(alvoAtaque.bloqueado); return; }
        // 🛡️ Acerto ainda esperando a escolha de defesa: o Dano espera todos os alvos.
        if (temDefesaPendente(nomeNoFeed)) { alert(AVISO_DEFESA_PENDENTE); return; }
        // ⚡ Alvo ajustando o Poder (Reação): o Dano espera a confirmação dele.
        if (!podeAplicarDanoNoAlvo(alvoAtaque, { souMestre })) return;
        const formAtiva = formulaOverride !== undefined ? formulaOverride : customFormula;
        const letalAtiva = letalidadeOverride !== undefined ? letalidadeOverride : customLetalidade;
        const tipoAtiva = energiaTipoOverride !== undefined ? energiaTipoOverride : customEnergiaTipo;
        const custoAtiva = energiaCustoOverride !== undefined ? energiaCustoOverride : customEnergiaCusto;

        if (!formAtiva.trim()) return;

        let expressao = formAtiva.toLowerCase().replace(/\s+/g, '').replace(/x/g, '*');
        
        if (/[^0-9d\*\+\-\/\(\)\.]/.test(expressao)) {
            alert('Fórmula inválida! Use apenas números, d, x, *, +, -, / e parênteses.\nEx: ((5d10x61000)x2)x20');
            return;
        }

        let rollsLog = [];
        let stringCalculo = expressao;

        expressao = expressao.replace(/(\d+)d(\d+)/g, (match, qtdStr, facesStr) => {
            const qtd = parseInt(qtdStr);
            const faces = parseInt(facesStr);
            let soma = 0;
            let resultados = [];
            const qtdSegura = Math.min(qtd, 1000); 
            
            for (let i = 0; i < qtdSegura; i++) {
                const r = Math.floor(Math.random() * faces) + 1;
                soma += r;
                resultados.push(r);
            }
            
            const logDados = resultados.length <= 30 
                ? `[${resultados.join(', ')}]` 
                : `[${resultados.slice(0, 30).join(', ')}... e mais ${resultados.length - 30}]`;
                
            rollsLog.push(`${qtdSegura}d${faces}: ${logDados} = ${soma}`);
            stringCalculo = stringCalculo.replace(match, `<span style="color:#00ffcc; font-weight:bold;">${soma}</span>`);
            return soma;
        });

        try {
            const resultadoFinal = new Function('return ' + expressao)();
            
            if (isNaN(resultadoFinal) || !isFinite(resultadoFinal)) throw new Error("Cálculo infinito");

            const letalExtra = parseInt(letalAtiva) || 0;
            
            // 🔥 CORREÇÃO: Leitura de Notação Científica para Dano Astronômico 🔥
            let digitosGerais = 0;
            const strNum = String(Math.floor(Math.abs(resultadoFinal)));
            if (strNum.includes('e')) {
                const parts = strNum.split('e');
                digitosGerais = parseInt(parts[1].replace('+', '')) + 1;
            } else {
                digitosGerais = strNum.length;
            }

            const letalidadePorTamanho = Math.max(0, digitosGerais - 8);
            const danoReduzido = letalidadePorTamanho > 0 
                ? Math.floor(resultadoFinal / Math.pow(10, letalidadePorTamanho)) 
                : Math.floor(resultadoFinal);

            const letalidadeCalculada = letalidadePorTamanho + letalExtra;

            const percNum = parseFloat(custoAtiva) || 0;
            let logEnergia = '';
            if (tipoAtiva && tipoAtiva !== 'nenhum' && percNum > 0) {
                // 🔥 CORREÇÃO (6ª rodada, mesma causa de PoderesFormContext.jsx > dispararAtaque):
                // usava o máximo BRUTO (getMaximo) pra calcular o %, mas subtraía do "atual" já
                // guardado na escala comprimida — dreno gigantesco e desproporcional. Agora usa
                // getVitalMxDisplay (mesma escala do "atual").
                const maxEnergia = getVitalMxDisplay(tipoAtiva, minhaFicha) || 0;
                const custoCalculado = Math.floor(((maxEnergia * percNum) / 100) * fatorCustoDosEstados(minhaFicha, tipoAtiva));

                let drenadoLivre = 0;
                updateFicha(ficha => {
                    if (ficha[tipoAtiva]) {
                        const antesZenkai = ficha[tipoAtiva].atual || 0;
                        ficha[tipoAtiva].atual = Math.max(0, antesZenkai - custoCalculado);
                        drenadoLivre = antesZenkai - ficha[tipoAtiva].atual;
                        registrarGastoDeEnergia(ficha, { drenos: [{ key: tipoAtiva, valor: drenadoLivre }] }); // 💥 Zenkai: o que foi realmente drenado
                    }
                });
                salvarFichaSilencioso();
                absorverGastoDoGolpe([{ key: tipoAtiva, valor: drenadoLivre }], { atacante: meuNome, fichaAtacante: minhaFicha }); // 🌀 Domínio Simples de outro
                logEnergia = `⚡ Consumiu ${percNum}% de ${tipoAtiva.toUpperCase()} (${custoCalculado.toLocaleString('pt-BR')} pts)`;
            }

            let detalheConta = `<div style="margin-top: 15px; padding: 10px; background: rgba(0,0,0,0.4); border-radius: 5px; border-left: 4px solid #ff00ff; font-family: monospace; font-size: 0.95em; color: #ccc;">`;
            detalheConta += `<strong style="color:#ff00ff; font-size:1.1em; letter-spacing:1px;">[ CÁLCULO MANUAL LIVRE ]</strong><br/><br/>`;
            detalheConta += `<strong>Fórmula Original:</strong> <span style="color:#fff">${formAtiva}</span><br/><br/>`;
            
            if (rollsLog.length > 0) {
                detalheConta += `<strong>🎲 Dados Rolados:</strong><br/>${rollsLog.join('<br/>')}<br/><br/>`;
            }
            
            detalheConta += `<strong>Dano Bruto Calculado:</strong> ${resultadoFinal.toLocaleString('pt-BR')}<br/>`;
            detalheConta += `<strong>Cálculo:</strong> ${stringCalculo} = <strong style="color:#ff003c; font-size:1.2em;">${resultadoFinal.toLocaleString('pt-BR')}</strong>`;
            if (formulaProporcional) detalheConta += '<br/><strong>🎲 Proporcional à Vida do alvo:</strong> cada ponto rolado vale uma fração da Vida dele.';
            if (logEnergia && separarEnergias(minhaFicha, [tipoAtiva]).escondidas.length === 0) {
                detalheConta += `<br/><br/><span style="color:#00ffcc; font-weight:bold;">${logEnergia} debitado diretamente da ficha!</span>`;
            }
            detalheConta += `</div>`;

            let extraFeed = {};
            let fatorVidaAlvo = 1;
            const tiposLivres = normalizarTiposDano(tiposDanoGolpe);
            const ajusteLivre = souMestre ? (parseFloat(ajusteGolpe) || 0) : 0;
            const acertoDoLivre = [...(useStore.getState?.()?.feedCombate || [])].reverse().find(f => f && f.nome === nomeNoFeed && f.tipo === 'acerto');
            const energiasLivres = tipoAtiva && tipoAtiva !== 'nenhum' && percNum > 0 ? [tipoAtiva] : [];
            const limitePoder = limitePoderDoGolpe(minhaFicha);
            const meuPoderDisputa = getPoderParaDisputa(minhaFicha, divisorPoderMesa, { ...golpeEquipado(minhaFicha), vantagemLiquida: Number((acertoDoLivre || {}).vantagemLiquida) || 0, alvo: acertoDoLivre && acertoDoLivre.areaEf > 0 ? null : alvoAtaque, energias: energiasLivres });
            let arremessoLivre = null; // o que este golpe conta ao arremesso (core/arremessoAutomatico.js)
            const marcasLivre = marcasDasFontes(armaEquipada ? [armaEquipada] : []); // 🔏 a arma equipada dá a marca (ex.: Selo) ao golpe livre
            const posGolpeLivre = criarPosGolpe({ estados: coletarEstadosDoGolpe({ extras: minhaFicha.ataqueConfig && minhaFicha.ataqueConfig.estadosGolpe, fichaAtacante: minhaFicha }), danoOriginal: danoReduzido, nomeAtacante: nomeNoFeed, marcas: marcasLivre, tiposDano: tiposLivres, tipoGolpe: tipoDoGolpeDaFicha(minhaFicha), elemento: elementoAtivo, energias: energiasLivres, energiaOculta: separarEnergias(minhaFicha, energiasLivres).escondidas.length > 0 });
            if (alvoAtaque && alvoSelecionado) {
                const disputa = calcularDisputaPoder(meuPoderDisputa, getPoderDoAlvo(alvoAtaque), limitePoder);
                // O número rolado já é o dano, como no Ataque. Só com a caixa marcada ele vira proporcional à Vida do alvo (core/danoProporcional.js).
                const vidaAlvo = getVidaMaxExibidaAlvo(alvoAtaque);
                const pontosVida = getPontosVidaTotal(useStore.getState().cenario);
                if (formulaProporcional) fatorVidaAlvo = getFatorVida(vidaAlvo, pontosVida);
                // ❤️‍🔥 O dado proporcional vira pontos de golpe; a barra recebe a mesma fração depois do escudo.
                const fatorVidaCombateAlvo = fatorDaFicha(alvoAtaque.ficha);
                const comEstados = danoComEstadosDoAlvo(formulaProporcional ? paraPontos(escalarDanoPelaVida(danoReduzido, vidaAlvo, pontosVida), fatorVidaCombateAlvo) : danoReduzido, alvoAtaque.ficha, alvoAtaque.nome); // 💥 estados do alvo que somam dano ao ser atingido
                if (comEstados.texto) posGolpeLivre.adicionarTextos({ textos: [comEstados.texto] });
                const danoAposDisputa = aplicarDisputaAoDano(comEstados.dano, disputa);
                // 🛡️ Alvo-personagem: Reduções/Resistências/Domínio da ficha dele, em sequência.
                // 🌊 O elemento com que o alvo se defendeu deste Acerto vale também aqui.
                const itemDoAcerto = Object.values((acertoDoLivre || {}).alvosArea || {}).find(a => a && a.acertou && a.nome === alvoAtaque.nome);
                const reducaoAlvo = reduzirDanoNoAlvo(alvoAtaque, danoAposDisputa, elementoAtivo, { defesaElemental: itemDoAcerto && itemDoAcerto.defesaElemental, nivelAtacante: nivelNaInteracao(minhaFicha, elementoAtivo), energias: energiasLivres, energiaOculta: separarEnergias(minhaFicha, energiasLivres).escondidas.length > 0, verdadeiro: danoVerdadeiro, tipoGolpe: tipoDoGolpeDaFicha(minhaFicha), tiposDano: tiposLivres, ajuste: ajusteLivre, cenario: useStore.getState?.()?.cenario, dominioSimples: dominioSimplesAlcanca(minhaFicha, alvoAtaque && alvoAtaque.ficha, useStore.getState?.()?.cenario) });
                const danoNoAlvo = posGolpeLivre.aplicar(alvoSelecionado, alvoAtaque, reducaoAlvo.final, { atravessou: reducaoAlvo.atravessou });
                // Escala: dano exibido -> Vida bruta do alvo (core/vitals.js > danoExibidoParaBruto).
                const hpAnterior = alvoAtaque.hpAtual || 0;
                const naBarra = paraBarra(danoNoAlvo, fatorVidaCombateAlvo);
                const novoHp = Math.max(0, hpAnterior - danoExibidoParaBruto(naBarra));
                const hpAnteriorExibido = hpAnterior / FATOR_EXIBICAO_VITAIS;
                const resGravacao = gravarVidaDoAlvo(alvoSelecionado, posGolpeLivre.alvoParaGravar(alvoSelecionado, alvoAtaque), novoHp, { elemento: elementoAtivo, golpe: posGolpeLivre.golpe(), ...(naBarra !== danoNoAlvo && { pontos: danoNoAlvo }) });
                posGolpeLivre.adicionarTextos(resGravacao);
                // Se um gatilho do alvo (Negar morte etc.) mudou o desfecho, o feed usa a Vida FINAL (sem gatilhos: idêntico ao cálculo de antes).
                const hpFinal = resGravacao && resGravacao.textos && resGravacao.textos.length > 0 && Number.isFinite(resGravacao.vidaFinalBruta) ? resGravacao.vidaFinalBruta : novoHp;
                arremessoLivre = dadosDoGolpe({ ficha: alvoAtaque.ficha, disputa, dano: danoNoAlvo, vidaAntes: hpAnterior, vidaDepois: hpFinal, atravessou: reducaoAlvo.atravessou });
                extraFeed = {
                    alvoNome: alvoAtaque.nome, alvoSobreviveu: hpFinal > 0, overkill: hpFinal > 0 ? 0 : (naBarra > hpAnteriorExibido ? Math.floor(naBarra - hpAnteriorExibido) : 0),
                    ...(naBarra !== danoNoAlvo ? { danoNaBarra: Math.floor(naBarra) } : {}),
                    danoAplicado: danoNoAlvo, fatorVida: fatorVidaAlvo, ...(reducaoAlvo.texto ? { textoReducao: reducaoAlvo.texto } : {}), ...(reducaoAlvo.avisoEnergia ? { avisosEnergia: [reducaoAlvo.avisoEnergia] } : {}), ...(disputa.ativa ? { textoDisputa: descreverDisputa(disputa), efetividade: classificarEfetividade(disputa) } : {})
                };
            }

            extraFeed = posGolpeLivre.comAvisosDeEnergia(extraFeed);
            extraFeed = { ...extraFeed, ...finalizarPosGolpe(posGolpeLivre, tiposLivres, danoVerdadeiro, elementoAtivo, energiasLivres), ...(tiposLivres.length > 0 ? { tiposDano: tiposLivres } : {}), ...(ajusteLivre ? { ajusteGolpe: ajusteLivre } : {}) };
            const { visiveis: energiasManual, escondidas: escondidasManual } = separarEnergias(minhaFicha, (tipoAtiva && tipoAtiva !== 'nenhum' && percNum > 0) ? [tipoAtiva] : []);
            const feedData = {
                tipo: 'dano', ts: Date.now(), nome: nomeNoFeed, ...(ultimoAcertoTs(useStore.getState?.()?.feedCombate, nomeNoFeed) ? { golpeAcertoTs: ultimoAcertoTs(useStore.getState?.()?.feedCombate, nomeNoFeed) } : {}), dano: Math.floor(danoReduzido), letalidade: letalidadeCalculada, poderAtacante: meuPoderDisputa, ...(limitePoder ? { limitePoder } : {}), tipoGolpe: tipoDoGolpeDaFicha(minhaFicha),
                tipoAtaque: classificarAtaque({ elemento: elementoAtivo, energias: energiasManual }).rotulo, energiasUsadas: energiasManual, ...(escondidasManual.length > 0 ? { energiasEscondidas: escondidasManual } : {}),
                rolagem: `${rollsLog.length > 0 ? rollsLog.length + ' rolagem(ns)' : 'Cálculo Direto'}`, rolagemMagica: "",
                atributosUsados: 'Manual', ...detalheDaEnergia(escondidasManual, logEnergia ? `(${logEnergia})` : ''),
                armaStr: ' (Fórmula Livre)', detalheConta: detalheConta,
                elemento: elementoAtivo,
                ...extraFeed
            };

            enviarParaFeed(feedData);
            golpearCloneMirado(feedData.dano);
            if (arremessoLivre) { const alvoId = String(alvoSelecionado).replace(/^pj:/, ''); pedirEmpurrao({ atacante: nomeNoFeed, alvos: [alvoId], casas: 0, fonte: 'Golpe', dados: { [alvoId]: arremessoLivre }, marcas: marcasLivre }); }
            // 🔥 Só força a troca pra aba do Log se quem rolou não estiver já no Mapa — lá o
            // resultado já aparece ao vivo na Moldura de combate (MapaHologramaAcao), então
            // arrancar o jogador pro Log no meio de um combate no Mapa (ver
            // MapaCombate.jsx > MapaAtaquesSalvos, que reusa esta MESMA função pra rolar
            // fórmulas salvas direto do Mapa) seria uma navegação indesejada.
            if (abaAtiva !== 'aba-mapa') setAbaAtiva('aba-log');
            // O Dano Verdadeiro, os Tipos marcados e o ajuste valem só para este golpe.
            setDanoVerdadeiro(false); setTiposDanoGolpe([]); setAjusteGolpe('');
            setFormulaProporcional(false);
            if (formulaOverride === undefined) { setCustomFormula(''); }
        } catch (e) {
            alert('Erro ao calcular a fórmula matemática. Verifique se os parênteses fecham corretamente.');
        }
    }, [customFormula, formulaProporcional, customLetalidade, customEnergiaTipo, customEnergiaCusto, meuNome, nomeNoFeed, alvoAtaque, alvoSelecionado, setAbaAtiva, abaAtiva, updateFicha, minhaFicha, elementoEscolhido, divisorPoderMesa, danoVerdadeiro, souMestre, tiposDanoGolpe, ajusteGolpe, armaEquipada]);

    // 🩸↩️ Fecha o pós-golpe (services/posGolpe.js): o Dano que o Reflexo de alguém devolveu cai em MIM (com as minhas Reduções) e os
    // textos de estados/reflexo vão para o Feed. Devolve os campos extras do Feed.
    // `verdadeiro` = o golpe é Dano Verdadeiro (interruptor ou algum Poder dele): vale também para o que for devolvido.
    const finalizarPosGolpe = (pg, tiposDano = [], verdadeiro = danoVerdadeiro, elementoDoGolpe = elementoAtivo, energias = undefined) => {
        const { textos, danoAtacante, danoAtacanteAntesDaCena = 0, aoAcertar, critico, roubado } = pg.resultado();
        // 🔔 Gatilhos `acertou` (core/gatilhos.js): UMA vez por golpe (também em área), só se algum alvo sofreu Dano.
        if (pg.causouDano()) { const g = dispararEventoMeu({ tipo: 'acertou', nivel: pg.golpe().nivel }, { nome: nomeNoFeed, mantemSemEncadeio: true, alvo: pg.alvoAtingido() }); g.textos.forEach(t => textos.push(`🔔 ${t}`)); }
        // 👑 Dominação Monárquica (core/absorcaoEA.js): com a EA equipada, cada golpe que causa Dano absorve 1 Alma.
        if (pg.causouDano() && chaveDaEAEmUso(minhaFicha)) {
            let almas = null;
            updateFicha(ficha => { almas = absorverAlma(ficha); });
            if (almas !== null) { salvarFichaSilencioso(); textos.push(`👑 Dominação Monárquica: +1 Alma absorvida (${almas}).`); }
        }
        // 🔔 Gatilhos de quem foi atingido que agem em mim (dano devolvido, estado, enfraquecer).
        aplicarExternosDeGatilhos(pg.externosDosAlvos()).forEach(t => textos.push(`🔔 ${t}`));
        // 💚 Ao acertar (core/aoAcertar.js): cura/energia de quem acertou, UMA vez por golpe e só se algum alvo sofreu Dano.
        if (aoAcertar && aoAcertar.length > 0) {
            let frases = [];
            updateFicha(ficha => { frases = aplicarAoAcertarNoRascunho(ficha, aoAcertar, { critico, fatorVida: fatorDaFicha(ficha) }); });
            if (frases.length > 0) { salvarFichaSilencioso(); frases.forEach(t => textos.push(t)); }
        }
        // 🕳️ Dreno com `roubar`: o que saiu dos alvos entra em quem acertou.
        if (roubado && Object.keys(roubado).length > 0) {
            let frases = [];
            updateFicha(ficha => { frases = aplicarRoubadoNoRascunho(ficha, roubado); });
            if (frases.length > 0) { salvarFichaSilencioso(); frases.forEach(t => textos.push(t)); }
        }
        if (danoAtacante > 0) {
            const eu = montarAlvoPersonagem(meuNome, minhaFicha, divisorPoderMesa);
            // 🌦️ A Cena entra uma vez só: apenas na parte devolvida que ainda não passou por ela.
            const comCena = verdadeiro ? danoAtacanteAntesDaCena : aplicarReducoesSequenciais(danoAtacanteAntesDaCena, passosDoCenario(useStore.getState?.()?.cenario, { elemento: elementoDoGolpe, tiposDano })).final;
            const devolvido = danoAtacante - danoAtacanteAntesDaCena + comCena;
            const dano = eu ? reduzirDanoNoAlvo(eu, devolvido, elementoDoGolpe, { verdadeiro, tiposDano, energias }).final : devolvido;
            // 🛡️ O Reflexo devolvido passa pelo escudo de quem atacou antes da Vida.
            let textoEscudo = ''; let textoGatilhosReflexo = '';
            // (Reflexo: o atacante-personagem não é conhecido aqui, então "dano no atacante" é ignorado com aviso.)
            const decisoesReflexo = souEuMesmo === false ? {} : perguntarGatilhosDeDano(minhaFicha, dano, { nome: nomeNoFeed, nomeEscudo: nomeNoFeed }); // só o dono é perguntado
            const escolhaDoDono = souEuMesmo === false ? undefined : criarEscolhaDoDono();
            updateFicha(ficha => { if (ficha.vida) { const r = aplicarDanoNaVidaDaFicha(ficha, dano, { nome: nomeNoFeed, nomeEscudo: nomeNoFeed, decisoes: decisoesReflexo, escolher: escolhaDoDono }); textoEscudo = r.textoEscudo; textoGatilhosReflexo = textoDosGatilhos(r); } });
            salvarFichaSilencioso();
            if (textoEscudo) textos.push(`🛡️ ${textoEscudo}`);
            if (textoGatilhosReflexo) textos.push(textoGatilhosReflexo);
            textos.push(`💥 O Reflexo devolveu ${Math.floor(dano).toLocaleString('pt-BR')} de dano em ${nomeNoFeed}!`);
        }
        return textos.length > 0 ? { textoPosGolpe: textos } : {};
    };

    // 💾 `salvo` (opcional): ataque salvo (core/ataquesSalvos.js). Roda com a configuração guardada, mas SEMPRE
    // recalculado pela engine de hoje; sem `salvo` usa o que está montado na tela.
    // 🔁 `reuso` (core/reutilizacao.js): { indice, total, reut, fonteId, dadoExtra?, hp } quando esta chamada é um REUSO do golpe que acabou de ser rolado
    // (sem custo de energia/Ação, sem contar no "ataques do turno", sem crítico forçado e lendo os alvos FRESCOS do store, pois o golpe anterior já os feriu).
    // As chamadas de reuso saem do laço no fim do 1º golpe (executarRef). `hp` = Vida dos alvos já atualizada pelos golpes anteriores deste laço.
    const alvoAtaqueDaTela = alvoAtaque; const personagensDaTela = personagens; const minhaFichaDaTela = minhaFicha;
    // `opcoes` (core/opcoesGolpe.js): energia/débito/como Poder escolhidos no atalho do Mapa, só para este disparo.
    const executarRolarDano = useCallback((salvo, reuso = null, opcoes = null) => {
        const ehReuso = !!reuso;
        const rastroHp = (reuso && reuso.hp) || {};
        const rastroEsc = (reuso && reuso.esc) || {}; // escudos pós-absorção por alvo-personagem, carregados entre os reusos (sem reler o store)
        const rastroEst = (reuso && reuso.est) || {}; // idem para os estados e a duração deles
        const dadosArremesso = {}; // por alvo: o que o golpe conta ao arremesso
        const idsAlvos = []; // alvos tocados por este golpe (o laço de reusos para quando todos já caíram ou saíram do store)
        // Nos reusos os alvos vêm do store de AGORA (nas chamadas normais, os da tela, como sempre). As constantes abaixo sombreiam as da tela de propósito.
        const estadoAgora = ehReuso ? useStore.getState() : null;
        const personagens = ehReuso ? (estadoAgora.personagens || {}) : personagensDaTela;
        // Nos reusos a ficha do ator também é a de AGORA (o contador de ataques do turno já subiu: "primeiro ataque do turno" não vale).
        const minhaFicha = ehReuso && souEuMesmo !== false ? (estadoAgora.minhaFicha || minhaFichaDaTela) : minhaFichaDaTela;
        const alvoAtaque = ehReuso ? resolverAlvoCombate(alvoSelecionado, { personagens, meuNome, divisorPoderMesa, fichaAtor: minhaFicha, atorEhMestre: souMestre }) : alvoAtaqueDaTela;
        const alvoAtaqueBruto = alvoAtaque;
        // Alvo-personagem nos reusos: parte da Vida/escudos que ESTE laço já gravou (alvo.fichaFixa = não relê o store).
        const comRastro = (id, d) => {
            if (!ehReuso || !d || !d.isPersonagem || !d.ficha || (rastroEsc[id] === undefined && rastroHp[id] === undefined && !rastroEst[id])) return d;
            const ficha = { ...d.ficha };
            if (rastroHp[id] !== undefined) ficha.vida = { ...(d.ficha.vida || {}), atual: Math.min(Number(d.ficha.vida && d.ficha.vida.atual) || 0, rastroHp[id]) };
            if (rastroEsc[id] !== undefined) { if (rastroEsc[id].length > 0) ficha.escudos = rastroEsc[id]; else delete ficha.escudos; }
            if (rastroEst[id]) { ficha.condicoes = rastroEst[id].condicoes; ficha.duracaoEstados = rastroEst[id].duracaoEstados; }
            return { ...d, ficha, fichaFixa: true };
        };
        const hpDe = (id, d) => { const atual = Number(d && d.hpAtual) || 0; return rastroHp[id] !== undefined ? Math.min(atual, rastroHp[id]) : atual; };
        // 🛡️ Regra de PvP (core/alvoCombate.js): jogador x jogador só em combate.
        if (alvoAtaque && alvoAtaque.bloqueado) { alert(alvoAtaque.bloqueado); return false; }
        // 🛡️ Acerto ainda esperando a escolha de defesa: o Dano espera todos os alvos.
        if (!ehReuso && temDefesaPendente(nomeNoFeed)) { alert(AVISO_DEFESA_PENDENTE); return false; }
        // ⚡ Alvo(s) ajustando o Poder (Reação): o Dano espera a confirmação. Em área confere cada atingido; senão, só o alvo escolhido.
        const acertoDoGolpe = [...(ehReuso ? (estadoAgora.feedCombate || []) : feedCombate)].reverse().find(f => f && f.nome === nomeNoFeed && f.tipo === 'acerto');
        if (acertoDoGolpe && Array.isArray(acertoDoGolpe.alvosArea) && acertoDoGolpe.alvosArea.length > 0) {
            if (!ehReuso && !podeAplicarDanoEmArea(acertoDoGolpe.alvosArea, { personagens, meuNome, divisorPoderMesa, souMestre })) return false;
        } else if (!ehReuso && !podeAplicarDanoNoAlvo(alvoAtaque, { souMestre })) return false;
        const salvoResolvido = salvo ? resolverAtaqueSalvo(salvo, { poderesAtivos, magiasOfensivas }) : null;
        if (salvo && !salvoResolvido) { alert('Este ataque salvo está incompleto. Salve-o de novo.'); return false; }
        if (salvoResolvido && salvoResolvido.faltando > 0 && !ehReuso && !window.confirm(`${salvoResolvido.faltando} habilidade(s)/magia(s) deste ataque não estão mais ativas. Executar assim mesmo, sem elas?`)) return false;
        if (!salvoResolvido && !ehReuso) salvarConfigAtaque();
        const skillCfgBase = salvoResolvido ? salvoResolvido.skillConfigs : skillConfigs;
        const poderesDoGolpe = salvoResolvido ? salvoResolvido.poderes : poderesAtivos;
        const magiasDoGolpe = salvoResolvido ? salvoResolvido.magias : magiasOfensivas;
        // Um ataque salvo usa as Técnicas DELE, não as da tela.
        const elementoAtivo = elementoEscolhido || detectarElementoDoGolpe({ poderes: poderesDoGolpe, tecnicas: magiasDoGolpe, ficha: minhaFicha, comArma: !!armaEquipada });
        // ⚔️ Habilidades de Ataque/Infusão e Técnicas de Infusão (core/usoHabilidade.js) valem só para um golpe (e os reusos dele):
        // desligam quando ele termina, ou quando o Dano vira Reação.
        const gastarUsosDoGolpe = () => {
            if (!poderesDoGolpe.some(p => p && (p.uso === 'ataque' || p.uso === 'infusao')) && !magiasDoGolpe.some(m => m && m.uso === 'infusao')) return;
            const poderIds = poderesDoGolpe.map(p => p && p.id).filter(id => id !== undefined);
            const tecnicaIds = magiasDoGolpe.map(m => m && m.id).filter(id => id !== undefined);
            let gastas = [];
            updateFicha(ficha => { gastas = consumirNoFimDoGolpe(ficha, { poderIds, tecnicaIds }, desligarPoderNoRascunho); });
            salvarFichaSilencioso();
            if (gastas.length > 0) enviarParaFeed({ tipo: 'sistema', nome: nomeNoFeed, texto: `⚔️ Usada(s) neste golpe: ${gastas.join(', ')}`, ts: Date.now() });
        };
        // 💀 Dano Verdadeiro do interruptor OU de algum Poder/Técnica do golpe (campo danoVerdadeiro do Poder).
        const skillCfg = opcoes ? aplicarOpcoesNasHabilidades(skillCfgBase, [...poderesDoGolpe, ...magiasDoGolpe], minhaFicha, opcoes) : skillCfgBase;
        const golpeVerdadeiro = resolverDanoVerdadeiroDoGolpe([...poderesDoGolpe, ...magiasDoGolpe], danoVerdadeiro);
        if (!ehReuso) marcasDoGolpeRef.current = { tipos: tiposDanoGolpe, ajuste: souMestre ? (parseFloat(ajusteGolpe) || 0) : 0, escolhas: escolhaTiposGolpe };
        const tiposDoGolpe = juntarTiposDano([...fontesComTipoEscolhido(poderesDoGolpe, magiasDoGolpe, marcasDoGolpeRef.current.escolhas || {}), armaEquipada], marcasDoGolpeRef.current.tipos);
        const ajusteDoGolpe = marcasDoGolpeRef.current.ajuste;
        const defesaDoGolpe = { tiposDano: tiposDoGolpe, ajuste: ajusteDoGolpe, cenario: useStore.getState?.()?.cenario };

        // 🔁 Reuso no modo chance: o dado `extra` entra SÓ neste golpe e SÓ no Poder dono da reutilização (core/reutilizacao.js).
        const dadosExtraDoPoder = (p) => {
            const base = Array.isArray(p.dadosExtra) ? p.dadosExtra : [];
            return ehReuso && reuso.dadoExtra && String(p.id) === String(reuso.fonteId) ? [...base, { qtd: reuso.dadoExtra.qtd, faces: reuso.dadoExtra.faces }] : base;
        };
        // 🎯 Alvos que o Acerto em Área atingiu: o `dadoPorAlvo` da fonte cresce com eles.
        const atingidos = acertoDoGolpe && Array.isArray(acertoDoGolpe.alvosArea) ? acertoDoGolpe.alvosArea.filter(a => a && a.acertou).length : 0;
        const todasHabilidades = montarHabilidadesDoGolpe({ ficha: minhaFicha, poderes: poderesDoGolpe, magias: magiasDoGolpe, skillCfg, dadosExtraDoPoder, atingidos });
        const configArma = salvoResolvido
            ? { statusUsados: salvoResolvido.armaStatusUsados, energiaCombustao: energiaDaArmaNoGolpe(salvoResolvido.armaEnergiaCombustao, opcoes), percEnergia: salvoResolvido.armaPercEnergia }
            : { statusUsados: armaStatusUsados, energiaCombustao: armaEnergiaCombustao, percEnergia: parseFloat(armaPercEnergia) || 0 };
        // Reuso: cada golpe extra é rolado como golpe normal (o crítico forçado/automático vale só para o 1º golpe).
        const isCriticoNormal = !ehReuso && (forcarCritNormal || autoCritNormal || criticoPorEfeito.normal); const isCriticoFatal = !ehReuso && (forcarCritFatal || autoCritFatal || criticoPorEfeito.fatal);

        const result = calcularDano({ minhaFicha: ehReuso ? minhaFicha : fichaComReducaoDeCusto(minhaFicha), configArma, configHabilidades: todasHabilidades, itensEquipados: (minhaFicha.inventario || []).filter(i => i.equipado), isCriticoNormal, isCriticoFatal, alvo: comDefesaEscolhida(alvoAtaque, acertoDoGolpe), vantagemLiquida: Number(acertoDoGolpe && acertoDoGolpe.vantagemLiquida) || 0 });

        if (result.erro) { alert(result.erro); return false; }
        // 🔎 Mostra no cálculo por que o golpe saiu Crítico (faixa, efeito que a baixou, automático ou forçado).
        if ((isCriticoNormal || isCriticoFatal) && result.detalheConta) {
            const fatal = isCriticoFatal;
            const forcado = fatal ? forcarCritFatal : forcarCritNormal;
            const automatico = !(fatal ? autoCritFatal : autoCritNormal) && (fatal ? criticoPorEfeito.fatal : criticoPorEfeito.normal);
            const atributo = automatico ? (fatal ? 'critico_fatal_automatico' : 'critico_automatico') : (fatal ? 'margem_critico_fatal' : 'margem_critico');
            const natural = Number(acertoDoGolpe && acertoDoGolpe.dadoNatural) || maiorDadoDaRolagem(acertoDoGolpe && acertoDoGolpe.rolagem);
            const frase = explicarCritico({ fatal, dado: natural, faixas: faixasCritico, faixasDaFicha: calcularFaixasCritico({ normalMin: critNormalMin, normalMax: critNormalMax, fatalMin: critFatalMin, fatalMax: critFatalMax }), fontes: fontesDoEfeito(minhaFicha, atributo, contextoCritico), forcado, automatico });
            if (frase) result.detalheConta += `<div style="margin-top:6px;color:#ffcc00;font-size:0.85em;">🔎 ${escaparHtml(frase)}</div>`;
        }
        // As energias DESTE golpe (não as que a ficha tem ligadas): é o que as condições golpe_energia e os golpes enfraquecidos olham.
        const energiasDestePoder = energiasDoGolpe(result.drenos, result.custosPoder);
        // 🔒 Energia de uma Habilidade secreta: vai marcada no Feed para o aviso de vantagem não a entregar (core/vantagemEnergia.js).
        const energiaSecreta = [...poderesDoGolpe, ...magiasDoGolpe].some(habilidadeEhSecreta);
        const energiaDoGolpeOculta = energiaSecreta || separarEnergias(minhaFicha, energiasDestePoder).escondidas.length > 0;
        // ⚙️ Sem débito (opção do atalho do Mapa): nenhuma energia sai da ficha neste golpe.
        if (opcoes && opcoes.debitar === false && result.drenos) {
            result.drenos = [];
            useStore.getState().adicionarAviso?.('Golpe sem débito de energia: nada foi gasto da ficha.', 'info');
        }

        // ↩️ Reação "Atacar o ataque" (core/reacoes.js): com uma pendente esperando Dano, este Dano pode ser a REAÇÃO contra o
        // Dano que vou receber (não atinge o alvo e não cobra Ação de novo: a Reação já foi gasta). Pergunta antes; recusar
        // segue o ataque normal.
        const reacaoEsperando = salvoResolvido || ehReuso ? null : reacaoAguardandoDano(minhaFicha);
        if (reacaoEsperando && window.confirm(`Usar este Dano (${Math.floor(result.dano).toLocaleString('pt-BR')}) como a sua REAÇÃO contra o ataque de ${mascararNomesAgora(reacaoEsperando.atacante) || 'seu oponente'}?\n\nOK = reação (não ataca o alvo). Cancelar = ataque normal.`)) {
            const danoReacao = Math.floor(result.dano);
            updateFicha(ficha => {
                if (result.drenos) result.drenos.forEach(d => { if (ficha[d.key]) ficha[d.key].atual -= d.valor; });
                registrarGastoDeEnergia(ficha, { drenos: result.drenos, custosPoder: result.custosPoder }); // 💥 Zenkai
                const r = ((ficha.combate && ficha.combate.reacoesPendentes) || []).find(x => x && x.id === reacaoEsperando.id && x.criadoEm === reacaoEsperando.criadoEm && !Number.isFinite(Number(x.danoReacao)));
                if (r) r.danoReacao = danoReacao;
                limparReducaoCusto(ficha); // o desconto do Follow Up vale só para o próximo golpe, mesmo quando a Reação o consome
            });
            salvarFichaSilencioso();
            absorverGastoDoGolpe(result.drenos, { atacante: meuNome, fichaAtacante: minhaFicha });
            setForcarCritNormal(false); setForcarCritFatal(false); setIgnorarTravaAcerto(false);
            setTiposDanoGolpe([]); setAjusteGolpe(''); setEscolhaTiposGolpe({});
            gastarUsosDoGolpe();
            enviarParaFeed({ tipo: 'sistema', nome: nomeNoFeed, texto: `↩️ ${nomeNoFeed} reagiu atacando o ataque: Dano ${danoReacao.toLocaleString('pt-BR')} (será descontado do Dano recebido).`, ts: Date.now() });
            useStore.getState().adicionarAviso?.(`Dano da Reação: ${danoReacao.toLocaleString('pt-BR')}. Será descontado quando você receber o Dano.`, 'info');
            return true;
        }

        // ⏱️ Ação gasta pelas Técnicas Elementais do golpe (core/acoesTecnica.js): uma por tipo de Ação distinto.
        // Técnica elemental de REAÇÃO configurada (core/reacoes.js) não cobra aqui: a Reação já foi gasta ao reagir.
        const tiposAcaoGolpe = tiposRastreadosDe(magiasDoGolpe.filter(m => !getReacaoDaTecnica(m)));
        if (!ehReuso && tiposAcaoGolpe.length > 0) {
            const faltando = acoesEmFalta(minhaFicha, tiposAcaoGolpe);
            if (faltando.length > 0 && !window.confirm(`Sem ${faltando.join(' e ')} disponível. Atacar mesmo assim?`)) return false;
            avisosDoGasto(minhaFicha, tiposAcaoGolpe).forEach(a => useStore.getState().adicionarAviso?.(a.texto, a.tipo));
            updateFicha(ficha => gastarAcoes(ficha, tiposAcaoGolpe));
            salvarFichaSilencioso();
        }

        if (result.drenos && !ehReuso) {
            updateFicha((ficha) => { for (let i = 0; i < result.drenos.length; i++) { if (ficha[result.drenos[i].key]) { ficha[result.drenos[i].key].atual -= result.drenos[i].valor; } } registrarGastoDeEnergia(ficha, { drenos: result.drenos, custosPoder: result.custosPoder }); /* 💥 Zenkai */ });
            salvarFichaSilencioso();
            absorverGastoDoGolpe(result.drenos, { atacante: meuNome, fichaAtacante: minhaFicha }); // 🌀 Domínio Simples de outro que absorve
        }
        // ⚔️ Conta o golpe no turno do portador (core/ataquesNoTurno.js): é o que faz o "primeiro ataque do turno" valer só no primeiro.
        // Só conta em combate (iniciativa > 0): fora dele não há turno.
        if (!ehReuso && Number(minhaFicha.iniciativa) > 0) updateFicha(ficha => { if (Number(ficha.iniciativa) > 0) registrarAtaqueNoTurno(ficha); });
        if (!ehReuso) {
            // 🥋 O custo reduzido de um Follow Up oferecido vale só para este golpe: já entrou na conta (só no calcularDano), agora sai.
            if (minhaFicha.combate && minhaFicha.combate.reducaoCustoFollowUp !== undefined) updateFicha(ficha => { limparReducaoCusto(ficha); });
            // ⚔️ Afinidade Elemental: a técnica elemental usada deixa parte dos dados na arma, para os PRÓXIMOS golpes.
            // Só o que foi USADO neste golpe: um Poder que fica ligado não imbui a arma de novo a cada ataque.
            const usadas = new Set([...magiasDoGolpe, ...poderesDoGolpe.filter(p => p && (p.uso === 'ataque' || p.uso === 'infusao'))].map(x => String(x.id)));
            const imbuida = imbuirArma(minhaFicha, todasHabilidades.filter(h => usadas.has(String(h.id))));
            if (imbuida) {
                updateFicha(ficha => { ficha.buffsTemporarios = somarBuffTemporario(ficha.buffsTemporarios, imbuida.buff); });
                useStore.getState().adicionarAviso?.(imbuida.texto, 'info');
            }
            salvarFichaSilencioso();
            setForcarCritNormal(false); setForcarCritFatal(false); setIgnorarTravaAcerto(false);
        }

        // 🩸 Estados que o golpe aplica (Poderes, Técnicas, arma, itens e Ataque livre) e Reflexo de quem for atingido.
        // Quem defende pela aba Defesa (sem alvo marcado) recebe os mesmos estados pelo Feed (estadosGolpe).
        const fonteArmaEspiritual = fonteDeEstadosDaArma(minhaFicha); // a Arma Espiritual em uso (estado em vigor) aplica os debuffs dela
        const estadosParaDefensor = coletarEstadosDoGolpe({
            armas: armaEquipada ? [armaEquipada] : [],
            fontes: [...poderesDoGolpe, ...magiasDoGolpe, ...(minhaFicha.inventario || []).filter(i => i && i.equipado && i.tipo !== 'arma'), ...(fonteArmaEspiritual ? [fonteArmaEspiritual] : [])],
            extras: minhaFicha.ataqueConfig && minhaFicha.ataqueConfig.estadosGolpe,
            fichaAtacante: minhaFicha
        });
        // Só o que ATACA: Poderes e Técnicas em uso e a arma equipada (armadura/acessório não curam em todo golpe).
        const aoAcertarDoGolpe = coletarAoAcertar({ fontes: [...poderesDoGolpe, ...magiasDoGolpe, ...(armaEquipada ? [armaEquipada] : [])] });
        const marcasDoGolpe = marcasDasFontes([...poderesDoGolpe, ...magiasDoGolpe, ...(armaEquipada ? [armaEquipada] : [])]); // 🔏 core/marcas.js
        const posGolpe = criarPosGolpe({ estados: estadosParaDefensor, critico: isCriticoNormal || isCriticoFatal, danoOriginal: result.dano, nomeAtacante: nomeNoFeed, custoGolpeTotal: ehReuso ? 0 : (result.custoCheioTotal || 0), aoAcertar: aoAcertarDoGolpe, nivel: isCriticoFatal ? 'fatal' : (isCriticoNormal ? 'critico' : 'normal'), marcas: marcasDoGolpe, tiposDano: tiposDoGolpe, tipoGolpe: tipoDoGolpeDaFicha(minhaFicha), elemento: elementoAtivo, energias: energiasDestePoder, energiaOculta: energiaDoGolpeOculta });
        const meuUltimoAcerto = [...feedCombate].reverse().find(f => f.nome === nomeNoFeed && f.tipo === 'acerto');
        let extraFeed = {};
        let textoAlvos = "";

        // ⚖️ Disputa de Poder por alvo: cada entidade atingida recebe o dano ajustado pelo próprio
        // Poder contra o do atacante. Jogadores atingidos aplicam em si mesmos (aba Defesa >
        // Receber Dano), lendo o poderAtacante gravado no feed abaixo.
        // Classes (Caster em Conjuração, Assassin ocultado, Moon Cancer) multiplicam o Poder só neste golpe.
        // 🔋 O Custo do golpe (gasto ou "como Poder") soma no Poder só deste golpe (core/custoPoder.js).
        // 🫥 As que a ficha esconde vão à parte: só quem enxerga energia escondida as identifica (core/energiaEscondida.js).
        const { visiveis: energiasGolpe, escondidas: energiasEscondidas } = separarEnergias(minhaFicha, energiasDestePoder);
        // 🗡️ O bônus dessas Classes para no limite delas em cada alvo (vai no Feed para quem aplica o dano em si).
        const limitePoder = limitePoderDoGolpe(minhaFicha);
        const meuPoderNoGolpe = getPoderParaDisputa(minhaFicha, divisorPoderMesa, { ...golpeEquipado(minhaFicha), energias: energiasDestePoder, custoBruto: ehReuso ? 0 : (result.custoPoderBruto || 0), vantagemLiquida: Number(acertoDoGolpe && acertoDoGolpe.vantagemLiquida) || 0, alvo: acertoDoGolpe && acertoDoGolpe.areaEf > 0 ? null : comDefesaEscolhida(alvoAtaque, acertoDoGolpe) });
        if (meuUltimoAcerto && meuUltimoAcerto.alvosArea && meuUltimoAcerto.alvosArea.length > 0) {
            let atingidos = 0;
            const linhasDisputa = [];
            const avisosEnergia = [];
            const efetividadeAlvos = [];
            // Personagens que já tiveram o dano gravado direto na ficha: a aba Defesa deles não deve oferecer o golpe de novo.
            const alvosAplicados = [];
            const alvosSemDano = []; // o golpe não tirou nada deles (imunes, anulado pelo Poder): core/sistemaNervoso.js
            meuUltimoAcerto.alvosArea.forEach(alvoHit => {
                if (alvoHit.acertou) {
                    atingidos++;
                    const alvoPj = ehAlvoPersonagem(alvoHit.alvoId) ? resolverAlvoCombate(alvoHit.alvoId, { personagens, meuNome, divisorPoderMesa }) : null;
                    if (alvoPj) {
                        const idD = alvoHit.alvoId;
                        const dDataBruto = alvoPj;
                        // Reuso: alvo que já caiu neste laço não é atingido de novo (sem dano, Reflexo nem 'Ao acertar' contra morto).
                        if (ehReuso && rastroHp[idD] === 0) return;
                        const dData = comRastro(idD, dDataBruto);
                        idsAlvos.push(idD);
                        const disputa = calcularDisputaPoder(meuPoderNoGolpe, getPoderDoAlvo(dData), limitePoder);
                        // Dano de Ataque (dados + Status) já está na escala da Vida: não é reescalado pela Vida do alvo.
                        // 🌀 Evasão do alvo (core/evasao.js): parte do dano do golpe em área some antes de tudo.
                        const danoEscalado = danoComEvasao(result.dano, alvoHit.evasao);
                        if (alvoHit.evasao > 0) posGolpe.adicionarTextos({ textos: [textoDaParte(dDataBruto.nome, alvoHit)] });
                        // 💥 Estados do alvo que somam dano a todo golpe que o atinge (core/condicoes.js > danoAoSerAtingido).
                        const comEstados = danoComEstadosDoAlvo(danoEscalado, dData.ficha, dDataBruto.nome);
                        if (comEstados.texto) posGolpe.adicionarTextos({ textos: [comEstados.texto] });
                        const reducaoD = reduzirDanoNoAlvo(dData, aplicarDisputaAoDano(comEstados.dano, disputa), elementoAtivo, { nivelAtacante: nivelNaInteracao(minhaFicha, elementoAtivo), energias: energiasDestePoder, energiaOculta: energiaDoGolpeOculta, armaRaridade: raridadeDaArma, verdadeiro: golpeVerdadeiro.verdadeiro, tipoGolpe: tipoDoGolpeDaFicha(minhaFicha), ...defesaDoGolpe, dominioSimples: dominioSimplesAlcanca(minhaFicha, dData && dData.ficha, defesaDoGolpe.cenario), defesaElemental: alvoHit.defesaElemental });
                        if (reducaoD.avisoEnergia) avisosEnergia.push({ ...reducaoD.avisoEnergia, texto: `${dData.nome}: ${reducaoD.avisoEnergia.texto}` });
                        const danoNoAlvo = posGolpe.aplicar(idD, dData, reducaoD.final, { bloqueado: alvoHit.bloqueado, atravessou: reducaoD.atravessou });
                        const hpAntesD = hpDe(idD, dData);
                        const fatorVidaD = fatorDaFicha(dData.ficha);
                        const naBarraD = paraBarra(danoNoAlvo, fatorVidaD);
                        const novoHpD = posGolpe.vidaDepois(idD, dData, Math.max(0, hpAntesD - danoExibidoParaBruto(naBarraD)));
                        const gravouD = gravarVidaDoAlvo(idD, posGolpe.alvoParaGravar(idD, dData), novoHpD, { elemento: elementoAtivo, golpe: posGolpe.golpe(), ...((naBarraD !== danoNoAlvo || posGolpe.executou(idD)) && { pontos: danoNoAlvo }) });
                        rastroHp[idD] = gravouD && Number.isFinite(gravouD.vidaFinalBruta) ? gravouD.vidaFinalBruta : novoHpD;
                        posGolpe.adicionarTextos(gravouD);
                        posGolpe.anunciarExecucao(idD, rastroHp[idD]);
                        const alvoGravado = posGolpe.alvoParaGravar(idD, dData);
                        dadosArremesso[String(idD).replace(/^pj:/, '')] = dadosDoGolpe({ ficha: dData.ficha, disputa, dano: danoNoAlvo, vidaAntes: hpAntesD, vidaDepois: rastroHp[idD], atravessou: reducaoD.atravessou });
                        if (Array.isArray(alvoGravado.escudosNovos)) rastroEsc[idD] = alvoGravado.escudosNovos;
                        if (alvoGravado.estadosNovos) rastroEst[idD] = alvoGravado.estadosNovos;
                        alvosAplicados.push(dData.personagemNome);
                        if (!(danoNoAlvo > 0)) alvosSemDano.push(dData.personagemNome);
                        if (disputa.ativa || danoNoAlvo !== Math.floor(result.dano)) {
                            linhasDisputa.push(`${dData.nome}: ${danoNoAlvo.toLocaleString('pt-BR')}`);
                            if (disputa.ativa) efetividadeAlvos.push({ nome: dData.nome, efetividade: classificarEfetividade(disputa) });
                        }
                    }
                }
            });
            textoAlvos = `<br/><span style="color:#0f0; font-weight:bold;">💥 Dano em Área aplicado a ${atingidos} alvo(s) que falharam na defesa!</span>`;
            // O dano recalculado por alvo é só do Mestre (detalheDisputa); os jogadores só veem a efetividade.
            if (alvosAplicados.length > 0) extraFeed = { ...extraFeed, alvosAplicados, ...(alvosSemDano.length > 0 ? { alvosSemDano } : {}) };
            if (golpeVerdadeiro.nomePoder) extraFeed = { ...extraFeed, textoReducao: textoDanoVerdadeiroDoPoder(golpeVerdadeiro.nomePoder) };
            if (avisosEnergia.length > 0) extraFeed = { ...extraFeed, avisosEnergia };
            if (linhasDisputa.length > 0) extraFeed = { ...extraFeed, detalheDisputa: `⚖️ Disputa de Poder (dano em cada alvo): ${linhasDisputa.join(' · ')}`, efetividadeAlvos };
        } else if (alvoAtaqueBruto) {
            const alvoAtaque = comRastro(alvoSelecionado, alvoAtaqueBruto);
            idsAlvos.push(alvoSelecionado);
            const disputa = calcularDisputaPoder(meuPoderNoGolpe, getPoderDoAlvo(alvoAtaque), limitePoder);
            // O Dano do Ataque (soma dos dados + Status) já é um número na escala da Vida: segue direto para a Disputa de Poder,
            // Reduções/Resistências/Fraquezas e então desconta da Vida do alvo.
            const fatorVidaAlvo = 1;
            const comEstados = danoComEstadosDoAlvo(result.dano, alvoAtaque.ficha, alvoAtaque.nome); // 💥 estados do alvo que somam dano ao ser atingido
            if (comEstados.texto) posGolpe.adicionarTextos({ textos: [comEstados.texto] });
            const danoAposDisputa = aplicarDisputaAoDano(comEstados.dano, disputa);
            // 🛡️ Alvo-personagem: Reduções/Resistências/Domínio da ficha dele, em sequência.
            const reducaoAlvo = reduzirDanoNoAlvo(alvoAtaque, danoAposDisputa, elementoAtivo, { nivelAtacante: nivelNaInteracao(minhaFicha, elementoAtivo), energias: energiasDestePoder, energiaOculta: energiaDoGolpeOculta, armaRaridade: raridadeDaArma, verdadeiro: golpeVerdadeiro.verdadeiro, tipoGolpe: tipoDoGolpeDaFicha(minhaFicha), ...defesaDoGolpe, dominioSimples: dominioSimplesAlcanca(minhaFicha, alvoAtaque && alvoAtaque.ficha, defesaDoGolpe.cenario) });
            const danoNoAlvo = posGolpe.aplicar(alvoSelecionado, alvoAtaque, reducaoAlvo.final, { atravessou: reducaoAlvo.atravessou });
            // Escala: dano exibido -> Vida bruta do alvo (core/vitals.js > danoExibidoParaBruto).
            const hpAnterior = hpDe(alvoSelecionado, alvoAtaque);
            const fatorVidaCombateAlvo = fatorDaFicha(alvoAtaque.ficha);
            const naBarra = paraBarra(danoNoAlvo, fatorVidaCombateAlvo);
            const novoHp = posGolpe.vidaDepois(alvoSelecionado, alvoAtaque, Math.max(0, hpAnterior - danoExibidoParaBruto(naBarra)));
            const hpAnteriorExibido = hpAnterior / FATOR_EXIBICAO_VITAIS;
            const resGravacao = gravarVidaDoAlvo(alvoSelecionado, posGolpe.alvoParaGravar(alvoSelecionado, alvoAtaque), novoHp, { elemento: elementoAtivo, golpe: posGolpe.golpe(), ...((naBarra !== danoNoAlvo || posGolpe.executou(alvoSelecionado)) && { pontos: danoNoAlvo }) });
            posGolpe.adicionarTextos(resGravacao);
            // Se um gatilho do alvo (Negar morte etc.) mudou o desfecho, o feed usa a Vida FINAL (sem gatilhos: idêntico ao cálculo de antes).
            const hpFinal = resGravacao && resGravacao.textos && resGravacao.textos.length > 0 && Number.isFinite(resGravacao.vidaFinalBruta) ? resGravacao.vidaFinalBruta : novoHp;
            rastroHp[alvoSelecionado] = hpFinal;
            posGolpe.anunciarExecucao(alvoSelecionado, hpFinal);
            dadosArremesso[String(alvoSelecionado).replace(/^pj:/, '')] = dadosDoGolpe({ ficha: alvoAtaque.ficha, disputa, dano: danoNoAlvo, vidaAntes: hpAnterior, vidaDepois: hpFinal, atravessou: reducaoAlvo.atravessou });
            const alvoGravadoU = posGolpe.alvoParaGravar(alvoSelecionado, alvoAtaque);
            if (Array.isArray(alvoGravadoU.escudosNovos)) rastroEsc[alvoSelecionado] = alvoGravadoU.escudosNovos;
            if (alvoGravadoU.estadosNovos) rastroEst[alvoSelecionado] = alvoGravadoU.estadosNovos;
            extraFeed = {
                alvoNome: alvoAtaque.nome, alvoSobreviveu: hpFinal > 0, overkill: hpFinal > 0 ? 0 : (naBarra > hpAnteriorExibido ? Math.floor(naBarra - hpAnteriorExibido) : 0),
                ...(naBarra !== danoNoAlvo ? { danoNaBarra: Math.floor(naBarra) } : {}),
                danoAplicado: danoNoAlvo, fatorVida: fatorVidaAlvo, ...(reducaoAlvo.texto ? { textoReducao: golpeVerdadeiro.nomePoder && golpeVerdadeiro.verdadeiro && !reducaoAlvo.atravessou ? textoDanoVerdadeiroDoPoder(golpeVerdadeiro.nomePoder) : reducaoAlvo.texto } : {}), ...(reducaoAlvo.avisoEnergia ? { avisosEnergia: [reducaoAlvo.avisoEnergia] } : {}), ...(disputa.ativa ? { textoDisputa: descreverDisputa(disputa), efetividade: classificarEfetividade(disputa) } : {})
            };
        }

        extraFeed = posGolpe.comAvisosDeEnergia(extraFeed);
        extraFeed = { ...extraFeed, ...finalizarPosGolpe(posGolpe, tiposDoGolpe, golpeVerdadeiro.verdadeiro, elementoAtivo, energiasDestePoder), ...(tiposDoGolpe.length > 0 ? { tiposDano: tiposDoGolpe } : {}), ...(ajusteDoGolpe ? { ajusteGolpe: ajusteDoGolpe } : {}) };

        if (!ehReuso && meuUltimoAcerto && meuUltimoAcerto.zonaIdGerada) {
            const cenarioAtual = useStore.getState().cenario;
            if (cenarioAtual?.zonas) {
                const novoCenario = JSON.parse(JSON.stringify(cenarioAtual));
                const zRef = novoCenario.zonas.find(z => z.id === meuUltimoAcerto.zonaIdGerada);
                if (zRef) {

                    let keysUsadas = [];
                    todasHabilidades.forEach(h => { if(h.statusUsados) keysUsadas.push(...h.statusUsados); });
                    if (configArma?.statusUsados) keysUsadas.push(...configArma.statusUsados);
                    keysUsadas = [...new Set(keysUsadas)];
                    zRef.statusKeys = keysUsadas;

                    let somaStatusOriginal = 0;
                    keysUsadas.forEach(k => {
                        const str = String(minhaFicha[k]?.base || '').replace(/[^0-9]/g, '');
                        somaStatusOriginal += parseInt(str.substring(0, 2), 10) || 0;
                    });
                    zRef.somaStatusOriginal = somaStatusOriginal;

                    let danoBrutoOrig = 0;
                    let letalidadeBuffsOrig = 0;
                    const scanBruto = (efs) => {
                        (efs || []).forEach(e => {
                            if (!e) return;
                            const prop = (e.propriedade || '').toLowerCase().trim();
                            if (prop === 'dano_bruto' || prop === 'dano_verdadeiro') danoBrutoOrig += parseFloat(e.valor) || 0;
                            if (prop === 'letalidade') letalidadeBuffsOrig += parseFloat(e.valor) || 0;
                        });
                    };
                    (minhaFicha.poderes || []).forEach(p => { if (!p || itemAnulado(minhaFicha, 'poderes', p.id)) return; if (p.ativa) scanBruto(escalarEfeitosPorEstagio(p.efeitos, p)); scanBruto(p.efeitosPassivos); });
                    (minhaFicha.inventario || []).forEach(i => { if (i.equipado) { scanBruto(efeitosAtivosDoItem(i)); scanBruto(i.efeitosPassivos); } });
                    (minhaFicha.passivas || []).forEach(p => scanBruto(p.efeitos));
                    
                    zRef.danoBrutoOriginal = danoBrutoOrig;
                    zRef.letalidadeOriginalBuffs = letalidadeBuffsOrig;

                    zRef.danoOriginal = result.dano;
                    zRef.letalidadeOriginal = result.letalidade || 0; 
                    // Sem Multiplicadores de Dano (agora só no Poder): a Zona guarda o dano puro, e a
                    // Disputa de Poder é feita contra cada alvo quando ela castiga (MapaFormContext.jsx).
                    zRef.multiplicadorOriginal = 1;
                    zRef.danoAplicado = result.dano;
                    // 🎲 Dano que veio de dado: a Zona o torna proporcional à Vida de quem ela castiga.
                    zRef.danoDeDados = false;
                    
                    salvarCenarioCompleto(novoCenario);
                    textoAlvos += `<br/><span style="color:#ff00ff; font-weight:bold;">🌪️ A Zona de Efeito absorveu o poder e castigará quem permanecer lá!</span>`;
                }
            }
        }

        // 📖 Descrição do golpe: as descrições escritas pelo jogador (arma e técnicas em uso) + o que estava ativo (core/descricaoAtaque.js).
        const textoArma = String(result.armaStr || '');
        const narrativa = montarNarrativa({
            atacante: nomeNoFeed,
            alvo: alvoAtaque ? alvoAtaque.nome : '',
            fontes: [
                ...(armaEquipada ? [{ nome: armaEquipada.nome, tipo: 'arma', descricoes: armaEquipada.descricoesAtaque }] : []),
                ...poderesDoGolpe.map(p => ({ nome: p.nome, descricoes: p.descricoesAtaque })),
                ...magiasDoGolpe.map(m => ({ nome: m.nome, descricoes: m.descricoesAtaque }))
            ],
            ativos: poderesDoGolpe,
            elemento: elementoAtivo,
            energias: energiasGolpe,
            critico: textoArma.includes('FATAL') ? 'fatal' : (textoArma.includes('CRÍTICO') ? 'critico' : '')
        });
        const feedData = {
            tipo: 'dano', ts: Date.now(), nome: nomeNoFeed, ...(ultimoAcertoTs(useStore.getState?.()?.feedCombate, nomeNoFeed) ? { golpeAcertoTs: ultimoAcertoTs(useStore.getState?.()?.feedCombate, nomeNoFeed) } : {}), dano: result.dano, letalidade: result.letalidade, poderAtacante: meuPoderNoGolpe, ...(limitePoder ? { limitePoder } : {}), tipoGolpe: tipoDoGolpeDaFicha(minhaFicha),
            tipoAtaque: classificarAtaque({ elemento: elementoAtivo, energias: energiasGolpe }).rotulo, energiasUsadas: energiasGolpe, ...(energiaSecreta ? { energiaSecreta: true } : {}), ...(energiasEscondidas.length > 0 ? { energiasEscondidas } : {}),
            rolagem: result.rolagem, rolagemMagica: result.rolagemMagica,
            atributosUsados: result.atributosUsados, ...detalheDaEnergia(energiasEscondidas, ehReuso ? 'Reuso: sem custo de energia.' : result.detalheEnergia),
            armaStr: result.armaStr, detalheConta: (ehReuso ? `<div class="reuso-rotulo">${rotuloDoReuso(reuso.reut, reuso.indice, reuso.total)}</div>` : '') + result.detalheConta + textoAlvos,
            ...(ehReuso ? { reuso: { indice: reuso.indice, total: reuso.total } } : {}),
            elemento: elementoAtivo, 
            // ♾️ Raridade da arma do golpe: a Adaptação Infinita de quem recebe conta "armas avançadas" (core/adaptacaoInfinita.js).
            ...(raridadeDaArma ? { armaRaridade: raridadeDaArma } : {}),
            ...(estadosParaDefensor.length > 0 ? { estadosGolpe: estadosParaDefensor, golpeCritico: !!(isCriticoNormal || isCriticoFatal) } : {}),
            // Nível do golpe (para o evento `atingido` de quem defende pela aba Defesa); feed antigo sem este campo cai no golpeCritico.
            golpeNivel: isCriticoFatal ? 'fatal' : (isCriticoNormal ? 'critico' : 'normal'),
            ...(!ehReuso && result.custoCheioTotal > 0 ? { custoGolpeTotal: Math.floor(result.custoCheioTotal) } : {}),
            ...(narrativa ? { narrativa: narrativa.texto, narrativaComplemento: narrativa.complemento } : {}),
            // 🌌 O que o golpe usou (core/singularidade.js): quem tem A Singularidade na luta passa a "ter visto" (o Mestre confirma).
            ...(!ehReuso && (poderesDoGolpe.length > 0 || magiasDoGolpe.length > 0) ? { capacidadesUsadas: capacidadesDoGolpe(poderesDoGolpe, magiasDoGolpe) } : {}),
            ...extraFeed
        };

        enviarParaFeed(feedData);
        golpearCloneMirado(feedData.dano);
        // 💨 Arremesso: Poder com Empurra, golpe forte ou Poder muito superior (core/arremessoAutomatico.js). Os reusos não arremessam de novo.
        const empurrao = ehReuso ? null : maiorEmpurrao(poderesDoGolpe);
        if (!ehReuso && idsAlvos.length > 0) pedirEmpurrao({ atacante: nomeNoFeed, alvos: idsAlvos.map(id => String(id).replace(/^pj:/, '')), casas: empurrao?.casas || 0, fonte: empurrao?.nome || armaEquipada?.nome || 'Golpe', dados: dadosArremesso, tecnica: empurrao?.tecnica, marcas: marcasDoGolpe });
        setAbaAtiva('aba-log');

        // 🔁 Reutilização (core/reutilizacao.js): o 1º golpe acabou; o Poder do golpe pode ganhar golpes extras SEM custo (por nº de alvos atingidos ou por chance).
        // Cada reuso roda o mesmo caminho com `reuso`; se um falhar (alvo bloqueado, erro de cálculo) o laço para.
        if (!ehReuso) {
            const dono = reutilizacaoDoGolpe(poderesDoGolpe);
            if (dono) {
                const alvosArea = meuUltimoAcerto && Array.isArray(meuUltimoAcerto.alvosArea) ? meuUltimoAcerto.alvosArea : [];
                const atingidos = alvosArea.length > 0 ? alvosArea.filter(a => a && a.acertou).length : 1;
                const plano = calcularReusos(dono.reut, atingidos);
                // Teto de escritas: alvos x golpes (o 1º + reusos) <= LIMITE_DANOS_POR_GOLPE.
                const totalPedido = plano.total;
                plano.total = limitarReusosPorAlvos(plano.total, atingidos);
                const nomeFonte = dono.fonte.nome || 'Habilidade';
                if (plano.total === 0) {
                    enviarParaFeed({ tipo: 'sistema', nome: nomeNoFeed, texto: plano.rolagens.length > 0 ? `🔁 ${nomeFonte} não foi reutilizada (rolou ${plano.rolagens[0].valor}, chance de ${dono.reut.chance}%).` : `🔁 ${nomeFonte}: sem reuso para ${atingidos} alvo(s) atingido(s).`, ts: Date.now() });
                } else {
                    const dadoExtra = dadoExtraDoReuso(dono.reut, plano.total);
                    enviarParaFeed({ tipo: 'sistema', nome: nomeNoFeed, texto: `🔁 ${nomeFonte} será reutilizada ${plano.total}x sem custo${plano.total < totalPedido ? ` (limitada de ${totalPedido} para não passar do teto de ${LIMITE_DANOS_POR_GOLPE} danos por golpe)` : ''}${dono.reut.chance ? ` (chance ${dono.reut.chance}% por reuso, máx. ${dono.reut.max})` : ` (${atingidos} alvo(s) atingido(s))`}${dadoExtra ? `, +${dadoExtra.qtd}d${dadoExtra.faces} em cada${dadoExtra.reduzido ? ' (reduzido pelo limite de dados)' : ''}` : ''}.`, ts: Date.now() });
                    const existe = (id) => !!(useStore.getState().personagens || {})[String(id).slice(3)];
                    for (let i = 1; i <= plano.total; i++) {
                        // Para quando todos os alvos tocados já caíram (Vida 0) ou saíram do store: nada de feed, 'acertou' ou Reflexo contra alvo morto.
                        if (idsAlvos.length > 0 && idsAlvos.every(id => !existe(id) || rastroHp[id] === 0)) { enviarParaFeed({ tipo: 'sistema', nome: nomeNoFeed, texto: `🔁 ${nomeFonte}: os reusos pararam (alvos já derrotados).`, ts: Date.now() }); break; }
                        const ok = executarRef.current ? executarRef.current(salvo, { indice: i, total: plano.total, reut: dono.reut, fonteId: dono.fonte.id, dadoExtra, hp: rastroHp, esc: rastroEsc, est: rastroEst }) : false;
                        if (!ok) break;
                    }
                }
            }
            // 🥋 Fim do golpe (e dos reusos): fecha a marca "o Follow Up oferecido não gera outro".
            { const st = useStore.getState?.()?.minhaFicha; if (souEuMesmo !== false && st && st.combate && st.combate.semEncadeioFollowUp !== undefined) { updateFicha(ficha => { limparSemEncadeio(ficha); }); salvarFichaSilencioso(); } }
            // ⚔️ Habilidades de Ataque/Infusão e Técnicas de Infusão (core/usoHabilidade.js) valem só para este golpe (e os reusos): desligam agora.
            gastarUsosDoGolpe();
            // O Dano Verdadeiro vale só para este golpe (e os reusos dele).
            setDanoVerdadeiro(false); setTiposDanoGolpe([]); setAjusteGolpe(''); setEscolhaTiposGolpe({});
        }
        return true;
    }, [
        updateFicha, armaStatusUsados, armaEnergiaCombustao, armaPercEnergia,
        critNormalMin, critNormalMax, critFatalMin, critFatalMax, skillConfigs,
        minhaFicha, forcarCritNormal, autoCritNormal, forcarCritFatal, autoCritFatal, criticoPorEfeito, souMestre, souEuMesmo,
        alvoAtaque, alvoSelecionado, meuNome, nomeNoFeed, setAbaAtiva, poderesAtivos, magiasOfensivas, armaEquipada, raridadeDaArma, feedCombate, personagens, elementoEscolhido, divisorPoderMesa, danoVerdadeiro, tiposDanoGolpe, ajusteGolpe, escolhaTiposGolpe
    ]);

    // Os reusos (laço no fim do 1º golpe) chamam a versão MAIS RECENTE da função pelo ref.
    const executarRef = useRef(null);
    executarRef.current = executarRolarDano;

    const rolarDano = useCallback(() => executarRolarDano(null), [executarRolarDano]);
    const rolarAtaqueSalvo = useCallback((salvo, opcoes = null) => executarRolarDano(salvo, null, opcoes), [executarRolarDano]);

    // 💾 Salva o ataque como CONFIGURAÇÃO (core/ataquesSalvos.js): ao executar, o dano é recalculado com as regras atuais.
    const salvarAtaque = useCallback(() => {
        const nomeAtaque = window.prompt('Como deseja nomear este ataque salvo?');
        if (!nomeAtaque || !nomeAtaque.trim()) return;
        const registro = montarAtaqueSalvo({ nome: nomeAtaque, armaStatusUsados, armaEnergiaCombustao, armaPercEnergia, poderesAtivos, magiasOfensivas, skillConfigs });
        updateFicha(ficha => {
            if (!ficha.ataqueConfig) ficha.ataqueConfig = {};
            if (!ficha.ataqueConfig.ataquesSalvos) ficha.ataqueConfig.ataquesSalvos = [];
            ficha.ataqueConfig.ataquesSalvos.push(registro);
        });
        salvarFichaSilencioso();
    }, [armaStatusUsados, armaEnergiaCombustao, armaPercEnergia, poderesAtivos, magiasOfensivas, skillConfigs, updateFicha]);

    const deletarAtaqueSalvo = useCallback((id) => {
        updateFicha(ficha => {
            if (ficha.ataqueConfig && ficha.ataqueConfig.ataquesSalvos) {
                ficha.ataqueConfig.ataquesSalvos = ficha.ataqueConfig.ataquesSalvos.filter(a => a.id !== id);
            }
        });
        salvarFichaSilencioso();
    }, [updateFicha]);

    const value = useMemo(() => ({
        armaStatusUsados, setArmStatusUsados: setArmaStatusUsados, armaEnergiaCombustao, setArmaEnergiaCombustao,
        armaPercEnergia, setArmaPercEnergia, critNormalMin, setCritNormalMin, critNormalMax, setCritNormalMax,
        critFatalMin, setCritFatalMin, critFatalMax, setCritFatalMax, autoCritNormal, autoCritFatal,
        forcarCritNormal, setForcarCritNormal, forcarCritFatal, setForcarCritFatal,
        ignorarTravaAcerto, setIgnorarTravaAcerto, skillConfigs, podeRolarDano, furiaAcalmadaMsg,
        multiplicadorFuriaClasse, multiplicadorFuriaVisor, percAtualLostFloor, percEfetivoParaDisplay,
        alvoAtaque, disputaAlvo, armaEquipada, poderesAtivos, magiasOfensivas, minhaFicha,
        elementoAtivo, elementoEscolhido, setElementoAtivo, elementosDinamicos, danoVerdadeiro, setDanoVerdadeiro, tiposDanoGolpe, setTiposDanoGolpe, ajusteGolpe, setAjusteGolpe, souMestre,
        escolhaTiposGolpe, setEscolhaTiposGolpe, fontesComEscolhaDeTipo,
        customFormula, setCustomFormula, formulaProporcional, setFormulaProporcional, customLetalidade, setCustomLetalidade, 
        customEnergiaTipo, setCustomEnergiaTipo, customEnergiaCusto, setCustomEnergiaCusto,
        rolarDanoCustomizado, salvarFormula, deletarFormula,
        acalmarFuria, updateSkillConfig, toggleSkillStat, toggleArmaStat, alternarArmaEspiritual, salvarConfigAtaque, rolarDano, rolarAtaqueSalvo, salvarAtaque, deletarAtaqueSalvo,
    }), [
        armaStatusUsados, armaEnergiaCombustao, armaPercEnergia, critNormalMin, critNormalMax, critFatalMin, critFatalMax,
        autoCritNormal, autoCritFatal, forcarCritNormal, forcarCritFatal, ignorarTravaAcerto, skillConfigs, podeRolarDano, furiaAcalmadaMsg,
        multiplicadorFuriaClasse, multiplicadorFuriaVisor, percAtualLostFloor, percEfetivoParaDisplay,
        alvoAtaque, disputaAlvo, armaEquipada, poderesAtivos, magiasOfensivas, minhaFicha, elementoAtivo, elementoEscolhido, elementosDinamicos, danoVerdadeiro, tiposDanoGolpe, ajusteGolpe, souMestre, escolhaTiposGolpe, fontesComEscolhaDeTipo,
        customFormula, formulaProporcional, customLetalidade, customEnergiaTipo, customEnergiaCusto, rolarDanoCustomizado, salvarFormula, deletarFormula,
        acalmarFuria, updateSkillConfig, toggleSkillStat, toggleArmaStat, alternarArmaEspiritual, salvarConfigAtaque, rolarDano, rolarAtaqueSalvo, salvarAtaque, deletarAtaqueSalvo,
    ]);

    return <AtaqueFormContext.Provider value={value}>{children}</AtaqueFormContext.Provider>;
}