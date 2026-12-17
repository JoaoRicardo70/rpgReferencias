// ==========================================
// 🧱 BARREIRA DA EXPANSÃO FECHADA e TOTEM DA ABERTA (etapa 2) — lógica pura.
//   Fechada: a barreira tem dois lados. Normal = o de dentro aguenta a Vida máxima do usuário e o de fora, metade; Invertida
//   (segredo do usuário) troca. Sair testa contra o lado de dentro; entrar, contra o de fora. Golpes tiram do lado de quem bate.
//   Um lado zerado quebra a barreira e a Expansão acaba.
//   Aberta: entrar é livre; sair pede um teste difícil. É sustentada por um Totem (uma ficha de NPC no Mapa) com metade da
//   Vida máxima do usuário; Totem destruído = Expansão desfeita.
//   O dono atravessa livre; o Mestre pode liberar alguém (`expansaoAtiva.liberados`).
//   Testes: quem tenta atravessar rola d20 + o melhor entre Força e Constituição; a barreira rola d20 + o mesmo do usuário +
//   a dificuldade do lado (+3 a cada degrau de vantagem de Poder do usuário). Os números são só do Mestre.
// ==========================================
import { getRawBase } from './attributes.js';
import { modificadorDezena } from './utils.js';
import { vantagemDePoder } from './arremessoAutomatico.js';
import { posicaoDentro, expansoesAbertas, escalaDaCena, normalizarExpansao, sanitizar } from './expansaoDominio.js';

export const DIFICULDADE_LADO_FORTE = 8;
export const DIFICULDADE_LADO_FRACO = 3;
export const DIFICULDADE_SAIR_ABERTA = 5;
export const BONUS_POR_VANTAGEM = 3;
export const AJUDAS_DA_TENTATIVA = [
    { id: 'recusar', rotulo: 'Recusar' },
    { id: 'vantagem', rotulo: 'Dar vantagem' },
    { id: 'facilitar', rotulo: 'Facilitar muito' },
    { id: 'sucesso', rotulo: 'Sucesso automático' },
];
const FACILITAR = 8;

const num = (v) => { const n = Number(v); return Number.isFinite(n) ? n : 0; };
const d20 = () => Math.floor(Math.random() * 20) + 1;
const modDe = (ficha, atributo) => modificadorDezena(getRawBase(ficha, atributo));
const melhorFisico = (ficha) => {
    const forca = modDe(ficha, 'forca');
    const constituicao = modDe(ficha, 'constituicao');
    return constituicao > forca ? { atributo: 'constituicao', mod: constituicao } : { atributo: 'forca', mod: forca };
};

// Lados ao abrir uma Fechada. `vidaMax` = Vida máxima exibida do usuário.
export function barreiraInicial(vidaMax, invertida = false) {
    const forte = Math.max(1, Math.round(num(vidaMax)));
    const fraco = Math.max(1, Math.round(forte / 2));
    const dentro = invertida ? fraco : forte;
    const fora = invertida ? forte : fraco;
    return { dentro: { max: dentro, atual: dentro }, fora: { max: fora, atual: fora }, invertida: !!invertida };
}

export const vidaDoTotem = (vidaMax) => Math.max(1, Math.round(num(vidaMax) / 2));

// O lado está reforçado (mais resistente que o outro)?
export function ladoForte(barreira, lado) {
    if (!barreira || !barreira.dentro || !barreira.fora) return lado === 'dentro';
    const outro = lado === 'dentro' ? 'fora' : 'dentro';
    return num(barreira[lado].max) >= num(barreira[outro].max);
}

// 'sair' | 'entrar' | null: o movimento de `de` para `para` cruza a borda da área?
export function travessia(ativa, de, para, escala) {
    if (!ativa || !de || !para) return null;
    const antes = posicaoDentro(ativa, de, escala);
    const depois = posicaoDentro(ativa, para, escala);
    if (antes && !depois) return 'sair';
    if (!antes && depois) return 'entrar';
    return null;
}

// A barreira barra este movimento? Fechada barra sair e entrar; Aberta só sair. O dono e os liberados passam.
export function barraTravessia({ tipo, ativa, nomeMover, dono, sentido }) {
    if (!sentido || !ativa) return false;
    const chave = (n) => String(n || '').trim();
    if (chave(nomeMover) === chave(dono)) return false;
    if ((ativa.liberados || []).map(chave).includes(chave(nomeMover))) return false;
    if (tipo === 'fechada') return true;
    if (tipo === 'aberta') return sentido === 'sair';
    return false;
}

// Teste de atravessar. `ajuda` = decisão do Mestre sobre a tentativa descrita ('' | 'vantagem' | 'facilitar' | 'sucesso').
// → { sucesso, automatico, valores: { mover, barreira, dificuldade, ... } }.
export function resolverTesteDaBarreira({ fichaMover, fichaDono, tipo = 'fechada', sentido = 'sair', barreira = null, poderMover, poderDono, ajuda = '', rolar = d20 } = {}) {
    if (ajuda === 'sucesso') return { sucesso: true, automatico: 'Sucesso dado pelo Mestre', valores: null };
    const lado = sentido === 'sair' ? 'dentro' : 'fora';
    const base = tipo === 'aberta' ? DIFICULDADE_SAIR_ABERTA : (ladoForte(barreira, lado) ? DIFICULDADE_LADO_FORTE : DIFICULDADE_LADO_FRACO);
    const vantagem = vantagemDePoder(poderDono, poderMover);
    const dificuldade = base + vantagem * BONUS_POR_VANTAGEM - (ajuda === 'facilitar' ? FACILITAR : 0);
    const m = melhorFisico(fichaMover);
    const b = melhorFisico(fichaDono);
    const dadoMover = ajuda === 'vantagem' ? Math.max(rolar(), rolar()) : rolar();
    const dadoBarreira = rolar();
    const totalMover = dadoMover + m.mod;
    const totalBarreira = dadoBarreira + b.mod + dificuldade;
    return {
        sucesso: totalMover > totalBarreira,
        automatico: '',
        valores: { lado, dadoMover, modMover: m.mod, atributoMover: m.atributo, totalMover, dadoBarreira, modBarreira: b.mod, dificuldade, totalBarreira },
    };
}

export function descreverTeste(nome, r) {
    if (!r) return '';
    if (r.automatico) return `${nome}: ${r.automatico}`;
    const v = r.valores;
    return `${nome}: ${v.totalMover} (d20 ${v.dadoMover} + ${v.modMover}) contra a barreira ${v.totalBarreira} (d20 ${v.dadoBarreira} + ${v.modBarreira} + dificuldade ${v.dificuldade}, lado ${v.lado === 'dentro' ? 'de dentro' : 'de fora'}): ${r.sucesso ? 'passou' : 'não passou'}`;
}

// Golpe num lado da barreira: { barreira, quebrou, rachou } (rachou = passou de metade agora).
export function golpearBarreira(barreira, lado, dano) {
    if (!barreira || !barreira[lado]) return { barreira, quebrou: false, rachou: false };
    const d = Math.max(0, Math.round(num(dano)));
    const antes = num(barreira[lado].atual);
    const depois = Math.max(0, antes - d);
    const max = num(barreira[lado].max) || 1;
    return {
        barreira: { ...barreira, [lado]: { ...barreira[lado], atual: depois } },
        quebrou: antes > 0 && depois <= 0,
        rachou: antes > max / 2 && depois <= max / 2 && depois > 0,
    };
}

export const barreiraQuebrada = (barreira) => !!barreira && ((barreira.dentro && num(barreira.dentro.atual) <= 0) || (barreira.fora && num(barreira.fora.atual) <= 0));

// Casa logo depois da borda (sair) ou logo antes dela (entrar), na direção de quem atravessa a partir do centro.
export function casaDaTravessia(ativa, pos, sentido) {
    const cx = num(ativa.x); const cy = num(ativa.y); const r = num(ativa.raio);
    let dx = num(pos.x) - cx; let dy = num(pos.y) - cy;
    if (dx === 0 && dy === 0) dx = 1;
    const alvo = sentido === 'sair' ? r + 1 : r;
    const escala = alvo / Math.max(Math.abs(dx), Math.abs(dy));
    return { x: Math.round(cx + dx * escala), y: Math.round(cy + dy * escala), z: num(pos.z) };
}

// Ficha do Totem (NPC no Mapa) na casa `pos` da cena.
export function fichaDoTotem({ dono, nomePoder, poderId, vida, equipe, cenaId, pos }) {
    const p = { x: Math.trunc(num(pos.x)), y: Math.trunc(num(pos.y)), z: Math.trunc(num(pos.z)), cenaId: cenaId || 'default' };
    return {
        isNPC: true,
        bio: { mesa: 'npc', classe: 'Totem', raca: 'Totem', afiliacao: `Expansão de ${dono}` },
        totemDe: { dono, poderId: String(poderId), nomePoder: nomePoder || '' },
        vida: { atual: vida, base: vida },
        ...(equipe ? { combate: { equipe } } : {}),
        posicoes: { [p.cenaId]: p }, posicao: { ...p },
        dataCriacao: Date.now(),
    };
}

export const nomeDoTotem = (dono, nomePoder) => `Totem de ${dono} (${nomePoder || 'Expansão'})`.slice(0, 50);

// Alguma Expansão aberta na cena barra este movimento? → { exp, sentido } ou null. `todas` = { nome: ficha } (inclua a própria).
export function barreiraNoCaminho(todas, nomeMover, de, para, cenario, cenaId) {
    if (!de || !para || de.x === undefined || para.x === undefined) return null;
    const escala = escalaDaCena(cenario, cenaId);
    const lista = expansoesAbertas(todas, cenaId);
    for (const exp of lista) {
        const sentido = travessia(exp.ativa, de, para, escala);
        const tipo = normalizarExpansao(exp.poder.expansao).tipo;
        if (barraTravessia({ tipo, ativa: exp.ativa, nomeMover: sanitizar(nomeMover), dono: sanitizar(exp.dono), sentido })) return { exp, sentido };
    }
    return null;
}
