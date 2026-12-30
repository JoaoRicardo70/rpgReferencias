// ==========================================
// ❤️ SUGERIR HP — quanta Vida um NPC/Boss precisa para aguentar N rounds contra um atacante (solo) ou vários (grupo, combinarAtacantes).
//   HP = ataques do atacante na luta × fração que acerta × dano médio de um ataque (já com Críticos, Disputa de Poder
//   e, se pedido, as Reduções da ficha do próprio NPC). A Vida só muda se o Mestre aplicar.
// O dano sai de simulações com core/engine.js > calcularDano, com as fichas como estão AGORA.
// ==========================================
import { semBloqueios } from './bloqueioDepois.js';
import { calcularDano } from './engine';
import { calcularFaixasCritico } from './critico';
import { menorValorDeEfeitos, valoresDeEfeitos, montarContextoDeCombate } from './efeitosCondicionais';
import { resolverDanoVerdadeiroDoGolpe } from './reducaoDano';
import { juntarTiposDano } from './tiposDano';
import { montarHabilidadesDoGolpe, temFatores } from './configGolpe';
import { resolverAtaqueSalvo } from './ataquesSalvos';
import { montarAlvoPersonagem, reduzirDanoNoAlvo } from './alvoCombate';
import { getPoderParaDisputa, getPoderDoAlvo, calcularDisputaPoder, aplicarDisputaAoDano } from './disputaPoder';
import { golpeEquipado, limitePoderDoGolpe } from './classesMecanicas';
import { tipoDoGolpeDaFicha } from './tipoGolpe';
import { getVidaMaxBrutaNpc } from './gavetaNpc';
import { FATOR_EXIBICAO_VITAIS } from './vitals';
import { poderBloqueado } from './racas';
import { energiaDaTecnica } from './energiaTecnica.js';

const numero = (v, padrao = 0) => (Number.isFinite(Number(v)) ? Number(v) : padrao);
const limitar = (v, min, max) => Math.max(min, Math.min(max, v));
export const LIMITE_ROUNDS = 30;
export const LIMITE_ACOES = 50;

// Chance de cada tipo de Crítico com `vantagens` líquidas (negativas = desvantagens): vale o maior (ou o menor) de 1+|v| d20.
export function chancesDeCritico(vantagens, faixas) {
    const v = limitar(Math.trunc(numero(vantagens)), -20, 20);
    const n = 1 + Math.abs(v);
    const noIntervalo = (min, max) => {
        const a = limitar(min, 1, 21);
        const b = limitar(max, 0, 20);
        if (b < a) return 0;
        return v >= 0 ? Math.pow(b / 20, n) - Math.pow((a - 1) / 20, n) : Math.pow((21 - a) / 20, n) - Math.pow((20 - b) / 20, n);
    };
    const fatal = noIntervalo(faixas.fatalMin, faixas.fatalMax);
    // O Fatal tem prioridade (core/critico.js): do Crítico normal sai só o trecho que as duas faixas dividem.
    const comum = noIntervalo(Math.max(faixas.normalMin, faixas.fatalMin), Math.min(faixas.normalMax, faixas.fatalMax));
    const normal = Math.max(0, noIntervalo(faixas.normalMin, faixas.normalMax) - comum);
    return { fatal, normal, nenhum: Math.max(0, 1 - fatal - normal) };
}

// Ataques do atacante na luta. As Ações sobem (em linha reta) de `acoesInicio` a `acoesFim`; Ações Bônus e Reações
// acompanham o número de Ações. Contra-ataques por Reação: no máximo as vezes em que é atacado por round.
export function contarAtaques({ rounds, acoesInicio, acoesFim, atacaComBonus = false, contraAtaca = false, vezesAtacadoPorRound = 0 }) {
    const total = limitar(numero(rounds), 0, LIMITE_ROUNDS);
    const ini = limitar(numero(acoesInicio), 0, LIMITE_ACOES);
    const fim = limitar(numero(acoesFim, ini), 0, LIMITE_ACOES);
    const vezes = limitar(numero(vezesAtacadoPorRound), 0, LIMITE_ACOES);
    const quantos = Math.ceil(total);
    let ataques = 0;
    for (let i = 0; i < quantos; i++) {
        const acoes = Math.round(quantos > 1 ? ini + ((fim - ini) * i) / (quantos - 1) : ini);
        const noRound = acoes * (atacaComBonus ? 2 : 1) + (contraAtaca ? Math.min(acoes, vezes) : 0);
        ataques += noRound * Math.min(1, total - i);
    }
    return ataques;
}

function montarGolpe(ficha, salvoId, cenarioRacas) {
    const ativos = (ficha.poderes || []).filter(p => p && p.ativa && !poderBloqueado(cenarioRacas, ficha, p).bloqueado);
    const equipadas = (ficha.ataquesElementais || []).filter(m => m && m.equipado && m.tipoMecanica !== 'suporte');
    const cfg = ficha.ataqueConfig || {};
    const salvo = salvoId ? Object.values(cfg.ataquesSalvos || {}).find(a => a && String(a.id) === String(salvoId)) : null;
    if (salvoId && !salvo) return { erro: 'Ataque salvo não encontrado.' };
    if (salvo) {
        const r = resolverAtaqueSalvo(salvo, { poderesAtivos: ativos, magiasOfensivas: equipadas });
        if (!r) return { erro: 'Este ataque salvo está incompleto.' };
        return { poderes: r.poderes, magias: r.magias, skillCfg: r.skillConfigs, faltando: r.faltando, configArma: { statusUsados: r.armaStatusUsados, energiaCombustao: r.armaEnergiaCombustao, percEnergia: r.armaPercEnergia } };
    }
    const skillCfg = {};
    ativos.forEach(p => { skillCfg[p.id] = { statusUsados: p.statusUsados || (temFatores(p) ? [] : ['forca']), energiaCombustao: p.energiaCombustao || 'mana', comoPoder: !!p.comoPoder, percComoPoder: p.percComoPoder, percCusto: p.percCusto }; });
    equipadas.forEach(m => { skillCfg[m.id] = { statusUsados: m.statusUsados || ['inteligencia'], energiaCombustao: energiaDaTecnica(ficha, m), comoPoder: !!m.comoPoder, percComoPoder: m.percComoPoder, percCusto: m.percCusto }; });
    return { poderes: ativos, magias: equipadas, skillCfg, faltando: 0, configArma: { statusUsados: cfg.armaStatusUsados || ['forca'], energiaCombustao: cfg.armaEnergiaCombustao || 'mana', percEnergia: parseFloat(cfg.armaPercEnergia) || 0 } };
}

// Dano médio que CHEGA no NPC por ataque que acerta, separado por tipo de Crítico e combinado pelas chances.
// Os dados são rolados uma vez; `avaliar(fichaDoNpc)` reaplica a Disputa de Poder e as Reduções sobre as MESMAS rolagens, para
// qualquer versão da ficha do NPC (a Vida entra no Poder dele).
export function simularDanoMedio({ atacante, salvoId = null, nomeNpc, npc, vantagens = 0, usarReducoes = true, divisorPoderMesa, cenarioRacas = null, amostras = 60 }) {
    if (!atacante || !npc) return { erro: 'Escolha o NPC e o atacante.' };
    atacante = semBloqueios(atacante); // ⛔ o bloqueio pós-uso é passageiro: não muda a sugestão
    const golpe = montarGolpe(atacante, salvoId, cenarioRacas);
    if (golpe.erro) return { erro: golpe.erro };
    const habilidades = montarHabilidadesDoGolpe({ ficha: atacante, poderes: golpe.poderes, magias: golpe.magias, skillCfg: golpe.skillCfg });
    const alvo = montarAlvoPersonagem(nomeNpc, npc, divisorPoderMesa);
    const itens = (atacante.inventario || []).filter(i => i.equipado);
    const tipoGolpe = tipoDoGolpeDaFicha(atacante);
    const verdadeiro = resolverDanoVerdadeiroDoGolpe([...golpe.poderes, ...golpe.magias], false).verdadeiro;
    const tiposDano = juntarTiposDano([...golpe.poderes, ...golpe.magias, ...(atacante.inventario || []).filter(i => i && i.equipado && i.tipo === 'arma')]);
    const poderes = new Map(); // Poder do atacante por custo do golpe (cálculo caro)
    const poderDoGolpe = (custoBruto) => {
        if (!poderes.has(custoBruto)) poderes.set(custoBruto, getPoderParaDisputa(atacante, divisorPoderMesa, { ...golpeEquipado(atacante), custoBruto }));
        return poderes.get(custoBruto);
    };
    const limitePoder = limitePoderDoGolpe(atacante);
    const rolar = (isCriticoNormal, isCriticoFatal) => {
        const lista = [];
        for (let i = 0; i < amostras; i++) {
            const r = calcularDano({ minhaFicha: atacante, configArma: golpe.configArma, configHabilidades: habilidades, itensEquipados: itens, isCriticoNormal, isCriticoFatal, alvo, vantagemLiquida: Number(vantagens) || 0 });
            if (r.erro) return { erro: r.erro };
            lista.push({ dano: r.dano, custo: r.custoPoderBruto || 0 });
        }
        return { lista };
    };
    const nenhum = rolar(false, false);
    if (nenhum.erro) return { erro: nenhum.erro };
    const normal = rolar(true, false);
    const fatal = rolar(false, true);
    const cfg = atacante.ataqueConfig || {};
    const contexto = montarContextoDeCombate(atacante, alvo, '', { vantagemLiquida: Number(vantagens) || 0 });
    const faixas = calcularFaixasCritico(
        { normalMin: cfg.criticoNormalMin, normalMax: cfg.criticoNormalMax, fatalMin: cfg.criticoFatalMin, fatalMax: cfg.criticoFatalMax },
        menorValorDeEfeitos(atacante, 'margem_critico', contexto),
        menorValorDeEfeitos(atacante, 'margem_critico_fatal', contexto)
    );
    const automatico = (atributo) => valoresDeEfeitos(atacante, atributo, { contexto }).reduce((s, v) => s + v, 0) > 0;
    let chances = chancesDeCritico(vantagens, faixas);
    if (automatico('critico_fatal_automatico')) chances = { fatal: 1, normal: 0, nenhum: 0 };
    else if (automatico('critico_automatico')) chances = { fatal: chances.fatal, normal: 1 - chances.fatal, nenhum: 0 };

    const avaliar = (fichaNpc) => {
        const alvoNpc = montarAlvoPersonagem(nomeNpc, fichaNpc, divisorPoderMesa);
        const poderNpc = getPoderDoAlvo(alvoNpc);
        const media = ({ lista }) => lista.reduce((soma, a) => {
            let dano = aplicarDisputaAoDano(a.dano, calcularDisputaPoder(poderDoGolpe(a.custo), poderNpc, limitePoder));
            if (usarReducoes) dano = reduzirDanoNoAlvo(alvoNpc, dano, '', { tipoGolpe, verdadeiro, tiposDano }).final;
            return soma + (Number(dano) || 0);
        }, 0) / lista.length;
        const semCritico = media(nenhum);
        const critico = media(normal);
        const critFatal = media(fatal);
        const esperado = chances.nenhum * semCritico + chances.normal * critico + chances.fatal * critFatal;
        return { semCritico, critico, fatal: critFatal, esperado, poderNpc };
    };
    return { ...avaliar(npc), chances, faixas, avaliar, faltando: golpe.faltando };
}

export function sugerirHp({ ataques, taxaAcertoPct, danoEsperado }) {
    const hp = numero(ataques) * (limitar(numero(taxaAcertoPct), 0, 100) / 100) * Math.max(0, numero(danoEsperado));
    return Number.isFinite(hp) ? Math.round(hp) : 0;
}

// 👥 Luta em grupo: junta vários atacantes num "dano" só, que é o TOTAL causado no NPC na luta inteira (Σ ataques × acerto × dano médio
// de cada um). `lista` = [{ nome, dano (simularDanoMedio), ataques, taxaAcertoPct }]. O resultado vai para sugerirVida com 1 ataque a 100%.
// → { esperado, poderNpc, partes: [{ nome, ataques, semCritico, critico, fatal, esperado, total }], avaliar }
export function combinarAtacantes(lista, npc) {
    const validos = (Array.isArray(lista) ? lista : []).filter(a => a && a.dano);
    const montar = (avaliacoes) => {
        const partes = validos.map((a, i) => {
            const av = avaliacoes[i];
            return { nome: a.nome, ataques: numero(a.ataques), semCritico: av.semCritico, critico: av.critico, fatal: av.fatal, esperado: av.esperado, total: sugerirHp({ ataques: a.ataques, taxaAcertoPct: a.taxaAcertoPct, danoEsperado: av.esperado }) };
        });
        return { partes, esperado: partes.reduce((s, x) => s + x.total, 0), poderNpc: avaliacoes.length ? avaliacoes[0].poderNpc : 0 };
    };
    const avaliar = (fichaNpc) => montar(validos.map(a => a.dano.avaliar(fichaNpc)));
    return { ...(npc ? avaliar(npc) : montar(validos.map(a => a.dano))), avaliar };
}

export const vidaMaximaExibida = (ficha) => Math.round(getVidaMaxBrutaNpc(ficha) / FATOR_EXIBICAO_VITAIS);

// Acha a Vida base que faz a Vida MÁXIMA (já com multiplicadores e efeitos) chegar em `hpExibido`.
// → { base, maxBruto } ou { erro } quando a ficha não permite (a máxima não acompanha a base).
export function ajustarVidaMaxima(ficha, hpExibido) {
    const alvo = Math.round(numero(hpExibido)) * FATOR_EXIBICAO_VITAIS;
    if (!ficha || alvo <= 0) return { erro: 'Valor de Vida inválido.' };
    const com = (base) => getVidaMaxBrutaNpc({ ...ficha, vida: { ...(ficha.vida || {}), base } });
    // A máxima cresce com a base, em degraus: busca por bisseção, guardando o candidato mais próximo.
    let baixo = 0;
    let alto = Math.max(1, numero(ficha.vida && ficha.vida.base, 1));
    for (let i = 0; i < 200 && com(alto) < alvo; i++) { baixo = alto; alto *= 2; }
    let melhor = alto;
    const distancia = (b) => Math.abs(com(b) - alvo);
    for (let i = 0; i < 80 && distancia(melhor) > alvo * 0.0005 && alto - baixo > 0.5; i++) {
        const meio = (baixo + alto) / 2;
        const m = com(meio);
        if (distancia(meio) < distancia(melhor)) melhor = meio;
        if (m < alvo) baixo = meio; else alto = meio;
    }
    for (const b of [Math.floor(baixo), Math.ceil(baixo), Math.floor(alto), Math.ceil(alto)]) if (b >= 1 && distancia(b) < distancia(melhor)) melhor = b;
    const base = Math.max(1, Math.round(melhor));
    const maxBruto = com(base);
    if (!Number.isFinite(maxBruto) || Math.abs(maxBruto - alvo) > alvo * 0.01) return { erro: 'Não consegui ajustar pela Vida base desta ficha (algum multiplicador ou efeito impede). Ajuste à mão na Ficha.' };
    return { base, maxBruto };
}

// Primeira Vida que a ficha consegue ter a partir de `hp` (o Multiplicador de Força sobe em degraus): tenta para cima e depois para baixo.
export function vidaAlcancavel(ficha, hp) {
    const tentativas = [];
    for (let k = 0; k <= 60; k++) tentativas.push(hp * Math.pow(1.02, k));
    for (let k = 1; k <= 60; k++) tentativas.push(hp / Math.pow(1.02, k));
    for (const t of tentativas) {
        const ajuste = ajustarVidaMaxima(ficha, Math.max(1, Math.round(t)));
        if (!ajuste.erro) return { ...ajuste, hp: Math.round(ajuste.maxBruto / FATOR_EXIBICAO_VITAIS) };
    }
    return { erro: 'Não consegui ajustar pela Vida base desta ficha. Ajuste à mão na Ficha.' };
}

// A Vida entra no Poder do NPC, e o Poder muda o dano que ele leva. Por isso procura a Vida que aguenta a luta JÁ COM o Poder
// que o NPC terá com ela: a menor Vida >= (ataques × acerto × dano sobre o NPC com essa Vida).
// → { hp, base, maxBruto, danoNovo, poderDepois } ou { erro, hpSemAjuste }
export function sugerirVida({ dano, npc, ataques, taxaAcertoPct }) {
    const comVida = (hp) => {
        const v = vidaAlcancavel(npc, hp);
        if (v.erro) return v;
        const danoNovo = dano.avaliar({ ...npc, vida: { ...(npc.vida || {}), base: v.base, atual: v.maxBruto } });
        return { ...v, danoNovo, poderDepois: danoNovo.poderNpc, precisa: sugerirHp({ ataques, taxaAcertoPct, danoEsperado: danoNovo.esperado }) };
    };
    // Nenhum ataque acerta na luta: não há Vida a sugerir.
    if (!(numero(ataques) * limitar(numero(taxaAcertoPct), 0, 100) > 0)) return { hp: 0 };
    const inicial = sugerirHp({ ataques, taxaAcertoPct, danoEsperado: dano.esperado });
    if (inicial <= 0 && !(dano.avaliar({ ...npc, vida: { ...(npc.vida || {}), base: 1 } }).esperado > 0)) return { hp: 0 };
    let baixo = 1;
    let alto = Math.max(10, inicial);
    let melhor = comVida(alto);
    for (let i = 0; i < 40 && !melhor.erro && melhor.hp < melhor.precisa; i++) { baixo = alto; alto *= 2; melhor = comVida(alto); }
    if (melhor.erro) return { erro: melhor.erro, hpSemAjuste: inicial };
    if (melhor.hp < melhor.precisa) return { erro: 'O dano do atacante cresce mais que a Vida: não há um valor estável.', hpSemAjuste: inicial };
    for (let i = 0; i < 40 && alto - baixo > Math.max(1, alto * 0.01); i++) {
        const meio = Math.sqrt(baixo * alto);
        const c = comVida(meio);
        if (!c.erro && c.hp >= c.precisa) { alto = meio; if (c.hp <= melhor.hp) melhor = c; } else baixo = meio;
    }
    return melhor;
}
