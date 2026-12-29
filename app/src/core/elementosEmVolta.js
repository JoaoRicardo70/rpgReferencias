// ==========================================
// 🌫️ ELEMENTOS EM VOLTA — lógica pura. Que elementos estão concentrados à volta de um personagem AGORA (core/vantagemElemental.js usa a
// metade "em volta" da interação): Zonas do Mapa, auras e áreas no chão, Expansões de Domínio e os elementos da Cena (chuva = Água).
//   Zona: `zona.elemento` (as antigas só têm o elemento no nome: "Zona de Fulano (fogo)").
//   Cena: cenario.lista[cena].elementos = [ids], postos pelo Mestre.
// Não importa quem criou nem quem ela fere: o elemento está no ar para todos os que estão dentro.
// ==========================================
import { getPosicaoEntidade } from './alcance.js';
import { areasDasAuras } from './auraTurno.js';
import { escalaDaCena, estaDerrotado, expansoesAbertas, fichaDentro, posicaoDentro, protegidoPorDominioSimples } from './expansaoDominio.js';
import { chavesDePlanosAbertos, emPlanosDiferentes, planoDe } from './planoExpansao.js';
import { habilidadeEhSecreta } from './habilidadesPoder.js';
import { ehNomeFantasma } from './ilusoes.js';
import { itemAnulado } from './anulacao.js';
import { ocultoPara } from './invocacao.js';
import useStore from '../stores/useStore.js';

export const FONTE_CENA = 'Cena';
const lista = (v) => (Array.isArray(v) ? v : v && typeof v === 'object' ? Object.values(v) : []);
const elementoDoPoder = (p) => (String(p.vertente || '').toLowerCase().includes('elemental') ? p.elemento : '');

export function elementoDaZona(zona) {
    if (!zona) return '';
    if (zona.elemento) return zona.elemento;
    const m = /\(([^()]+)\)\s*$/.exec(String(zona.nome || ''));
    return m ? m[1] : '';
}

export const elementosDaCena = (cenario, cenaId) => lista(cenario?.lista?.[cenaId || cenario?.ativa || 'default']?.elementos).filter(Boolean);

// [{ elemento, onde: 'volta', fonte, dono?, oculto? }]. `fichas` = { nome: ficha } da mesa (com a própria).
// `oculto`: vale na conta, mas não é citado (Habilidade secreta ou dono que o Mestre escondeu no Mapa).
export function elementosEmVolta(ficha, cenario, fichas = {}) {
    if (!ficha || !cenario) return [];
    const achados = [];
    const por = (elemento, fonte, dono = '', poder = null) => {
        if (!elemento) return;
        const oculto = !!dono && (habilidadeEhSecreta(poder) || ocultoPara({ nome: dono, ficha: fichas[dono], tokensOcultos: cenario.tokensOcultos }));
        achados.push({ elemento, onde: 'volta', fonte, ...(dono ? { dono } : {}), ...(oculto ? { oculto: true } : {}) });
    };
    const cenaId = cenario.ativa || 'default';
    const nomes = Object.keys(fichas || {}).filter(n => fichas[n] && !ehNomeFantasma(n));
    const planos = chavesDePlanosAbertos(fichas);
    const plano = planoDe(ficha, planos);

    if (!protegidoPorDominioSimples(ficha)) {
        // No plano da Alma só a Expansão que o criou está à volta; a comum não alcança quem está em outro plano que o dono dela.
        const alcanca = (x) => (x.ativa.plano ? !!plano : !plano && !planoDe(x.ficha, planos) && (x.ativa.cenaId || 'default') === cenaId) && fichaDentro(x.ativa, ficha, cenario);
        expansoesAbertas(fichas, null).filter(x => nomes.includes(x.dono) && !itemAnulado(x.ficha, 'poderes', x.poder.id) && alcanca(x))
            .forEach(x => por(elementoDoPoder(x.poder), x.poder.nome || 'Expansão de Domínio', x.dono, x.poder));
    }
    // Dentro da Alma não há Cena nem Zonas; as auras de quem está no mesmo plano valem (como em core/auraTurno.js).
    if (!plano) elementosDaCena(cenario, cenaId).forEach(e => por(e, FONTE_CENA));
    const pos = getPosicaoEntidade(ficha, cenaId);
    if (!pos || (pos.cenaId || 'default') !== cenaId) return achados;
    const escala = escalaDaCena(cenario, cenaId);
    if (!plano) lista(cenario.zonas).filter(z => z && (z.cenaId || 'default') === cenaId && posicaoDentro(z, pos, escala)).forEach(z => por(elementoDaZona(z), z.nome || 'Zona'));
    nomes.forEach((n) => {
        if (estaDerrotado(fichas[n]) || emPlanosDiferentes(fichas[n], ficha, planos)) return;
        areasDasAuras(fichas[n], cenaId).filter(a => posicaoDentro(a.area, pos, escala)).forEach((a) => {
            por(elementoDoPoder(a.poder) || a.aura.efeitos?.dano?.elemento, a.poder.nome || 'Aura', n, a.poder);
        });
    });
    return achados;
}

// Uma lista só enquanto as fichas não mudam (o painel do Mestre pergunta por todos os personagens).
let cacheFichas = null;
function fichasDaMesa(st) {
    if (cacheFichas && cacheFichas.p === st.personagens && cacheFichas.m === st.minhaFicha && cacheFichas.n === st.meuNome) return cacheFichas.v;
    const eu = String(st.meuNome || '').replace(/[.#$\[\]/]/g, '_').trim();
    const v = { ...(st.personagens || {}), ...(eu && st.minhaFicha ? { [eu]: st.minhaFicha } : {}) };
    cacheFichas = { p: st.personagens, m: st.minhaFicha, n: st.meuNome, v };
    return v;
}

// O mesmo, com as fichas da mesa (a minha é a mais nova). Sem store, nada em volta.
export function emVoltaNaMesa(ficha, cenario) {
    try {
        const st = useStore.getState ? useStore.getState() : null;
        return st ? elementosEmVolta(ficha, cenario, fichasDaMesa(st)) : [];
    } catch (e) { return []; }
}
