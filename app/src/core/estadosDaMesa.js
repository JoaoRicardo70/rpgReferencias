// ==========================================
// 🧪 CONDIÇÕES DA MESA — estados criados pelo Mestre no Compêndio (compendioOverrides.condicoes), com mecânica opcional. Ficam num
// catálogo em memória (services/estadosDaMesa.js o mantém em dia), para que as contas puras de condicoes.js/estadosNovos.js as leiam
// como qualquer outro estado: elas entram nos seletores de golpe, gatilho e condição, somam até 6 cargas e aceitam duração.
//
// mecanica (tudo opcional; ausente = só um marcador):
//   danoAtingido 'NdM'  dano extra POR CARGA sempre que o portador é atingido por um golpe, de quem for
//   danoTurno 'NdM'     dano POR CARGA no começo do turno do portador
//   desvAtaque / desvTestes (1 a 3), vantContra (1 a 2)  fixos, não dependem das cargas
//   evasiva / resistencia / mov / cura  % perdida POR CARGA
//   contaComo           lento | imobilizado | incapacitado | vulneravel
//   golpeFraco          % de Poder perdida POR CARGA nos golpes do portador; golpeFracoEnergia (mana | aura | chakra | corpo) limita aos que gastam essa energia
//   custoMais           % a mais POR CARGA em tudo que o portador gasta de energia; custoMaisEnergia limita a uma (ausente = todas)
//   perdeTurno          perde Ação, Ação Bônus e Reação
//   perdeCargaComDano   cada dano sofrido tira 1 carga (como quem dorme e acorda)
// Este módulo só importa danoDados.js (que não importa nada): estadosNovos.js importa daqui.
// ==========================================
import { lerDadoDeDano, formatarDadoDeDano } from './danoDados.js';

export const CONTA_COMO = ['lento', 'imobilizado', 'incapacitado', 'vulneravel'];
export const PERCENTUAIS_DA_CONDICAO = ['evasiva', 'resistencia', 'mov', 'cura'];
export const ENERGIAS_DO_GOLPE_FRACO = ['mana', 'aura', 'chakra', 'corpo'];
export const LIMITE_CUSTO_MAIS = 500;
const LIMITES = { desvAtaque: 3, desvTestes: 3, vantContra: 2 };

// Ids que o Compêndio dá às condições criadas pelo Mestre. Um id assim vale mesmo antes de o catálogo chegar do servidor.
const RE_ID = /^(cond|custom)_[a-z0-9_]{1,40}$/i;
export const ehIdDaMesa = (id) => typeof id === 'string' && RE_ID.test(id);

const inteiro = (v, max) => { const n = Math.floor(Number(v)); return Number.isFinite(n) && n > 0 ? Math.min(max, n) : 0; };
const texto = (v, max) => String(v ?? '').replace(/[<>]/g, '').trim().slice(0, max);

// Só o que é válido, na forma gravada ({} = marcador sem efeito).
export function normalizarMecanica(bruto) {
    const m = bruto && typeof bruto === 'object' ? bruto : {};
    const saida = {};
    ['danoAtingido', 'danoTurno'].forEach((k) => { const d = lerDadoDeDano(m[k]); if (d) saida[k] = formatarDadoDeDano(d); });
    Object.keys(LIMITES).forEach((k) => { const n = inteiro(m[k], LIMITES[k]); if (n) saida[k] = n; });
    PERCENTUAIS_DA_CONDICAO.forEach((k) => { const n = inteiro(m[k], 100); if (n) saida[k] = n; });
    const fraco = inteiro(m.golpeFraco, 100);
    if (fraco) { saida.golpeFraco = fraco; if (ENERGIAS_DO_GOLPE_FRACO.includes(m.golpeFracoEnergia)) saida.golpeFracoEnergia = m.golpeFracoEnergia; }
    const caro = inteiro(m.custoMais, LIMITE_CUSTO_MAIS);
    if (caro) { saida.custoMais = caro; if (ENERGIAS_DO_GOLPE_FRACO.includes(m.custoMaisEnergia)) saida.custoMaisEnergia = m.custoMaisEnergia; }
    if (CONTA_COMO.includes(m.contaComo)) saida.contaComo = m.contaComo;
    if (m.perdeTurno === true) saida.perdeTurno = true;
    if (m.perdeCargaComDano === true) saida.perdeCargaComDano = true;
    return saida;
}

// Condição do Compêndio → a mesma forma de um item de ESTADOS_NOVOS.
export function definirEstadoDaMesa(id, bruto) {
    if (!ehIdDaMesa(id) || !bruto || typeof bruto !== 'object' || bruto.deletado) return null;
    const m = normalizarMecanica(bruto.mecanica);
    const sobra = (pct, cargas, piso) => Math.max(piso, 1 - (pct * cargas) / 100);
    return {
        id, nome: texto(bruto.nome, 40) || 'Condição da mesa', icone: texto(bruto.icone, 16) || '❔',
        cor: /^#[0-9a-f]{3,8}$/i.test(bruto.cor || '') ? bruto.cor : '#ffffff', desc: String(bruto.desc || ''), daMesa: true,
        ...(m.danoTurno ? { dano: lerDadoDeDano(m.danoTurno) } : {}),
        ...(m.danoAtingido ? { danoAtingido: lerDadoDeDano(m.danoAtingido) } : {}),
        ...(m.perdeCargaComDano ? { perdeCargaComDano: true } : {}),
        ...(m.golpeFraco ? { golpeFraco: { pct: m.golpeFraco, energia: m.golpeFracoEnergia || '' } } : {}),
        ...(m.custoMais ? { custoMais: { pct: m.custoMais, energia: m.custoMaisEnergia || '' } } : {}),
        efeito: (s) => ({
            ...(m.desvAtaque ? { desvAtaque: m.desvAtaque } : {}),
            ...(m.desvTestes ? { desvTestes: m.desvTestes } : {}),
            ...(m.vantContra ? { vantContra: m.vantContra } : {}),
            ...(m.evasiva ? { evasiva: sobra(m.evasiva, s, 0.1) } : {}),
            ...(m.resistencia ? { resistencia: sobra(m.resistencia, s, 0.1) } : {}),
            ...(m.mov ? { mov: sobra(m.mov, s, 0) } : {}),
            ...(m.cura ? { cura: sobra(m.cura, s, 0) } : {}),
            ...(m.contaComo ? { implica: [m.contaComo] } : {}),
            ...(m.perdeTurno ? { perdeTurno: true } : {}),
        }),
    };
}

let catalogo = new Map();
let removidos = new Set();

// Troca o catálogo inteiro. `condicoes` = { id: override } já mesclado entre as fichas. Devolve a lista de definições.
export function trocarCatalogoDaMesa(condicoes) {
    catalogo = new Map();
    removidos = new Set();
    Object.keys(condicoes || {}).forEach((id) => {
        const def = definirEstadoDaMesa(id, condicoes[id]);
        if (def) catalogo.set(id, def);
        else if (condicoes[id] && condicoes[id].deletado) removidos.add(id);
    });
    return [...catalogo.values()];
}

export const definicaoDaMesa = (id) => catalogo.get(id) || null;
export const idDaMesaValido = (id) => catalogo.has(id) || (ehIdDaMesa(id) && !removidos.has(id));
