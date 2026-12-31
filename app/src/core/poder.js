// ==========================================
// PODER ATUAL (SCOUTER) — Réplica pura do cálculo de "Poder Atual (c/ Formas)"
// exibido no Scouter (Ficha Def/Marcados.jsx), para reuso em qualquer painel
// que precise mostrar o mesmo número (ex: moldura de combate do Mapa).
// ==========================================
import { getBuffs, getEfetivoBase, getRawBase } from './attributes.js';
import { getRank } from './prestige.js';
import { resolverEfeitosEntidade } from './efeitos-resolver.js';
import { efeitosAtivosDoItem, efeitosPassivosDoItem, efeitosDaConfigAtiva } from './efeitosItem.js';
import { calcularFadigaAtual } from './fadiga.js';
import { getMultiplicadorBonusArma } from './classesMecanicas.js';
import { fatorAdaptacao } from './adaptacao.js';
import { chaveReliquiaEmUso } from './acessoArmaEspiritual.js';
import { efeitosDaEntropia } from './entropia.js';
import { efeitosDaArmaEspiritual } from './armaEspiritualEfeitos.js';
import { itemAnulado } from './anulacao.js';
import { viraPoderDireto, entradasDePoderDireto } from './multiplicadorComoPoder.js';

const minusculoAtr = (e) => String((e && e.atributo) || '').toLowerCase();
const ROTULOS_ALVO = { todos_status: 'Status', todas_energias: 'Energias', energiaesp: 'Energia Espiritual', geral: 'Geral', status: 'Status' };
const rotuloAlvo = (a) => ROTULOS_ALVO[a] || (a ? a.charAt(0).toUpperCase() + a.slice(1) : 'Status');
import { ehPropriedadeMultiplicador, passaQuandoMultiplicador, montarContextoDeCombate } from './efeitosCondicionais.js';
import { divisorIndividualDaFicha } from './singularidadeAcesso.js';

// Limites do fator composto dos ganhos permanentes (ficha.ganhosPermanentes.fatorPoder): evita overflow e zero.
export const FATOR_PODER_MAX = 1e12;
export const FATOR_PODER_MIN = 1e-6;

// Fator composto dos ganhos permanentes (default 1; inválido -> 1; limitado a [FATOR_PODER_MIN, FATOR_PODER_MAX]). Única cópia da regra.
export function fatorGanhoComposto(ficha) {
    const n = Number(ficha && ficha.ganhosPermanentes && ficha.ganhosPermanentes.fatorPoder);
    return Number.isFinite(n) && n > 0 ? Math.min(FATOR_PODER_MAX, Math.max(FATOR_PODER_MIN, n)) : 1;
}
const fatorGanhoCompostoDe = fatorGanhoComposto;

// ⚔️ Ganhos de COMBATE (ficha.ganhosCombate = {poderCalculado, fatorPoder}): mesmas regras dos permanentes, mas zeram no fim da luta (ver zerarGanhosCombate).
// Mesma regra de clamp do fator permanente; sem ganhosCombate = 1 (neutro).
export function fatorGanhoCombate(ficha) {
    const n = Number(ficha && ficha.ganhosCombate && ficha.ganhosCombate.fatorPoder);
    return Number.isFinite(n) && n > 0 ? Math.min(FATOR_PODER_MAX, Math.max(FATOR_PODER_MIN, n)) : 1;
}
// Total aditivo de combate (>= 0; inválido -> 0).
export function ganhoAditivoCombate(ficha) {
    const n = Number(ficha && ficha.ganhosCombate && ficha.ganhosCombate.poderCalculado);
    return Number.isFinite(n) && n > 0 ? n : 0;
}
// Fator total dos ganhos compostos (permanente x combate): o que multiplica totalDano. Cada parte conta uma vez.
export function fatorGanhoTotal(ficha) { return fatorGanhoComposto(ficha) * fatorGanhoCombate(ficha); }
// Zera os ganhos de combate NO RASCUNHO. Devolve true se havia algo a zerar (para o chamador saber se precisa gravar).
export function zerarGanhosCombate(ficha) {
    if (!ficha || !ficha.ganhosCombate || typeof ficha.ganhosCombate !== 'object') return false;
    const g = ficha.ganhosCombate;
    if (ganhoAditivoCombate(ficha) === 0 && fatorGanhoCombate(ficha) === 1 && g.poderCalculado === 0 && g.fatorPoder === 1) return false;
    g.poderCalculado = 0;
    g.fatorPoder = 1;
    return true;
}

const CATEGORIAS_VITAIS = ['vida', 'mana', 'aura', 'chakra', 'corpo'];
const STATUS_FISICOS = ['forca', 'destreza', 'inteligencia', 'sabedoria', 'energiaEsp', 'carisma', 'stamina', 'constituicao'];

function getEfetivoMFormas(ficha, k, ignorarPoderes = false) {
    const anchor = k === 'status' ? 'forca' : k;
    let s = ficha?.[anchor] || {};
    let b = getBuffs(ficha, anchor, true, false, ignorarPoderes) || {};
    let v = parseFloat(s.mFormas) || 1.0;
    if (!b._hasBuff || !b._hasBuff.mformas) return v;
    return (v === 1.0 ? 0 : v) + b.mformas;
}

function getBasePFor(ficha, k) {
    const mults = { vida: 1000000, mana: 10000000, aura: 10000000, chakra: 10000000, corpo: 10000000, status: 1000 };
    const div = parseFloat(ficha?.divisores?.[k]) || 1;
    if (k === 'status') {
        let m = 0;
        STATUS_FISICOS.forEach(s => { m += getRawBase(ficha, s); });
        return Math.floor(((m / 8) / mults.status) * div) || 0;
    }
    return Math.floor((getRawBase(ficha, k) / (mults[k] || 1)) * div) || 0;
}

// ⬆️ BASE "CONSUMIDA" PELAS ASCENSÕES MANUAIS (Ascensão Base / Nível > 1) — pedido do usuário:
// ao "resetar" o Prestígio de uma categoria (ex.: 134 -> 34) pra subir a Ascensão Base em 1, o
// Poder Calculado DESPENCAVA (~10x; em A2 com Prestígio 0 ia a ~20), porque a Base de cada
// categoria é gerada só a partir do Prestígio digitado (handleTabelaChange em Marcados.jsx:
// Prestígio x mult / divisor) e a Ascensão Base manual não repunha o valor dos 100 pontos
// convertidos. Um transbordo automático (Prestígio >= 100) nunca teve esse problema: a Base
// continuava lá. Aqui cada Ascensão Base acima de 1 vale exatamente 100 de Prestígio de Base em
// cada categoria (na MESMA escala de handleTabelaChange/getBasePFor), então "A1 + 134" e
// "A2 + 34" dão o mesmo Poder, e continuar ganhando Prestígio depois de ascender sempre soma.
// Entra SÓ na base do Poder Calculado — nunca em getMaximo/vitais (ver aviso em
// calcularFatorMultiplicadorForca abaixo).
// Status fica de fora: Ascender (core/prestigioDistribuicao.js > aplicarAscensao) só troca o
// Prestígio de Status exibido e NÃO tira dos atributos os pontos que o pool já deu — somar a Base
// equivalente aqui contaria esses 100 pontos duas vezes.
const MULTS_PRESTIGIO_BASE = { vida: 1000000, mana: 10000000, aura: 10000000, chakra: 10000000, corpo: 10000000 };

export function getBaseEquivalenteAscensao(ficha, k) {
    if (!ficha || !MULTS_PRESTIGIO_BASE[k]) return 0;
    const niveisManuais = Math.max(0, (parseInt(ficha.ascensaoBase) || 1) - 1);
    if (niveisManuais <= 0) return 0;
    const div = parseFloat(ficha?.divisores?.[k]) || 1;
    const valor = Math.floor(((niveisManuais * 100) / div) * MULTS_PRESTIGIO_BASE[k]);
    return Number.isFinite(valor) ? valor : 0;
}

function getPontosParaAscensao(ficha, key) {
    if (key === 'status') return parseFloat(ficha?.statusPrestigioAplicado) || 0;
    return getBasePFor(ficha, key);
}

function safeGetRank(prest, asc) {
    try {
        const r = getRank(prest, asc);
        if (r && typeof r === 'object') return { ...r };
        return { l: 'F', c: '#ffffff', a: isNaN(asc) ? 1 : asc };
    } catch (e) {
        return { l: 'F', c: '#ffffff', a: isNaN(asc) ? 1 : asc };
    }
}

function aplicarMultiplicadorForca(prestigioBase, ascensaoBase, multiplicadorForcaPrestigio, multiplicadorForcaAscensao) {
    const multP = parseFloat(multiplicadorForcaPrestigio) || 1;
    const multA = parseFloat(multiplicadorForcaAscensao) || 1;
    const ascensaoBaseEfetiva = (parseInt(ascensaoBase) || 1) * multA;
    const prestigioTotal = (prestigioBase || 0) * multP;
    const bonusAscensao = Math.floor(prestigioTotal / 100);
    const prestigioFinal = prestigioTotal % 100;
    const ascensaoFinal = ascensaoBaseEfetiva + bonusAscensao;
    const rankInfo = safeGetRank(prestigioFinal, ascensaoFinal);
    return { ...rankInfo, prestigioFinal, ascensaoFinal };
}

export function calcularAscensaoParaPoder(ficha) {
    if (!ficha) return 1;
    const ascensaoBase = parseInt(ficha.ascensaoBase) || 1;
    const multP = ficha.multiplicadorForcaPrestigio ?? 1;
    const multA = parseFloat(ficha.multiplicadorForcaAscensao) || 1;
    const ascensaoBaseEfetiva = ascensaoBase * multA;

    const bonusPorCategoria = [...CATEGORIAS_VITAIS, 'status'].map(k => {
        const displayP = getPontosParaAscensao(ficha, k);
        let mF = getEfetivoMFormas(ficha, k, true);
        let multForma = mF >= 10 ? (mF / 10) : (mF > 1 ? mF : 1);
        let pAtual = Math.floor(displayP * multForma);
        const rankInfo = aplicarMultiplicadorForca(pAtual, ascensaoBase, multP, multA);
        return Math.max(0, (rankInfo.ascensaoFinal || 0) - ascensaoBaseEfetiva);
    });
    // 🔥 CORREÇÃO (1): antes usava Math.min(...) — a Ascensão geral (e portanto o Poder Calculado)
    // ficava travada na categoria MAIS FRACA das 6, então multiplicadorForcaPrestigio só tinha
    // efeito em Poder se TODAS as 6 categorias (vida/mana/aura/chakra/corpo/status) subissem de
    // nível juntas. Trocado pela MÉDIA das 6 categorias: agora qualquer categoria que suba de
    // nível — sozinha ou não — contribui pro ganho geral, sem depender das outras acompanharem no
    // mesmo instante. Isso alinha o comportamento de multiplicadorForcaPrestigio com o de
    // multiplicadorForcaAscensao, que já nunca fica travado por nenhuma categoria específica.
    //
    // 🔥 CORREÇÃO (2): a média NÃO é mais arredondada pra baixo aqui. Cada bônus por categoria já
    // vem de Math.floor(prestigioTotal/100) (um "nível" só conta quando realmente completo) — soma
    // e faz média disso, e ARREDONDAR ESSA MÉDIA de novo (double floor) fazia o Prestígio
    // multiplicado pelo multiplicadorForcaPrestigio precisar acumular o bastante pra mover a média
    // em pelo menos 1 nível INTEIRO antes do Poder Calculado sequer se mexer — pra um personagem
    // com Prestígio/Ascensão baixos, um multiplicador bem maior podia não mudar o Poder em NADA.
    // Mantendo a média fracionária (sem floor), qualquer aumento real de Prestígio×Multiplicador já
    // reflete proporcionalmente no Poder Calculado, sem precisar completar um nível inteiro
    // primeiro — só o indicador "Ascensão Geral Efetiva" (exibido pro jogador como Rank/Nível,
    // Marcados.jsx) continua arredondado pra baixo, porque ali faz sentido ser um número inteiro de
    // Ascensão.
    const nivelMedio = bonusPorCategoria.reduce((a, b) => a + b, 0) / bonusPorCategoria.length;
    const geral = (ascensaoBase + nivelMedio) * multA;
    return isNaN(geral) ? ascensaoBase : geral;
}

// ⚖️ Os "Multiplicadores de Dano" não multiplicam mais o dano (core/engine.js > calcularDano):
// TODA a lógica deles vale só aqui, no Poder Calculado — que por sua vez decide o dano pela
// Disputa de Poder (core/disputaPoder.js). Por isso entram aqui também os que antes só iam pro
// dano: mFormas/mPotencial manuais da aba Dano, efeitos de DANO das Passivas e o bônus "Mult
// Dano" de itens/magias equipados. Os efeitos do Grimório (ficha.poderes) continuam de fora de
// propósito (só PODER (Direto) mexe no Poder, ver getPoderDiretoMultiplier).
// Usada também pelo Scouter (Ficha Def/Marcados.jsx), pra os dois nunca divergirem.
export function getGlobalMultipliers(ficha) {
    try {
        if (!ficha) return { finalB: 1, finalG: 1, finalF: 1, finalA: 1, finalP: 1, finalUni: 1, fatorGanhoComposto: 1, fatorGanhoCombate: 1, fatorGanhoTotal: 1, totalDano: 1 };

        let grupos = { MBASE: {}, MGERAL: {}, MFORMAS: {}, MABS: {} };
        let unicos = [];
        // Só para exibir de onde vem cada Mult Único (Ajustes, pág. VII); o produto continua sendo de `unicos`.
        const fontesUnico = [];
        const addUnico = (n, nome) => { unicos.push(n); fontesUnico.push({ nome, valor: n }); };

        const addManual = (val, type, sourceName) => {
            let v = parseFloat(val);
            if (!isNaN(v) && v > 0 && v !== 1) {
                grupos[type][sourceName] = (grupos[type][sourceName] || 0) + v;
            }
        };

        let d = ficha?.dano || {};
        addManual(d.mBase, 'MBASE', 'Ficha_Manual');
        addManual(d.mGeral, 'MGERAL', 'Ficha_Manual');
        // mFormas manual entra como os eixos do mesmo grupo (valor - 1): 2 = x2, igual era no dano.
        const mFormasManual = parseFloat(d.mFormas);
        if (!isNaN(mFormasManual) && mFormasManual > 1) grupos.MFORMAS.Ficha_Manual = mFormasManual - 1;
        addManual(d.mAbsoluto, 'MABS', 'Ficha_Manual');
        if (d.mUnico) {
            String(d.mUnico).split(',').forEach(v => {
                let n = parseFloat(v.trim());
                if (!isNaN(n) && n > 0) addUnico(n, 'Ficha_Manual');
            });
        }
        const potencial = parseFloat(d.mPotencial);
        const finalP = (!isNaN(potencial) && potencial > 0) ? potencial : 1;

        // "Mult Dano" de itens equipados e magias equipadas (bonusTipo) — multiplicativo, como era no dano.
        (ficha.inventario || []).forEach(item => {
            if (!item || !item.equipado || item.bonusTipo !== 'mult_dano') return;
            const v = parseFloat(item.bonusValor);
            // 🛡️ Saber/Lancer/Archer: o "Mult Poder" da arma do tipo da classe vale o DOBRO (10x vira 20x).
            if (!isNaN(v) && v > 0) addUnico(v * getMultiplicadorBonusArma(ficha, item), `Item: ${item.nome || 'sem nome'}`);
        });
        (ficha.ataquesElementais || []).forEach(atk => {
            if (!atk || !atk.equipado || atk.bonusTipo !== 'mult_dano') return;
            const v = parseFloat(atk.bonusValor);
            if (!isNaN(v) && v > 0) addUnico(v, `Técnica: ${atk.nome || 'sem nome'}`);
        });

        ['vida', 'mana', 'aura', 'chakra', 'corpo', 'status'].forEach(k => {
            const mF = getEfetivoMFormas(ficha, k, true);
            if (!isNaN(mF) && mF > 1) {
                grupos.MFORMAS[`Eixo_${k}`] = (grupos.MFORMAS[`Eixo_${k}`] || 0) + (mF - 1);
            }
        });

        let b = getBuffs(ficha, 'dano', false, false, true) || {};
        if (b._hasBuff) {
            // Usa _hasBuff (não addManual, que pula o valor 1): um buff somando exatamente +1 é real,
            // e o 1.0 "neutro" que getBuffs devolve sem buff já fica de fora pela flag.
            const addBuff = (tem, val, tipo) => { const v = parseFloat(val); if (tem && !isNaN(v) && v > 0) grupos[tipo].Buff_Sistema = (grupos[tipo].Buff_Sistema || 0) + v; };
            addBuff(b._hasBuff.mbase, b.mbase, 'MBASE');
            addBuff(b._hasBuff.mgeral, b.mgeral, 'MGERAL');
            addBuff(b._hasBuff.mabs, b.mabs, 'MABS');
            if (b.munico && Array.isArray(b.munico)) {
                b.munico.forEach(n => { if (!isNaN(n) && n > 0) addUnico(n, 'Buff_Sistema'); });
            }
        }

        const scanCategory = (cat, flagAtivo = 'ativo', camposTexto = ['efeitos', 'desc']) => {
            if (!ficha[cat]) return;
            Object.values(ficha[cat]).forEach(item => {
                if (item && item[flagAtivo] && !item.deletado) {
                    const nomeSkill = String(item.nome || 'Desconhecido').trim().toUpperCase();
                    const processText = (txt) => {
                        if (!txt) return;
                        const regex = /(MBASE|MGERAL|MFORMAS|MABS|MUNICO)\s*:\s*\+?\s*(-?\d+(?:[.,]\d+)?)/gi;
                        let match;
                        while ((match = regex.exec(txt)) !== null) {
                            const tipo = match[1].toUpperCase();
                            const val = parseFloat(match[2].replace(',', '.'));
                            if (isNaN(val)) continue;

                            if (tipo === 'MUNICO') {
                                if (val > 0) addUnico(val, nomeSkill);
                            } else if (grupos[tipo]) {
                                grupos[tipo][nomeSkill] = (grupos[tipo][nomeSkill] || 0) + val;
                            }
                        }
                    };
                    camposTexto.forEach(campo => processText(item[campo]));
                }
            });
        };
        ['passivas', 'habilidades', 'transformacoes', 'magias', 'relicarios', 'itens'].forEach(cat => scanCategory(cat));
        scanCategory('ataquesElementais', 'equipado', ['descricao', 'efeitos', 'desc']);

        // 🔮 Relicário — Passivas/Runas POR ESTADO da Arma Espiritual (Base, Forma Verdadeira,
        // Fantasma Nobre; ver Ficha Def/RelicarioPanel.jsx, Capítulo 2): só contam enquanto a Arma
        // Espiritual estiver EQUIPADA (arma.equipada !== false -- campo ausente em fichas antigas
        // conta como equipada, pra nunca mudar o comportamento de quem já tinha a arma valendo antes
        // desta trava existir; ver botão "Equipar/Desequipar" no Altar da Relíquia, Capítulo 1). Os
        // três estados são EXCLUDENTES (pedido do usuário): só as Passivas/Runas do estado ATIVO
        // (armaEsp.estadoAtivo) contam -- ativar a Forma Verdadeira desliga as do Base, ativar o
        // Fantasma Nobre desliga as de Base e Verdadeira. Se o acesso ao estado selecionado for
        // revogado pelo Mestre depois (acessoVerdadeira/acessoFantasma), o cálculo cai um nível
        // sozinho em vez de continuar contando um estado sem acesso. Enquanto equipada, sempre
        // "ativas" (documentam a arma permanente da entidade, sem toggle "ativo" próprio por item
        // como Poderes/Itens têm) — mesma convenção de tags MBASE/MGERAL/MFORMAS/MABS/MUNICO já usada
        // em Poderes/Habilidades/Transformações/Magias/Itens, lida do campo "texto" de cada item.
        // Réplica exata do mesmo bloco em Ficha Def/Marcados.jsx > getGlobalMultipliers, pra este
        // cálculo (reaproveitado pelo Mapa etc.) nunca divergir do que o Scouter mostra.
        // ⚜️ Vale a relíquia EM USO: Arma Espiritual ou Fantasma Nobre (core/acessoArmaEspiritual.js, uma por vez).
        const chaveRel = chaveReliquiaEmUso(ficha);
        const armaEsp = ficha[chaveRel] || {};
        if (chaveRel === 'fantasmaNobre' ? armaEsp.equipada === true : armaEsp.equipada !== false) {
            const acessoVerdadeira = armaEsp.acessoVerdadeira !== false;
            const acessoFantasma = !!armaEsp.acessoFantasma;
            let estadoEfetivo = armaEsp.estadoAtivo || 'base';
            if (estadoEfetivo === 'fantasma' && !acessoFantasma) estadoEfetivo = 'verdadeira';
            if (estadoEfetivo === 'verdadeira' && !acessoVerdadeira) estadoEfetivo = 'base';

            const CAMPOS_POR_ESTADO = {
                base: [['passivas', 'Passiva da Relíquia'], ['runas', 'Runa']],
                verdadeira: [['passivasVerdadeira', 'Passiva da Forma Verdadeira'], ['runasVerdadeira', 'Runa da Forma Verdadeira']],
                fantasma: [['passivasFantasma', 'Passiva do Fantasma Nobre'], ['runasFantasma', 'Runa do Fantasma Nobre']]
            };
            (CAMPOS_POR_ESTADO[estadoEfetivo] || CAMPOS_POR_ESTADO.base).forEach(([campo, rotulo]) => {
                (armaEsp[campo] || []).forEach((item, i) => {
                    if (!item || !item.texto) return;
                    const nomeItem = `${rotulo} #${i + 1}`.toUpperCase();
                    const regex = /(MBASE|MGERAL|MFORMAS|MABS|MUNICO)\s*:\s*\+?\s*(-?\d+(?:[.,]\d+)?)/gi;
                    let match;
                    while ((match = regex.exec(item.texto)) !== null) {
                        const tipo = match[1].toUpperCase();
                        const val = parseFloat(match[2].replace(',', '.'));
                        if (isNaN(val)) continue;
                        if (tipo === 'MUNICO') { if (val > 0) addUnico(val, nomeItem); }
                        else if (grupos[tipo]) grupos[tipo][nomeItem] = (grupos[tipo][nomeItem] || 0) + val;
                    }
                });
            });
        }

        // 🏆 Ganho permanente (gatilho `ganhoPermanente`): total acumulado na ficha, soma ADITIVA no MGERAL (1 + Σ) como as outras fontes.
        const ganhoPerm = Number(ficha.ganhosPermanentes && ficha.ganhosPermanentes.poderCalculado);
        if (Number.isFinite(ganhoPerm) && ganhoPerm > 0) grupos.MGERAL.Ganho_Permanente = (grupos.MGERAL.Ganho_Permanente || 0) + ganhoPerm;

        // ⚔️ Ganho de COMBATE (gatilho com duracao 'combate'): mesmo grupo MGERAL, fonte própria; zera no fim da luta.
        const ganhoCombate = ganhoAditivoCombate(ficha);
        if (ganhoCombate > 0) grupos.MGERAL.Ganho_Combate = (grupos.MGERAL.Ganho_Combate || 0) + ganhoCombate;

        // 🏆 Fator COMPOSTO dos ganhos permanentes em % com modo "multiplicar" (ficha.ganhosPermanentes.fatorPoder, default 1).
        // Entra como fator multiplicativo extra DENTRO de totalDano (junto de B*G*A*P): assim afeta o Poder e o dano exatamente
        // como o ganho aditivo (que também vive em totalDano via MGERAL), e nunca é diluído pelos grupos aditivos.
        // Única cópia da regra: fatorGanhoComposto(ficha) (exportada acima); Marcados.jsx e calcularPoderAtual consomem glob.totalDano.
        const fatorGanhoComposto = fatorGanhoCompostoDe(ficha);
        const fatorCombate = fatorGanhoCombate(ficha); // ⚔️ de combate; totalDano usa permanente x combate (cada um uma só vez)

        const calcTotal = (tipo) => {
            let soma = 0;
            Object.values(grupos[tipo]).forEach(v => { soma += v; });
            return 1 + soma;
        };

        let finalB = calcTotal('MBASE');
        let finalG = calcTotal('MGERAL');
        let finalF = calcTotal('MFORMAS');
        let finalA = calcTotal('MABS');

        let finalUni = 1.0;
        unicos.forEach(n => { finalUni *= n; });

        // 🔥 finalUni (mUnico) fica DE FORA de totalDano de propósito — é aplicado
        // separadamente em calcularPoderAtual, no MESMO estágio (pós-injeção de
        // Ascensão) que multiplicadorPoderDireto e multiplicadorAdaptacao.
        // Ver o mesmo comentário/motivo em Ficha Def/Marcados.jsx > poderGlobal.
        return { finalB, finalG, finalF, finalA, finalP, finalUni, fatorGanhoComposto, fatorGanhoCombate: fatorCombate, fatorGanhoTotal: fatorGanhoComposto * fatorCombate, totalDano: finalB * finalG * finalA * finalP * fatorGanhoComposto * fatorCombate,
            // Só exibição: as parcelas de cada grupo aditivo (total = 1 + Σ) e de cada Mult Único (total = produto).
            fontes: { MBASE: { ...grupos.MBASE }, MGERAL: { ...grupos.MGERAL }, MFORMAS: { ...grupos.MFORMAS }, MABS: { ...grupos.MABS } }, fontesUnico };
    } catch (e) {
        return { finalB: 1, finalG: 1, finalF: 1, finalA: 1, finalP: 1, finalUni: 1, totalDano: 1, fatorGanhoComposto: 1, fatorGanhoCombate: 1, fatorGanhoTotal: 1 };
    }
}

// Multiplicador do "PODER (Direto)": Poderes (com a Config da Forma ativa), Pactos sincronizados e
// Itens equipados (ativos só com o toggle ligado, passivos sempre, e a Forma/Config ativa do item).
// Única cópia: Ficha Def/Marcados.jsx importa esta.
// O valor é o próprio multiplicador, como nos Status: 50 = ×50, e dois do mesmo grupo se somam (50 e 10 = ×60). Abaixo de 1 é bônus sobre o que já
// há (0,5 = +50%, ×1,5); `bonus` = já era assim antes de crescer por Estágio/contador (core/estagios.js). Os grupos se multiplicam entre si.
// `fontes` (opcional, só exibição): recebe { nome, propriedade, valor } de cada efeito que entrou. Não muda o número.
export function getPoderDiretoMultiplier(ficha, fontes = null) {
    if (!ficha) return 1;
    try {
        const grupos = { mbase: { fator: 0, bonus: 0 }, mgeral: { fator: 0, bonus: 0 }, mformas: { fator: 0, bonus: 0 }, mabs: { fator: 0, bonus: 0 } };
        let unicos = [];
        // Multiplicador com "quando": o contexto de combate (sem alvo) só é montado se aparecer um.
        let contextoMult = null;

        const processar = (efeitos, nome = '') => {
            if (!efeitos) return;
            efeitos.forEach(e => {
                if (!e || (e.atributo || '').toLowerCase() !== 'poder_direto') return;
                const prop = (e.propriedade || '').toLowerCase();
                if (e.quando && ehPropriedadeMultiplicador(prop)) {
                    if (!contextoMult) contextoMult = montarContextoDeCombate(ficha);
                    if (!passaQuandoMultiplicador(e, contextoMult)) return;
                }
                const val = parseFloat(e.valor);
                if (isNaN(val)) return;
                if (prop === 'munico') { if (val > 0) { unicos.push(val); if (fontes) fontes.push({ nome, propriedade: prop, valor: val }); } }
                else if (grupos.hasOwnProperty(prop)) { grupos[prop][val < 1 || e.bonus ? 'bonus' : 'fator'] += val; if (fontes) fontes.push({ nome, propriedade: prop, valor: val }); }
            });
        };
        const somarEntrada = (prop, val, bonus) => {
            if (prop === 'munico') unicos.push(val);
            else if (grupos.hasOwnProperty(prop)) grupos[prop][bonus ? 'bonus' : 'fator'] += val;
        };

        // ⚡ Poderes do Grimório: o Poder direto e os multiplicadores de Status/Vida/Energia/Dano (que viram Poder direto do
        // mesmo tipo) entram juntos, e em cada Poder fica só o maior de cada tipo (core/multiplicadorComoPoder.js).
        (ficha.poderes || []).forEach(p => {
            // 🚫 Poder anulado (core/anulacao.js): nada dele conta até o próximo turno do portador, igual ao getBuffs.
            if (!p || itemAnulado(ficha, 'poderes', p.id)) return;
            const resolved = resolverEfeitosEntidade(p, ficha);
            const nome = `Poder: ${p.nome || 'sem nome'}`;
            const cfg = efeitosDaConfigAtiva(p);
            const todos = [
                ...(p.ativa && Array.isArray(resolved.efeitos) ? resolved.efeitos : []),
                ...(Array.isArray(resolved.efeitosPassivos) ? resolved.efeitosPassivos : []),
                ...(cfg && Array.isArray(cfg.efeitos) ? cfg.efeitos : []),
                ...(cfg && Array.isArray(cfg.efeitosPassivos) ? cfg.efeitosPassivos : []),
            ].filter(e => {
                if (!e || !(minusculoAtr(e) === 'poder_direto' || viraPoderDireto(e))) return false;
                if (!e.quando || !ehPropriedadeMultiplicador((e.propriedade || '').toLowerCase())) return true;
                if (!contextoMult) contextoMult = montarContextoDeCombate(ficha);
                return passaQuandoMultiplicador(e, contextoMult);
            });
            entradasDePoderDireto(todos).forEach(x => {
                somarEntrada(x.propriedade, x.valor, x.bonus);
                if (fontes) fontes.push({ nome: x.convertido ? `${nome} (${rotuloAlvo(x.atributo)} → Poder)` : nome, propriedade: x.propriedade, valor: x.valor });
            });
        });

        // 🔥 Pactos/Entidades Seladas (ficha.seresSelados) também podem carregar um
        // efeito "poder_direto" — só conta enquanto o Pacto estiver Sincronizado
        // (ser.ativo), igual a todo o resto dos buffs dele (ver core/attributes.js).
        (ficha.seresSelados || []).forEach(ser => {
            if (!ser || !ser.ativo) return;
            const resolved = resolverEfeitosEntidade(ser, ficha);
            const nome = `Pacto: ${ser.nome || 'sem nome'}`;
            processar(resolved.efeitos, nome);
            processar(resolved.efeitosPassivos, nome);
            const cfg = efeitosDaConfigAtiva(ser);
            if (cfg) { processar(cfg.efeitos, nome); processar(cfg.efeitosPassivos, nome); }
        });

        // 🌀 Entropia da Entidade (core/entropia.js): as ativas com efeito de Poder Direto.
        processar(efeitosDaEntropia(ficha), 'Entropia');

        // ⚔️ Relíquia em uso (Arma Espiritual ou Fantasma Nobre): o Poder direto dos Buffs do estado em vigor
        // (core/armaEspiritualEfeitos.js; ex.: a Runa de Multiplicação da EA, x10 Base, x20 Verdadeira, x40 Fantasma).
        const efeitosReliquia = efeitosDaArmaEspiritual(ficha);
        processar(efeitosReliquia, `Relíquia: ${(efeitosReliquia[0] && efeitosReliquia[0].nome) || 'em uso'}`);

        // 🎒 Itens equipados: mesma regra do getBuffs (core/attributes.js).
        (ficha.inventario || []).forEach(item => {
            if (!item || !item.equipado) return;
            const forma = item.formaAtivaId && Array.isArray(item.formas) ? item.formas.find(f => f && f.id === item.formaAtivaId) : null;
            const nome = `Item: ${item.nome || 'sem nome'}`;
            if (!(forma && forma.acumulaFormaBase === false)) {
                processar(efeitosAtivosDoItem(item), nome);
                processar(efeitosPassivosDoItem(item), nome);
            }
            if (forma) {
                const cfg = efeitosDaConfigAtiva(item);
                if (cfg) { processar(cfg.efeitos, nome); processar(cfg.efeitosPassivos, nome); }
                else { processar(forma.efeitos, nome); processar(forma.efeitosPassivos, nome); }
            }
        });

        let finalUni = 1.0;
        unicos.forEach(n => { finalUni *= n; });

        const doGrupo = (g) => (g.fator || 1) + g.bonus;
        return doGrupo(grupos.mbase) * doGrupo(grupos.mgeral) * doGrupo(grupos.mformas) * doGrupo(grupos.mabs) * finalUni;
    } catch (e) {
        return 1;
    }
}

// 🔥 "MULTIPLICADOR DE FORÇA" POR VITAL — réplica exata de calcularFatorCategoria em
// Ficha Def/Marcados.jsx (o mesmo bônus de Ascensão/Prestígio-overflow individual de cada
// vida/mana/aura/chakra/corpo, incluindo o próprio mFormas daquele vital). A Ficha usa isso como
// o "fator" de LinhaVital, escalando o teto de cada vital ANTES de decidir escala/nº de barras —
// mas nenhum outro lugar do app aplicava esse fator (a moldura de combate do Mapa, o Mestre, o
// Diário de NPC), causando o MESMO personagem mostrar um Máximo de Vida diferente na Ficha e no
// Mapa. Exportado aqui pra qualquer tela reaproveitar o MESMO cálculo em vez de divergir.
//
// ⚠️ SÓ DE EXIBIÇÃO — nunca fold isto em core/vitals.js > getMaximo/getVitalMax (usados por
// regeneração de turno, clamps de dano/cura, drenos de energia etc. em QUALQUER personagem). Uma
// tentativa anterior de embutir esse fator ali quebrou o conjunto de testes de core/vitals.js
// inteiro (valores esperados fixos como base:100000000 dobravam de tamanho) — o teto REAL usado
// pra jogo (quanto cura, quanto pode drenar) continua vindo só de getMaximo/getVitalMax; este
// fator só multiplica o NÚMERO MOSTRADO NA TELA, do mesmo jeito que a Ficha já fazia.
export function calcularFatorMultiplicadorForca(ficha, key) {
    if (!ficha) return 1;
    const ascensaoBase = parseInt(ficha.ascensaoBase) || 1;
    const multP = ficha.multiplicadorForcaPrestigio ?? 1;
    const multA = parseFloat(ficha.multiplicadorForcaAscensao) || 1;
    const ascensaoBaseEfetiva = ascensaoBase * multA;

    const displayP = getPontosParaAscensao(ficha, key);
    const mF = getEfetivoMFormas(ficha, key);
    const multForma = mF >= 10 ? (mF / 10) : (mF > 1 ? mF : 1);
    const pAtual = Math.floor(displayP * multForma);

    const rankInfo = aplicarMultiplicadorForca(pAtual, ascensaoBase, multP, multA);
    const geral = rankInfo.ascensaoFinal || ascensaoBaseEfetiva;
    const fator = geral / (ascensaoBase || 1);
    return isNaN(fator) ? 1 : fator;
}

export function getTemaScouter(supressao, limite = 1) {
    if (supressao >= 100) return { cor: '#ffcc00', glow: '#ff8800', nome: 'Poder Máximo (Liberto)', pulse: '0.8s' };
    if (supressao >= 50) return { cor: '#00e5ff', glow: '#0088ff', nome: 'Supressão Leve (Restrito)', pulse: '1.5s' };
    if (supressao >= 10) return { cor: '#b142ff', glow: '#6a00ff', nome: 'Ocultação Profunda', pulse: '3s' };
    if (supressao > limite) return { cor: '#00ff66', glow: '#00aa44', nome: 'Furtividade Extrema', pulse: '5s' };
    return { cor: '#ff003c', glow: '#880000', nome: 'Anulação no Limite', pulse: '8s' };
}

// ==========================================
// ⚖️ CURVA DO PODER CALCULADO — compartilhada com Ficha Def/Marcados.jsx > poderGlobal.
// Pedido do usuário (opção "E" + base 1,1): o Poder estava alto demais. Nenhum termo saiu, só o peso:
//   1) Valores brutos amortecidos: poderBase^0,9 (quanto maior o bruto, mais ele é amortecido).
//   2) Base da Ascensão: 2 -> 1.5 -> 1.25 -> 1.1 (pedidos sucessivos do usuário).
//   3) "Injeção de Ascensão" suave: Poder × (1 + Ascensão). Antes era + Ascensão × 10^(dígitos),
//      que multiplicava por ~10-20x e dava saltos de 10x sempre que o Poder ganhava um dígito.
// Ascender continua nunca diminuindo o Poder, e A4+5 segue acima de A3+95.
// ==========================================
export const EXPOENTE_PODER_BRUTO = 0.9;
export const BASE_ASCENSAO_PODER = 1.1;

export function amortecerPoderBruto(poderBase) {
    return poderBase > 0 ? Math.pow(poderBase, EXPOENTE_PODER_BRUTO) : poderBase;
}

export function getMultiplicadorAscensaoPoder(ascensao) {
    return Math.pow(BASE_ASCENSAO_PODER, Math.min(1000, Math.max(0, Number(ascensao) || 0)));
}

// 🔽 Escala final do Poder Calculado exibido: pedido do usuário (depois da opção "E") foi dividir
// os Poderes Calculados por 1000, e depois mais 100x (total 100.000). Entra no fim, depois de Supressão/Fadiga/Divisor, então é uma
// divisão uniforme que preserva todas as proporções. O "V" (vitalidadeGlobal) continua contado
// sobre o valor antes desta escala, pra não mudar de nível junto.
export const ESCALA_PODER_CALCULADO = 100000;

export function aplicarEscalaPoderCalculado(power) {
    const v = power / ESCALA_PODER_CALCULADO;
    return Number.isFinite(v) ? Math.floor(v) : (Number.isNaN(v) ? 0 : Math.floor(Math.sign(v) * 1e308));
}

export function injetarAscensaoNoPoder(poderMultiplicado, ascensao) {
    const asc = Number(ascensao) || 0;
    if (poderMultiplicado > 0) return poderMultiplicado * (1 + Math.max(0, asc));
    return (asc * 10) + poderMultiplicado;
}

// Réplica exata do useMemo de `poderGlobal` em Ficha Def/Marcados.jsx.
export function calcularPoderAtual(ficha, divisorPoderMesa) {
    if (!ficha) return { poderGlobal: 0, poderExato: 0, vitalidadeGlobal: 0, supressao: 100, limiteSupressao: 1, temaScouter: getTemaScouter(100, 1) };

    let sup = parseFloat(ficha.supressaoPoder);
    if (isNaN(sup)) sup = 100;
    let lim = parseFloat(ficha.limiteSupressao);
    if (isNaN(lim)) lim = 1;
    if (sup < lim) sup = lim;

    const tema = getTemaScouter(sup, lim);

    const calcPoderBase = () => {
        const efetivo = (k) => {
            const buffsCache = getBuffs(ficha, k, false, false, true);
            const v = getEfetivoBase(ficha, k, false, buffsCache) + getBaseEquivalenteAscensao(ficha, k);
            return isNaN(v) ? 0 : v;
        };
        let somaStatus = 0;
        STATUS_FISICOS.forEach(s => { somaStatus += efetivo(s); });
        const statusEfetivo = somaStatus / 8 + getBaseEquivalenteAscensao(ficha, 'status');
        return ((efetivo('vida') * 10) + efetivo('chakra') + efetivo('mana') + efetivo('corpo') + efetivo('aura') + (statusEfetivo * 100)) / 6;
    };

    const poderBase = calcPoderBase();
    const glob = getGlobalMultipliers(ficha);

    const ascensaoSegura = Number(calcularAscensaoParaPoder(ficha)) || 0;
    const multiplicadorAscensao = getMultiplicadorAscensaoPoder(ascensaoSegura);

    const SATURACAO_SEGURA = 1e308;
    const clampFinito = (v) => Number.isFinite(v) ? v : (Number.isNaN(v) ? 0 : Math.sign(v) * SATURACAO_SEGURA);

    let poderMultiplicado = amortecerPoderBruto(poderBase) * multiplicadorAscensao * glob.finalF * glob.totalDano;
    poderMultiplicado = clampFinito(poderMultiplicado);

    let poderComAscensao = clampFinito(injetarAscensaoNoPoder(poderMultiplicado, ascensaoSegura));

    // 🔥 TODO mUnico se junta aqui, no mesmo estágio (pós-injeção de Ascensão) —
    // ver o mesmo comentário/motivo em Ficha Def/Marcados.jsx > poderGlobal.
    const multiplicadorPoderDireto = clampFinito(getPoderDiretoMultiplier(ficha));
    // 🧬 Adaptação (core/adaptacao.js): fator de combate F, composto turno a turno; zera no fim da luta (vira ganho permanente).
    const multiplicadorAdaptacao = clampFinito(fatorAdaptacao(ficha));
    const multiplicadorMunicoTotal = clampFinito(glob.finalUni) * multiplicadorPoderDireto * multiplicadorAdaptacao;
    poderComAscensao = clampFinito(poderComAscensao * multiplicadorMunicoTotal);

    let power = poderComAscensao * (sup / 100);
    power = clampFinito(power);

    // 😮‍💨 Fadiga de Combate — calcularFadigaAtual (core/fadiga.js) é a única fonte de verdade
    // pra este número, compartilhada com Ficha Def/Marcados.jsx, pra o Poder exibido no Mapa
    // nunca divergir do Poder exibido na Ficha.
    const fadigaAtual = calcularFadigaAtual(ficha);
    power = power * (1 - fadigaAtual / 100);
    power = clampFinito(power);

    // 🌌 A Singularidade com redução automática: o divisor segue o acesso (core/singularidadeAcesso.js); sem ela, o de sempre.
    const divisorIndividual = divisorIndividualDaFicha(ficha, divisorPoderMesa);
    const divisorMesaSeguro = parseFloat(divisorPoderMesa);
    const divisorEfetivo = (!isNaN(divisorIndividual) && divisorIndividual > 0)
        ? divisorIndividual
        : ((!isNaN(divisorMesaSeguro) && divisorMesaSeguro > 0) ? divisorMesaSeguro : 1);
    power = power / divisorEfetivo;
    power = clampFinito(power);

    let strVal = String(Math.floor(power));
    let digitos = strVal.length;
    if (strVal.includes('e')) {
        let parts = strVal.split('e');
        let exponent = parseInt(parts[1].replace('+', ''));
        if (!isNaN(exponent)) digitos = exponent + 1;
    }
    // poderExato: o mesmo número do Scouter sem o arredondamento — usado pela Disputa de Poder
    // (core/disputaPoder.js), pra um Poder exibido "0" ainda comparar com o valor real.
    const poderExato = clampFinito(power / ESCALA_PODER_CALCULADO);
    return { poderGlobal: aplicarEscalaPoderCalculado(power), poderExato, poderBase, vitalidadeGlobal: Math.max(0, digitos - 8), supressao: sup, limiteSupressao: lim, temaScouter: tema };
}
