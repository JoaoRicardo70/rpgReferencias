// ==========================================
// ⚔️ DANO RÁPIDO DO MESTRE — o cálculo completo (puro), usado TANTO pra aplicar o dano
// (MapaFormContext > aplicarDanoRapido) QUANTO pra "prévia" que o Mestre vê antes de clicar.
// Etapas: valor digitado → (🎲 proporcional à Vida do alvo, se for rolagem de dado) → Disputa de
// Poder (atacante x alvo) → Reduções/Resistências em sequência (+ Domínio elemental) → dano final.
// ==========================================
import { calcularDisputaPoder, getPoderDeEntidade, aplicarDisputaAoDano, descreverDisputa } from './disputaPoder.js';
import { escalarDanoPelaVida, getVidaMaxExibidaFicha } from './danoProporcional.js';
import { getNivelDominio, calcularReducaoDanoElemental } from './dominios.js';
import { getPassosReducaoDano, aplicarReducoesSequenciais, descreverReducoes, ehDanoVerdadeiro, acrescentarPassoDominio, passosDoCenario, textoAtravessadas } from './reducaoDano.js';
import { textoAtravessou, atravessouOCorpo, logiaLigada, PASSO_LOGIA, ehFisicoSemEnergia } from './modoLogia.js';
import { passosDaVantagemElemental, nivelNaInteracao } from './vantagemElemental.js';
import { emVoltaNaMesa } from './elementosEmVolta.js';
import { avisoDeEnergia, passosDaVantagemDeEnergia } from './vantagemEnergia.js';
import { rotuloAlvoDano } from './alvoDano.js';
import { getVidaMaxBrutaNpc } from './gavetaNpc.js';
import { dominioSimplesAlcanca, passosSobDominioSimples } from './dominioSimples.js';
import { FATOR_EXIBICAO_VITAIS, danoExibidoParaBruto } from './vitals.js';
import { absorverDano } from './escudos.js';
import { paraBarra, paraPontos } from './vidaCombate.js';

// Vida atual/máxima do alvo na escala EXIBIDA (a da barra de HP na tela): vida.atual e o teto de Vida da ficha.
export function getVidaDoAlvoExibida(alvo, fichaDoAlvo) {
    if (!alvo) return { atual: null, max: null };
    const max = getVidaMaxBrutaNpc(fichaDoAlvo) / FATOR_EXIBICAO_VITAIS;
    const bruto = Number(fichaDoAlvo && fichaDoAlvo.vida && fichaDoAlvo.vida.atual);
    const atual = Number.isFinite(bruto) ? bruto / FATOR_EXIBICAO_VITAIS : max;
    return { atual, max };
}

// Entrada: { alvo, fichaDoAlvo, dano, elemento, nivelDominioOverride, nivelDominioAtacante, atacante,
//            danoDeDado, divisorMesa, pontosVida, fatorVida } (fatorVida: Vida de Combate do alvo)
// `alvo` = { nome, ficha } (como na lista do Dano Rápido); `fichaDoAlvo` = a ficha mais
// atual do alvo (a minha, se o alvo sou eu); `atacante` opcional, mesmo formato de `alvo`.
// `energias` (Modo Logia) = as do golpe; sem informar, um ataque digitado pelo Mestre não tem energia e o que não vem de alguém (queda...) é desconhecido.
export function calcularDanoRapido({ alvo, fichaDoAlvo, dano, elemento = null, nivelDominioOverride = null, nivelDominioAtacante = 0, verdadeiro = false, atacante = null, danoDeDado = false, divisorMesa, pontosVida, fatorVida = 1, tiposDano = [], cenario = null, ajuste = 0, energias = atacante ? [] : undefined, energiaOculta = false }) {
    const valorDigitado = Math.max(0, Math.floor(Number(dano)) || 0);
    if (!alvo) return null;

    const alvoParaPoder = { ...alvo, ficha: fichaDoAlvo || alvo.ficha };
    const disputa = atacante
        ? calcularDisputaPoder(getPoderDeEntidade(atacante, divisorMesa), getPoderDeEntidade(alvoParaPoder, divisorMesa))
        : null;

    const vidaMaxAlvoExibida = getVidaMaxExibidaFicha(fichaDoAlvo);
    const baseDano = danoDeDado ? paraPontos(escalarDanoPelaVida(valorDigitado, vidaMaxAlvoExibida, pontosVida), fatorVida) : valorDigitado;
    const valorBruto = aplicarDisputaAoDano(baseDano, disputa);

    const nivelOverride = (nivelDominioOverride === '' || nivelDominioOverride === undefined || nivelDominioOverride === null) ? null : nivelDominioOverride;
    const nivelAtacante = parseFloat(nivelDominioAtacante) || 0;

    // 🛡️ Reduções/Resistências da ficha do alvo + Domínio elemental, em SEQUÊNCIA (core/reducaoDano.js).
    const fichaReducao = fichaDoAlvo;
    const ehVerdadeiro = ehDanoVerdadeiro(verdadeiro);
    const logia = !!logiaLigada(fichaReducao, alvo.nome, cenario);
    let passos = [];
    if (!ehVerdadeiro) passos = getPassosReducaoDano(fichaReducao, elemento, undefined, '', tiposDano, { energias, logia });
    else if (logia && ehFisicoSemEnergia({ elemento, energias, tiposDano })) passos = [{ ...PASSO_LOGIA }];
    if (elemento && !ehVerdadeiro) {
        const elementoDaDefesa = passos.convertido ? rotuloAlvoDano(passos.convertido) : elemento;
        const nivelDefensor = nivelOverride !== null ? nivelOverride : getNivelDominio(fichaReducao, elementoDaDefesa);
        const reducaoDominio = calcularReducaoDanoElemental(nivelDefensor, nivelAtacante);
        acrescentarPassoDominio(passos, `Domínio (${elementoDaDefesa})`, reducaoDominio * 100, tiposDano);
    }
    // 🛡️ Domínio Simples de quem golpeia alcançando o alvo: Resistências ignoradas, Imunidade vira Resistência (core/dominioSimples.js).
    if (atacante && atacante.ficha && dominioSimplesAlcanca(atacante.ficha, fichaReducao, cenario)) passos = passosSobDominioSimples(passos);
    // 🌊 Vantagem entre elementos. Sem Domínio digitado, vale o da ficha de quem golpeou.
    if (!ehVerdadeiro) passos.push(...passosDaVantagemElemental({
        elemento: passos.convertido || elemento, nivelAtacante: nivelAtacante || nivelNaInteracao(atacante && atacante.ficha, elemento), fichaAlvo: fichaReducao, nomeAlvo: alvo.nome, cenario, emVolta: emVoltaNaMesa(fichaReducao, cenario),
    }), ...passosDaVantagemDeEnergia({ energias, fichaAlvo: fichaReducao, cenario, oculta: energiaOculta }));
    if (!ehVerdadeiro) passos.push(...passosDoCenario(cenario, { elemento, tiposDano, ajuste }));
    const atravessou = ehVerdadeiro ? '' : textoAtravessadas(passos, tiposDano);
    const reducaoDoVerdadeiro = atravessouOCorpo(passos) ? textoAtravessou(alvo.nome) : 'Dano Verdadeiro';
    const reduzido = aplicarReducoesSequenciais(valorBruto, passos);
    const valor = reduzido.final;

    const anulado = !!(disputa && disputa.ativa && valorBruto <= 0);
    const vida = getVidaDoAlvoExibida(alvo, fichaDoAlvo);
    // 🛡️ Escudos/Vida temporária do alvo-personagem absorvem antes da Vida (core/escudos.js): a prévia bate com o resultado real.
    const absorvidoEscudo = anulado ? 0 : absorverDano(fichaDoAlvo, valor).absorvido;
    const naBarra = paraBarra(valor - absorvidoEscudo, fatorVida);
    const vidaDepois = vida.atual === null ? null : Math.max(0, vida.atual - naBarra);

    return {
        valorDigitado, baseDano, valorBruto, disputa, nivelOverride, nivelAtacante,
        reduzido, valor, valorRaw: danoExibidoParaBruto(valor), anulado,
        verdadeiro: ehVerdadeiro, atravessou, atravessouOCorpo: atravessouOCorpo(passos),
        avisoEnergia: avisoDeEnergia(passos), // só para quem distingue as energias (core/vantagemEnergia.js)
        textoReducao: ehVerdadeiro ? ` (${reducaoDoVerdadeiro})` : (reduzido.detalhe.length > 0 || atravessou ? ` (${[descreverReducoes(reduzido), atravessou].filter(Boolean).join(' · ')})` : ''),
        textoDisputa: disputa && disputa.ativa ? descreverDisputa(disputa) : '',
        vidaAntes: vida.atual, vidaDepois, vidaMax: vida.max, absorvidoEscudo, naBarra, fatorVida,
    };
}
