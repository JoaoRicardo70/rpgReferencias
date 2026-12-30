import React, { createContext, useContext, useState, useCallback, useMemo, useEffect } from 'react';
import { ELEMENTOS_DO_GOLPE, idElementoDoGolpe } from '../../core/elementos';
import { PASSO_LOGIA, atravessouOCorpo, chaveDoNome, ehFisicoSemEnergia, energiasNoFeed, logiaLigada } from '../../core/modoLogia';
import { emVoltaNaMesa } from '../../core/elementosEmVolta';
import { ajustarEstadosPelaEnergia } from '../../core/efeitoEnergia';
import { avisoDeEnergia, energiasDoAlvo, passosDaVantagemDeEnergia } from '../../core/vantagemEnergia';
import { concentracoesDe, lerConfigVantagens, nivelNaInteracao, passosDaVantagemElemental } from '../../core/vantagemElemental';
import useStore from '../../stores/useStore';
import { dominioSimplesAlcanca, passosSobDominioSimples } from '../../core/dominioSimples';
import { calcularReducao, calcularCA } from '../../core/engine';
import { danoComEvasao, evasaoNoFeed, itemDoAlvoNoFeed, textoDaParte } from '../../core/evasao';
import { estadosNoBloqueio } from '../../core/bloqueioParcial';
import { fichaSemContarOGolpe } from '../../core/adaptacaoTipo';
import { aplicarReacoesAoDano, reacoesPendentesValidas } from '../../core/reacoes';
import { passosDoCenario, textoAtravessadas, getPassosReducaoDano, aplicarReducoesSequenciais, descreverReducoes } from '../../core/reducaoDano';
import { normalizarTiposDano, descreverTiposDano } from '../../core/tiposDano';
import { enviarParaFeed } from '../../services/firebase-sync';
import { gastarAcoes } from '../../core/acoesTecnica';
import { montarAlvoPersonagem, reduzirDanoNoAlvo } from '../../core/alvoCombate';
import { gravarVidaDoAlvo } from '../../services/danoAlvo';
import { reflexosDisponiveis, calcularReflexo, descreverReflexo, custoDoReflexo } from '../../core/reflexo';
import { resolverEstadosNoAlvo, descreverResolucao, juntarAplicados } from '../../core/estadosGolpe';
import { aplicarEstadoComDuracao, perderCargasComDano } from '../../core/duracaoEstados';
import { danoComEstadosDoAlvo } from '../../services/posGolpe';
import { useFichaAtiva, useCallSaveAtivo } from '../Ficha Def/FichaAlvoContext';
import { danoExibidoParaBruto } from '../../core/vitals';
import { aplicarDanoNaVidaDaFicha, textoDosGatilhos, novoEventoId, perguntarGatilhosDeDano, criarEscolhaDoDono } from '../../services/danoVida';
import { paraBarra, paraPontos, textoNaBarra } from '../../core/vidaCombate';
import { fatorDaFicha } from '../../services/vidaCombate';
import { aplicarExternosDeGatilhos } from '../../services/gatilhosEventos';
import { temImunidadeTotal } from '../../core/gatilhosAplicar';
import { registrarGastoDeEnergia } from '../../core/zenkaiMedicao';
import { escalarDanoPelaVida, getVidaMaxExibidaFicha, getPontosVidaTotal } from '../../core/danoProporcional';
import { getPoderParaDisputa, calcularDisputaPoder, aplicarDisputaAoDano, descreverDisputa } from '../../core/disputaPoder';

// "auto" = quem desferiu o último golpe do feed (que não fui eu).
export const ATACANTE_AUTO = 'auto';
export const ATACANTE_NENHUM = 'nenhum';

const DefesaFormContext = createContext(null);

export function useDefesaForm() {
    const ctx = useContext(DefesaFormContext);
    if (!ctx) return null;
    return ctx;
}

export function DefesaFormProvider({ children }) {
    // Ficha em foco: a minha, ou a da entidade que o Mestre está vendo na Ficha Definitiva.
    const { ficha: minhaFicha, updateFicha, nome: meuNome, souEuMesmo } = useFichaAtiva();
    const salvarFichaSilencioso = useCallSaveAtivo();
    const personagens = useStore(s => s.personagens); // 🔥 VARREDURA GLOBAL DE PERSONAGENS DA MESA
    const setAbaAtiva = useStore(s => s.setAbaAtiva);
    const feedCombate = useStore(s => s.feedCombate);
    const divisorPoderMesa = useStore(s => s.divisorPoderMesa);

    const caEvasiva = calcularCA(minhaFicha, 'evasiva');
    const caResistencia = calcularCA(minhaFicha, 'resistencia');

    const [evaDados, setEvaDados] = useState(0);
    const [evaFaces, setEvaFaces] = useState(20);
    const [evaProf, setEvaProf] = useState(0);
    const [evaBonus, setEvaBonus] = useState(0);

    const [resDados, setResDados] = useState(0);
    const [resFaces, setResFaces] = useState(20);
    const [resProf, setResProf] = useState(0);
    const [resBonus, setResBonus] = useState(0);

    const [redEnergia, setRedEnergia] = useState('mana');
    const [redPerc, setRedPerc] = useState(0);
    const [redMult, setRedMult] = useState(1);
    
    // 🌈 null = automático: o elemento do último golpe do Feed, se foi de quem está escolhido como atacante.
    const [elementoIncEscolhido, setElementoInc] = useState(null);
    const [danoRecebidoInc, setDanoRecebidoInc] = useState('');
    // ⚖️ Quem desferiu o golpe: decide a Disputa de Poder (core/disputaPoder.js). Valores:
    // ATACANTE_AUTO, ATACANTE_NENHUM, "p:<nome do personagem>" ou "d:<id da entidade>".
    const [atacanteInc, setAtacanteInc] = useState(ATACANTE_AUTO);
    // 🎲 O valor digitado é o número do dado (veio do feed)? Então ele pesa na MINHA Vida (core/danoProporcional.js).
    // O dano que chega de um Ataque (dados + Status) já está na escala da Vida; só a fórmula livre de dados puros pede a proporção.
    const [danoDeDado, setDanoDeDado] = useState(false);
    // 💀 Dano Verdadeiro (simulado pelo Mestre): ignora Reduções, Resistências, Imunidades e Domínio.
    const [danoVerdadeiro, setDanoVerdadeiro] = useState(false);
    // 🗡️ Tipos de Dano do golpe recebido: null = os do golpe no Feed; uma lista = o que o jogador marcou.
    const [tiposDanoInc, setTiposDanoInc] = useState(null);
    // ↩️ Reflexo (core/reflexo.js) que vou usar neste Dano: '' (nenhum) ou 'poder:<id>' / 'tecnica:<id>'.
    const [reflexoEscolhido, setReflexoEscolhido] = useState('');
    const reflexosUsaveis = useMemo(() => reflexosDisponiveis(minhaFicha), [minhaFicha]);

    const ultimoGolpeRecebido = useMemo(() => {
        const feed = feedCombate || [];
        for (let i = feed.length - 1; i >= 0; i--) {
            const f = feed[i];
            // Golpe com alvoNome foi numa entidade do Mapa, não em um jogador: não conta.
            // Golpe em área que já gravou o dano direto na minha ficha (alvosAplicados) também não conta.
            if (f && f.tipo === 'dano' && f.nome && f.nome !== meuNome && !f.alvoNome && !(Array.isArray(f.alvosAplicados) && f.alvosAplicados.includes(meuNome))) return f;
        }
        return null;
    }, [feedCombate, meuNome]);

    const elementoInc = elementoIncEscolhido || (() => {
        // Um golpe que já recebi não empresta o elemento ao próximo dano (ex.: uma queda).
        const jaRecebido = !!ultimoGolpeRecebido && !!(minhaFicha && minhaFicha.combate) && minhaFicha.combate.elementoGolpeTs === ultimoGolpeRecebido.ts;
        const golpe = ultimoGolpeRecebido && !jaRecebido && (atacanteInc === ATACANTE_AUTO || atacanteInc === `p:${ultimoGolpeRecebido.nome}`) ? ultimoGolpeRecebido : null;
        return (golpe && golpe.elemento && (idElementoDoGolpe(golpe.elemento) || golpe.elemento)) || 'fisico';
    })();

    // 🌊 O que está concentrado em mim e pesa nas vantagens entre elementos (a aura secreta de outro não é citada).
    const cenario = useStore(s => s.cenario);
    const elementosEmMim = useMemo(() => (lerConfigVantagens(cenario).ligado ? concentracoesDe(minhaFicha, meuNome, cenario, emVoltaNaMesa(minhaFicha, cenario)).filter(c => !(c.oculto && c.onde === 'volta' && c.dono !== chaveDoNome(meuNome))) : []), [minhaFicha, meuNome, cenario, personagens]);

    // 🔋 As energias que contam em mim agora: a do Escudo ou as dos Poderes ligados.
    const energiasEmMim = useMemo(() => { const c = lerConfigVantagens(cenario); return c.ligado && c.energia > 0 ? energiasDoAlvo(minhaFicha, cenario) : []; }, [minhaFicha, cenario]);

    const opcoesAtacante = useMemo(() => Object.keys(personagens || {})
        .filter(n => n && n !== meuNome && personagens[n])
        .map(n => ({ valor: `p:${n}`, nome: n })), [personagens, meuNome]);

    // Resolve o atacante escolhido no Poder dele. Pra quem desferiu o último golpe recebido, usa o
    // Poder gravado no feed no momento do golpe (poderAtacante); senão, o Poder Atual dele agora.
    const disputaDefesa = useMemo(() => {
        let nome = null;
        let poder = null;
        let limitePoder = null; // só vale com o Poder gravado no golpe, que já traz o bônus da Classe
        const escolha = atacanteInc === ATACANTE_AUTO ? (ultimoGolpeRecebido ? `p:${ultimoGolpeRecebido.nome}` : ATACANTE_NENHUM) : atacanteInc;
        if (escolha.startsWith('p:')) {
            nome = escolha.slice(2);
            // Só o golpe mais recente que recebi traz o Poder do momento; outro nome = Poder de agora.
            const golpe = ultimoGolpeRecebido && ultimoGolpeRecebido.nome === nome ? ultimoGolpeRecebido : null;
            const gravado = golpe ? Number(golpe.poderAtacante) : NaN;
            const temGravado = !!golpe && golpe.poderAtacante !== undefined && golpe.poderAtacante !== null && Number.isFinite(gravado);
            poder = temGravado ? gravado : getPoderParaDisputa(personagens?.[nome], divisorPoderMesa);
            limitePoder = temGravado ? golpe.limitePoder : null;
        }
        if (!nome) return { nomeAtacante: null, disputa: null };
        return { nomeAtacante: nome, disputa: calcularDisputaPoder(poder, getPoderParaDisputa(minhaFicha, divisorPoderMesa), limitePoder) };
    }, [atacanteInc, ultimoGolpeRecebido, personagens, minhaFicha, divisorPoderMesa]);

    // 🗡️ Golpe novo no Feed ou outro atacante: os Tipos voltam a vir do golpe.
    const tsUltimoGolpe = ultimoGolpeRecebido ? ultimoGolpeRecebido.ts : null;
    useEffect(() => { setTiposDanoInc(null); }, [tsUltimoGolpe, atacanteInc]);

    // 🔥 LEITURA DINÂMICA DO COMPÊNDIO COM CORREÇÃO DE VARREDURA 🔥
    const overridesCompendio = useMemo(() => {
        let globais = { elementos: {} };

        if (personagens) {
            Object.values(personagens).forEach(p => {
                if (p && p.compendioOverrides && p.compendioOverrides.elementos) {
                    Object.assign(globais.elementos, p.compendioOverrides.elementos);
                }
            });
        }

        if (minhaFicha && minhaFicha.compendioOverrides && minhaFicha.compendioOverrides.elementos) {
            Object.assign(globais.elementos, minhaFicha.compendioOverrides.elementos);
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

    const rolar = useCallback((qtd, faces) => {
        let sum = 0;
        let rolls = [];
        for (let i = 0; i < qtd; i++) {
            const r = Math.floor(Math.random() * faces) + 1;
            rolls.push(r);
            sum += r;
        }
        return { sum, str: `[${rolls.join(', ')}]` };
    }, []);

    const declararEvasiva = useCallback(() => {
        const qD = parseInt(evaDados) || 0;
        const fD = parseInt(evaFaces) || 20;
        const prof = parseInt(evaProf) || 0;
        const bonus = parseInt(evaBonus) || 0;

        let diceTotal = 0;
        let diceStr = '';
        if (qD > 0) {
            const r = rolar(qD, fD);
            diceTotal = r.sum;
            diceStr = `\u{1F3B2} +Dados: ${r.str} | `;
        }

        // O Bônus Extra entra DENTRO da redução da CA (como todo bônus), não somado solto no fim.
        const caComBonus = calcularCA(minhaFicha, 'evasiva', bonus);
        const total = caComBonus + diceTotal + prof;
        const baseCalc = `${diceStr}CA Evasiva (${caComBonus}, j\u00e1 com B\u00f3nus Extra ${bonus}) + Prof (${prof})`;

        const feedData = { tipo: 'evasiva', nome: meuNome, total, baseCalc };
        enviarParaFeed(feedData);
        setAbaAtiva('aba-log');
    }, [evaDados, evaFaces, evaProf, evaBonus, minhaFicha, meuNome, setAbaAtiva, rolar]);

    const declararResistencia = useCallback(() => {
        const qD = parseInt(resDados) || 0;
        const fD = parseInt(resFaces) || 20;
        const prof = parseInt(resProf) || 0;
        const bonus = parseInt(resBonus) || 0;

        let diceTotal = 0;
        let diceStr = '';
        if (qD > 0) {
            const r = rolar(qD, fD);
            diceTotal = r.sum;
            diceStr = `\u{1F3B2} +Dados: ${r.str} | `;
        }

        const caComBonus = calcularCA(minhaFicha, 'resistencia', bonus);
        const total = caComBonus + diceTotal + prof;
        const baseCalc = `${diceStr}CA Resist\u00eancia (${caComBonus}, j\u00e1 com B\u00f3nus Extra ${bonus}) + Prof (${prof})`;

        const feedData = { tipo: 'resistencia', nome: meuNome, total, baseCalc };
        enviarParaFeed(feedData);
        setAbaAtiva('aba-log');
    }, [resDados, resFaces, resProf, resBonus, minhaFicha, meuNome, setAbaAtiva, rolar]);

    const declararReducao = useCallback(() => {
        const k = redEnergia;
        const perc = parseFloat(redPerc) || 0;
        const mb = parseFloat(redMult) || 1;
        const itensEquipados = minhaFicha.inventario ? minhaFicha.inventario.filter(i => i.equipado) : [];
        const result = calcularReducao({ energiaKey: k, perc, multBase: mb, minhaFicha, itensEquipados, rE: 0 });

        if (result.erro) {
            alert(result.erro);
            return;
        }
        // 🔋 A energia do Escudo é a que conta nas vantagens entre energias até o meu próximo turno (core/vantagemEnergia.js). Escudo de 0% não conta.
        if (perc > 0) updateFicha((ficha) => { if (!ficha.combate) ficha.combate = {}; ficha.combate.escudoEnergia = { energia: k, ts: Date.now() }; });
        if (result.drenos) {
            updateFicha((ficha) => {
                for (let i = 0; i < result.drenos.length; i++) {
                    ficha[result.drenos[i].key].atual -= result.drenos[i].valor;
                }
                registrarGastoDeEnergia(ficha, { drenos: result.drenos }); // 💥 Zenkai
            });
        }
        salvarFichaSilencioso();

        const feedData = { tipo: 'escudo', nome: meuNome, ...result };
        enviarParaFeed(feedData);
        setAbaAtiva('aba-log');
    }, [redEnergia, redPerc, redMult, minhaFicha, meuNome, updateFicha, salvarFichaSilencioso, setAbaAtiva]);

    const sofrerDanoBruto = useCallback(() => {
        const danoDigitado = parseInt(danoRecebidoInc) || 0;
        if (danoDigitado <= 0) return alert('Digite um valor de dano válido para receber.');
        // 🛡️ God Mode (Imunidade total): ignora TUDO. Nenhuma reação pendente é usada/consumida/mostrada, nenhum confirm abre, e o feed só avisa.
        const imune = temImunidadeTotal(minhaFicha);
        // ↩️ Reações já usadas contra este ataque (core/reacoes.js): "atacar o ataque" e redução de Dano entram aqui.
        // Só valem reações recentes (core/reacoes.js > reacoesPendentesValidas): uma esquecida não pesa em Danos futuros.
        const reacoesPendentes = imune ? [] : reacoesPendentesValidas(minhaFicha);
        const completas = aplicarReacoesAoDano(danoDigitado, reacoesPendentes);
        if (completas.faltaDanoReacao && !window.confirm('Você escolheu "Atacar o ataque", mas ainda não rolou o seu Dano de reação (aba Ataque ou Livro de Combate). Receber o Dano inteiro mesmo assim?')) return;
        // Sem o Dano da reação rolado, só entram as reduções em % (a "atacar o ataque" fica de fora).
        const aplicadas = completas.faltaDanoReacao ? aplicarReacoesAoDano(danoDigitado, reacoesPendentes.filter(r => r.efeito !== 'atacar_ataque')) : completas;
        const { disputa, nomeAtacante } = disputaDefesa;
        // 🌀 Evasão (core/evasao.js): esquivei mal de um golpe em área, mas escapo de parte do dano. Vale uma vez por golpe do Feed.
        const golpeDaEvasao = ultimoGolpeRecebido && ultimoGolpeRecebido.nome === nomeAtacante && !(minhaFicha.combate && minhaFicha.combate.evasaoGolpeTs === ultimoGolpeRecebido.ts) ? ultimoGolpeRecebido : null;
        const evasao = imune ? 0 : evasaoNoFeed(feedCombate, golpeDaEvasao, meuNome);
        const itemDoGolpe = imune ? null : itemDoAlvoNoFeed(feedCombate, ultimoGolpeRecebido && ultimoGolpeRecebido.nome === nomeAtacante ? ultimoGolpeRecebido : null, meuNome);
        const bloqueado = itemDoGolpe && itemDoGolpe.bloqueado; // 🛡️ segurei, mas parte passou (core/bloqueioParcial.js)
        const dano = danoComEvasao(aplicadas.final, evasao);

        const danoBase = danoDeDado
            // ❤️‍🔥 O dado proporcional vira pontos de golpe (a barra recebe a mesma fração; escudos e gatilhos veem pontos).
            ? paraPontos(escalarDanoPelaVida(dano, getVidaMaxExibidaFicha(minhaFicha), getPontosVidaTotal(useStore.getState().cenario)), fatorDaFicha(minhaFicha))
            : dano;
        // 💥 Estados meus que somam dano a todo golpe que me atinge: só quando se sabe quem golpeou (queda e afins não contam).
        const comEstados = nomeAtacante ? danoComEstadosDoAlvo(danoBase, minhaFicha) : { dano: danoBase, texto: '' };
        const danoDisputa = aplicarDisputaAoDano(comEstados.dano, disputa);
        // 🏹 O tipo do golpe (projétil/golpe) só vale se o atacante efetivo escolhido é o AUTOR do último golpe recebido; senão '' (a redução por tipo não vale).
        const escolhaTipo = atacanteInc === ATACANTE_AUTO ? (ultimoGolpeRecebido ? `p:${ultimoGolpeRecebido.nome}` : ATACANTE_NENHUM) : atacanteInc;
        const tipoGolpeDoAtacante = ultimoGolpeRecebido && escolhaTipo === `p:${ultimoGolpeRecebido.nome}` ? (ultimoGolpeRecebido.tipoGolpe || '') : '';
        // 🛡️ Reduções/Resistências aplicadas em SEQUÊNCIA, uma de cada vez (core/reducaoDano.js).
        const golpeDoAutor = ultimoGolpeRecebido && escolhaTipo === `p:${ultimoGolpeRecebido.nome}` ? ultimoGolpeRecebido : null;
        const tiposRecebidos = normalizarTiposDano(tiposDanoInc ?? (golpeDoAutor ? golpeDoAutor.tiposDano : []));
        const nomeElementoInc = elementosDinamicos.find(e => e.id === elementoInc)?.nome;
        // O ajuste de circunstância vale UMA vez por golpe do Feed (um dano digitado depois não o herda).
        const ajusteRecebido = !danoVerdadeiro && golpeDoAutor && golpeDoAutor.ajusteGolpe && !(minhaFicha.combate && minhaFicha.combate.ajusteGolpeTs === golpeDoAutor.ts) ? golpeDoAutor.ajusteGolpe : 0;
        // Um golpe que já recebi não vale para o próximo dano (ex.: uma queda) no Modo Logia.
        const golpeRepetido = !!golpeDoAutor && !!minhaFicha.combate && minhaFicha.combate.elementoGolpeTs === golpeDoAutor.ts;
        const energiasDoGolpeRecebido = golpeRepetido ? undefined : energiasNoFeed(golpeDoAutor);
        const estouEmLogia = !!logiaLigada(minhaFicha, meuNome, useStore.getState?.()?.cenario);
        const verdadeiroAtravessaLogia = danoVerdadeiro && estouEmLogia && ehFisicoSemEnergia({ elemento: elementoInc, energias: energiasDoGolpeRecebido, tiposDano: tiposRecebidos });
        let passosDefesa = danoVerdadeiro ? (verdadeiroAtravessaLogia ? [{ ...PASSO_LOGIA }] : []) : getPassosReducaoDano(fichaSemContarOGolpe(minhaFicha, golpeDoAutor), elementoInc, nomeElementoInc, tipoGolpeDoAtacante, tiposRecebidos, {
            armaRaridade: golpeDoAutor?.armaRaridade || '', energias: energiasDoGolpeRecebido, logia: estouEmLogia,
        });
        // 🛡️ Quem me golpeou tem um Domínio Simples que me alcança: minhas Resistências não valem e a Imunidade vira Resistência.
        if (golpeDoAutor) {
            const stDs = useStore.getState?.() || {};
            const nomeAutor = String(golpeDoAutor.nome || '');
            const fichaAutor = (stDs.personagens || {})[nomeAutor] || (stDs.personagens || {})[nomeAutor.replace(/[.#$\[\]\/]/g, '_').trim()];
            if (fichaAutor && dominioSimplesAlcanca(fichaAutor, minhaFicha, stDs.cenario)) passosDefesa = passosSobDominioSimples(passosDefesa);
        }
        // 🌊 O elemento do golpe contra o que está concentrado em mim (core/vantagemElemental.js).
        if (!danoVerdadeiro) {
            const fichaDeQuemGolpeou = nomeAtacante ? (personagens || {})[nomeAtacante] || (personagens || {})[String(nomeAtacante).replace(/[.#$\[\]\/]/g, '_').trim()] : null;
            passosDefesa.push(...passosDaVantagemElemental({
                elemento: passosDefesa.convertido || elementoInc, nivelAtacante: nivelNaInteracao(fichaDeQuemGolpeou, elementoInc), fichaAlvo: minhaFicha, nomeAlvo: meuNome, cenario: useStore.getState?.()?.cenario,
                emVolta: emVoltaNaMesa(minhaFicha, useStore.getState?.()?.cenario),
                defesa: itemDoGolpe && !golpeRepetido ? itemDoGolpe.defesaElemental : '',
            }), ...passosDaVantagemDeEnergia({
                energias: energiasDoGolpeRecebido, fichaAlvo: minhaFicha, cenario: useStore.getState?.()?.cenario, oculta: Object.values(golpeDoAutor?.energiasEscondidas || {}).length > 0 || golpeDoAutor?.energiaSecreta === true,
            }));
        }
        // 🌦️ Cena e ajuste do golpe (o ajuste é o que o Mestre pôs no golpe que está no Feed).
        if (!danoVerdadeiro) passosDefesa.push(...passosDoCenario(useStore.getState?.()?.cenario, { elemento: elementoInc, nomeElemento: nomeElementoInc, tipoGolpe: tipoGolpeDoAtacante, tiposDano: tiposRecebidos, ajuste: ajusteRecebido }));
        const avisoEnergia = avisoDeEnergia(passosDefesa);
        const contaSoDoMestre = !!ajusteRecebido || !!avisoEnergia; // a conta entregaria o ajuste ou a vantagem de energia
        const atravessou = textoAtravessadas(passosDefesa, tiposRecebidos);
        const reduzido = aplicarReducoesSequenciais(danoDisputa, passosDefesa);
        let danoFinal = reduzido.final;

        // ↩️ Reflexo escolhido: devolve (ou divide) o Dano com quem me atacou. Precisa saber quem foi e ter como pagar.
        let textoReflexo = '';
        let aplicarNoAtacante = null;
        let textosGatilhosAtacante = [];
        let custoPago = 0;
        // (God Mode também dispensa o Reflexo e a cobrança dele, e os estados do golpe.)
        const usado = reflexoEscolhido && !imune ? reflexosUsaveis.find(r => `${r.origem}:${r.id}` === reflexoEscolhido) : null;
        if (usado) {
            const escolhaAtacante = atacanteInc === ATACANTE_AUTO ? (ultimoGolpeRecebido ? `p:${ultimoGolpeRecebido.nome}` : ATACANTE_NENHUM) : atacanteInc;
            const golpeDoReflexo = ultimoGolpeRecebido && escolhaAtacante === `p:${ultimoGolpeRecebido.nome}` ? ultimoGolpeRecebido : null;
            const { energia: k, valor: custo } = custoDoReflexo(minhaFicha, usado, golpeDoReflexo ? golpeDoReflexo.custoGolpeTotal : 0);
            if (escolhaAtacante === ATACANTE_NENHUM || !escolhaAtacante.startsWith('p:')) {
                if (!window.confirm('Não sei quem te atacou, então o Reflexo não tem para quem voltar. Receber o Dano inteiro mesmo assim?')) return;
            } else if (custo > 0 && (Number(minhaFicha[k] && minhaFicha[k].atual) || 0) < custo) {
                if (!window.confirm(`Sem ${k.toUpperCase()} para pagar o Reflexo (${custo.toLocaleString('pt-BR')}). Receber o Dano inteiro mesmo assim?`)) return;
            } else {
                const calculo = calcularReflexo(usado.reflexo, { danoChega: danoFinal, danoOriginal: danoDigitado });
                danoFinal = calculo.danoNoDefensor;
                const idAtacante = `pj:${escolhaAtacante.slice(2)}`;
                const alvoAtacante = montarAlvoPersonagem(escolhaAtacante.slice(2), (personagens || {})[escolhaAtacante.slice(2)], divisorPoderMesa);
                textoReflexo = descreverReflexo(usado, calculo, nomeAtacante || 'o atacante');
                aplicarNoAtacante = () => {
                    if (!alvoAtacante || calculo.danoNoAtacante <= 0) return;
                    const final = reduzirDanoNoAlvo(alvoAtacante, calculo.danoNoAtacante, elementoInc, { nivelInteracao: nivelNaInteracao(minhaFicha, elementoInc), energias: energiasNoFeed(golpeDoReflexo), verdadeiro: danoVerdadeiro, tiposDano: tiposRecebidos, cenario: usado.reflexo.modo === 'contra' ? useStore.getState?.()?.cenario : null }).final;
                    const fatorVida = fatorDaFicha(alvoAtacante.ficha);
                    const gv = gravarVidaDoAlvo(idAtacante, alvoAtacante, Math.max(0, (Number(alvoAtacante.hpAtual) || 0) - danoExibidoParaBruto(paraBarra(final, fatorVida))), { elemento: elementoInc, ...(fatorVida !== 1 && { pontos: final }) });
                    textosGatilhosAtacante = (gv && gv.textos) || [];
                };
                custoPago = custo;
            }
        }

        // 🩸 Estados do golpe (feed.estadosGolpe) que ainda não entraram em mim: só se este Dano é o deste golpe e ele não foi devolvido por completo.
        const golpeDoDano = ultimoGolpeRecebido && ultimoGolpeRecebido.nome === nomeAtacante ? ultimoGolpeRecebido : null;
        const jaRecebi = golpeDoDano && minhaFicha.combate && minhaFicha.combate.estadosDoGolpeTs === golpeDoDano.ts;
        const resolucao = !imune && !atravessouOCorpo(passosDefesa) && golpeDoDano && Array.isArray(golpeDoDano.estadosGolpe) && golpeDoDano.estadosGolpe.length > 0 && !jaRecebi && !(usado && danoFinal === 0 && textoReflexo)
            ? resolverEstadosNoAlvo(bloqueado ? estadosNoBloqueio(golpeDoDano.estadosGolpe, bloqueado) : golpeDoDano.estadosGolpe, minhaFicha, { critico: !!golpeDoDano.golpeCritico })
            : null;
        // 🔋 A energia que o golpe gastou muda a força dos estados em mim (core/efeitoEnergia.js).
        const forcaDosEstados = resolucao ? ajustarEstadosPelaEnergia(resolucao.aplicados, {
            energias: energiasNoFeed(golpeDoDano), fichaAlvo: minhaFicha, nomeAlvo: meuNome, cenario: useStore.getState?.()?.cenario,
            oculta: Object.values(golpeDoDano.energiasEscondidas || {}).length > 0 || golpeDoDano.energiaSecreta === true,
        }) : null;
        if (forcaDosEstados) resolucao.aplicados = forcaDosEstados.aplicados;

        // Nível do golpe para o evento `atingido`: golpeNivel (feed novo), senão golpeCritico (feed antigo), senão normal.
        const nivelDoGolpe = golpeDoDano && ['normal', 'critico', 'fatal'].includes(golpeDoDano.golpeNivel) ? golpeDoDano.golpeNivel : (golpeDoDano && golpeDoDano.golpeCritico ? 'critico' : 'normal');
        let textoEscudo = '';
        let textoGatilhos = '';
        let textoBarra = '';
        let externosDano = [];
        // 🔔 Quem me atacou (só personagem com ficha): habilita a ação "dano no atacante" dos gatilhos. Desconhecido = sem atacante.
        const escolhaDoGolpe = atacanteInc === ATACANTE_AUTO ? (ultimoGolpeRecebido ? `p:${ultimoGolpeRecebido.nome}` : ATACANTE_NENHUM) : atacanteInc;
        const nomeAtacanteFicha = escolhaDoGolpe.startsWith('p:') && (personagens || {})[escolhaDoGolpe.slice(2)] ? escolhaDoGolpe.slice(2) : '';
        // Cada clique em "Receber dano" é uma aplicação distinta: id único, gerado FORA do produtor Immer (o ts do feed é do último golpe, igual entre cliques).
        const eventoIdClique = novoEventoId();
        const ctxDano = { nome: meuNome, nomeEscudo: meuNome, eventoId: eventoIdClique, golpe: { nivel: nivelDoGolpe, elemento: elementoInc, tiposDano: tiposRecebidos, tipoGolpe: tipoGolpeDoAtacante }, ...(nomeAtacanteFicha ? { atacante: { nome: nomeAtacanteFicha } } : {}) };
        // 🔔 Modo opcional com "perguntar": o dano é aplicado AQUI, no cliente do dono; pergunta antes de gravar (Não = não dispara e não gasta o limite).
        // Só pergunta no cliente do PRÓPRIO dono: o Mestre aplicando dano na ficha de outro jogador (souEuMesmo falso) não decide por ele; vale só `armado`.
        // A pergunta cobre apenas dano na Vida; a previsão usa rng 0, então gatilhos disparados por OUTRAS linhas de uma tabela de dado valem pelo `armado`.
        const decisoesGatilhos = imune || souEuMesmo === false ? {} : perguntarGatilhosDeDano(minhaFicha, danoFinal, ctxDano);
        const escolhaDoDono = imune || souEuMesmo === false ? undefined : criarEscolhaDoDono();
        updateFicha((ficha) => {
            if (golpeDoAutor && golpeDoAutor.ts) { if (!ficha.combate) ficha.combate = {}; ficha.combate.elementoGolpeTs = golpeDoAutor.ts; }
            // 🌫️ O golpe atravessou o corpo: os estados dele também ficam para trás (não entram com o próximo dano).
            if (golpeDoDano && atravessouOCorpo(passosDefesa)) { if (!ficha.combate) ficha.combate = {}; ficha.combate.estadosDoGolpeTs = golpeDoDano.ts; }
            if (evasao > 0) { if (!ficha.combate) ficha.combate = {}; ficha.combate.evasaoGolpeTs = golpeDaEvasao.ts; }
            if (ajusteRecebido) { if (!ficha.combate) ficha.combate = {}; ficha.combate.ajusteGolpeTs = golpeDoAutor.ts; }
            // 😴 O dano tira 1 carga de Dormindo e afins ANTES de o golpe pôr os estados dele (quem ele faz dormir não acorda com ele mesmo).
            const acordou = !imune && danoFinal > 0 ? perderCargasComDano(ficha, meuNome).textos : [];
            if (resolucao) {
                juntarAplicados(resolucao.aplicados).forEach(a => aplicarEstadoComDuracao(ficha, a.id, a.stacks, nomeAtacante || '', a.duracao, a.forca));
                if (!ficha.combate) ficha.combate = {};
                ficha.combate.estadosDoGolpeTs = golpeDoDano.ts;
            }
            if (usado && textoReflexo) {
                if (custoPago > 0 && ficha[usado.reflexo.energia]) { ficha[usado.reflexo.energia].atual = Math.max(0, (ficha[usado.reflexo.energia].atual || 0) - custoPago); registrarGastoDeEnergia(ficha, { drenos: [{ key: usado.reflexo.energia, valor: custoPago }] }); /* 💥 Zenkai */ }
                if (usado.reflexo.gastaReacao) gastarAcoes(ficha, ['reacao']);
            }
            if (!imune && ficha.combate && Array.isArray(ficha.combate.reacoesPendentes) && ficha.combate.reacoesPendentes.length > 0) ficha.combate.reacoesPendentes = [];
            if (ficha.vida) {
                // O dano digitado é o número EXIBIDO (feed/tela); vida.atual é bruta.
                // 🛡️ Escudos e Vida temporária absorvem antes (core/escudos.js); o que sobra vai para a Vida.
                // 🔔 Ponto único de dano na Vida (core/danoVida.js): Imunidade total, escudo, gatilhos de morte e de faixas de Vida.
                const r = aplicarDanoNaVidaDaFicha(ficha, danoFinal, { ...ctxDano, decisoes: decisoesGatilhos, escolher: escolhaDoDono, semAcordar: true });
                textoEscudo = r.textoEscudo;
                textoBarra = r.imune || r.anulado ? '' : textoNaBarra(r.restante, r.danoNaBarra);
                externosDano = r.externos || [];
                textoGatilhos = [acordou.join(' · '), textoDosGatilhos(r)].filter(Boolean).join(' ');
            }
        });
        salvarFichaSilencioso();

        const mensagemElemental = (danoVerdadeiro && !verdadeiroAtravessaLogia ? ' [💀 Dano Verdadeiro: ignora reduções, resistências e imunidades]' : '') + (reduzido.detalhe.length > 0 && !contaSoDoMestre ? ` [${descreverReducoes(reduzido)}]` : '') + (tiposRecebidos.length > 0 ? ` [${descreverTiposDano(tiposRecebidos)}]` : '') + (atravessou ? ` [${atravessou}]` : '') + (aplicadas.detalhes.length > 0 ? ` ↩️ [${aplicadas.detalhes.join(' · ')}]` : '');

        const nomeElemento = elementosDinamicos.find(e => e.id === elementoInc)?.nome || elementoInc;

        const deQuem = nomeAtacante ? ` de ${nomeAtacante}` : '';
        const textoEstados = resolucao ? descreverResolucao(resolucao, meuNome) : '';
        const texto = `Recebeu ${danoFinal} de dano${deQuem}! (Original: ${danoDigitado} de ${nomeElemento.toUpperCase()})${evasao > 0 ? ` 🌀 ${textoDaParte(meuNome, { evasao, bloqueado })}.` : ''}${comEstados.texto ? ` 💥 ${comEstados.texto}.` : ''}${mensagemElemental}${textoReflexo ? ` ${textoReflexo}` : ''}${textoEstados ? ` 🩸 ${textoEstados}` : ''}${textoEscudo ? ` 🛡️ ${textoEscudo}` : ''}${textoGatilhos ? ` ${textoGatilhos}` : ''}`;
        if (aplicarNoAtacante) aplicarNoAtacante();
        if (imune) {
            // Só o aviso (o texto de Imunidade total vem do ponto único de dano na Vida).
            enviarParaFeed({ tipo: 'sistema', nome: meuNome, texto: `${meuNome} está com Imunidade total: o golpe não surtiu efeito` });
            setDanoRecebidoInc(''); setElementoInc(null); setAtacanteInc(ATACANTE_AUTO); setDanoDeDado(false); setDanoVerdadeiro(false); setTiposDanoInc(null);
            return;
        }
        // Ordem: primeiro o Reflexo (aplicarNoAtacante, acima), depois os efeitos de gatilhos no atacante: o Reflexo é a reação já escolhida ao golpe e o gatilho é consequência de a Vida ter sido tocada.
        // 🔔 Efeitos de gatilhos na ficha do atacante (ex.: a Volta das cinzas devolve o dano). Cada falha fica isolada: nunca trava o fluxo de dano.
        if (externosDano.length > 0) { try { aplicarExternosDeGatilhos(externosDano).forEach(t => enviarParaFeed({ tipo: 'sistema', nome: 'SISTEMA', texto: `🔔 ${t}` })); } catch (e) { console.error('Gatilho externo falhou', e); } }
        if (textosGatilhosAtacante.length > 0) enviarParaFeed({ tipo: 'sistema', nome: 'SISTEMA', texto: `🔔 ${nomeAtacante || 'O atacante'}: ${textosGatilhosAtacante.join(' · ')}` });

        // Quem leva vantagem na Disputa de Poder é informação do Mestre (textoMestre).
        // O número na barra revela a régua de quem defende: vai junto das informações do Mestre.
        const textoMestre = [disputa && disputa.ativa ? descreverDisputa(disputa) : '', contaSoDoMestre ? descreverReducoes(reduzido) : '', textoBarra].filter(Boolean).join(' | ');
        const avisosEnergia = [...(avisoEnergia ? [avisoEnergia] : []), ...(forcaDosEstados ? forcaDosEstados.avisos : [])];
        const feedData = { tipo: 'sistema', nome: meuNome, texto: texto, ...(textoMestre ? { textoMestre } : {}), ...(avisosEnergia.length > 0 ? { avisosEnergia } : {}) };
        enviarParaFeed(feedData);
        
        setDanoRecebidoInc('');
        setElementoInc(null);
        setAtacanteInc(ATACANTE_AUTO);
        // Volta ao padrão (dano já na escala da Vida): a caixa marcada vale só pra este golpe.
        setDanoDeDado(false);
        setDanoVerdadeiro(false); setTiposDanoInc(null);
        setReflexoEscolhido('');
        setAbaAtiva('aba-log');
    }, [danoRecebidoInc, elementoInc, minhaFicha, meuNome, souEuMesmo, updateFicha, salvarFichaSilencioso, setAbaAtiva, elementosDinamicos, disputaDefesa, danoDeDado, danoVerdadeiro, tiposDanoInc, reflexoEscolhido, reflexosUsaveis, atacanteInc, ultimoGolpeRecebido, feedCombate, personagens, divisorPoderMesa]);

    const value = useMemo(() => ({
        evaDados, setEvaDados, evaFaces, setEvaFaces, evaProf, setEvaProf, evaBonus, setEvaBonus,
        resDados, setResDados, resFaces, setResFaces, resProf, setResProf, resBonus, setResBonus,
        redEnergia, setRedEnergia, redPerc, setRedPerc, redMult, setRedMult,
        elementoInc, setElementoInc, danoRecebidoInc, setDanoRecebidoInc,
        atacanteInc, setAtacanteInc, opcoesAtacante, ultimoGolpeRecebido, disputaDefesa, danoDeDado, setDanoDeDado, tiposDanoInc, setTiposDanoInc, danoVerdadeiro, setDanoVerdadeiro,
        reflexoEscolhido, setReflexoEscolhido, reflexosUsaveis,
        caEvasiva, caResistencia,
        elementosDinamicos, elementosEmMim, energiasEmMim, minhaFicha,
        declararEvasiva, declararResistencia, declararReducao, sofrerDanoBruto
    }), [
        evaDados, evaFaces, evaProf, evaBonus, resDados, resFaces, resProf, resBonus,
        redEnergia, redPerc, redMult, elementoInc, danoRecebidoInc, caEvasiva, caResistencia,
        atacanteInc, opcoesAtacante, ultimoGolpeRecebido, disputaDefesa, danoDeDado, tiposDanoInc, danoVerdadeiro, reflexoEscolhido, reflexosUsaveis,
        elementosDinamicos, elementosEmMim, energiasEmMim, minhaFicha, declararEvasiva, declararResistencia, declararReducao, sofrerDanoBruto
    ]);

    return (
        <DefesaFormContext.Provider value={value}>
            {children}
        </DefesaFormContext.Provider>
    );
}