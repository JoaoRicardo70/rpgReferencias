// ==========================================
// 💨 ARREMESSO AUTOMÁTICO — regras puras (decisões do Mestre).
// Há arremesso quando o golpe tem "Empurra", tira ≥25% da Vida máxima, ou o atacante tem ≥2x o Poder (sem teste).
// Senão é um teste secreto: d20 + Força do atacante contra d20 + o melhor entre Força e Constituição do alvo.
// Paralisado/Inconsciente falham; Surpreso/Cego testam com desvantagem e, com o atacante ≥1,5x mais forte, falham.
// ==========================================
import { getRawBase } from './attributes.js';
import { getVidaMaxExibidaFicha } from './danoProporcional.js';
import { FATOR_EXIBICAO_VITAIS } from './vitals.js';
import { modificadorDezena } from './utils.js';
import { getNivelDominio } from './dominios.js';
import { assassinOcultando } from './classesMecanicas.js';
import { agarrePor, DIFICULDADE_AGARRADO, STACKS_AGARRE_FIRME } from './agarrao.js';
import { ROTULO_ATRIBUTO } from './estadosGolpe.js';
import { stacksDe } from './condicoes.js';
import { sentePresenca } from './sentirPresenca.js';
import { ALTURA_MAXIMA } from './obstaculos.js';
import { EMPURRAO_MAXIMO, normalizarEmpurrao, normalizarTecnica, descreverRequisito, DIFICULDADE_DE_TECNICA } from './empurrao.js';

export const PCT_VIDA_QUE_ARREMESSA = 25;
export const CASAS_MINIMAS = 2;
export const PODER_AUTOMATICO = 2;
export const PODER_COM_SURPRESA = 1.5;

// Vantagem de Poder em degraus (é só o que viaja no pedido, para não expor o Poder de ninguém):
// 2 = atacante com o dobro ou mais; 1 = com 1,5x ou mais; 0 = o resto (ou sem Poder para comparar).
export function vantagemDePoder(poderAtacante, poderAlvo) {
    const vazio = (v) => v === null || v === undefined || v === '' || !Number.isFinite(Number(v));
    if (vazio(poderAtacante) || vazio(poderAlvo)) return 0;
    const a = Number(poderAtacante);
    const d = Number(poderAlvo);
    if (!(a > 0)) return 0;
    if (a >= d * PODER_AUTOMATICO) return 2;
    return a >= d * PODER_COM_SURPRESA ? 1 : 0;
}

// Por que este golpe arremessa: 'empurra' | 'golpe' | 'poder' | null.
export function motivoDoArremesso({ empurrao = 0, pctVida = 0, vantagem = 0, dano = 0 } = {}) {
    if (normalizarEmpurrao(empurrao)) return 'empurra';
    if (Number(pctVida) >= PCT_VIDA_QUE_ARREMESSA) return 'golpe';
    return vantagem >= 2 && Number(dano) > 0 ? 'poder' : null;
}

// "Empurra" usa o número da técnica; os outros golpes, 2 casas a cada 5% da Vida tirada.
export function casasDoArremesso({ empurrao = 0, pctVida = 0 } = {}) {
    const daTecnica = normalizarEmpurrao(empurrao);
    if (daTecnica) return daTecnica;
    const porDano = Math.floor((Number(pctVida) || 0) / 5 + 1e-9) * 2;
    return Math.min(EMPURRAO_MAXIMO, Math.max(CASAS_MINIMAS, porDano));
}

// Força para atravessar estruturas, separada da distância (core/obstaculos.js: árvore 3, casa 6, prédio 10).
export function forcaDoArremesso({ pctVida = 0, vantagem = 0 } = {}) {
    return Math.floor((Number(pctVida) || 0) / 5 + 1e-9) + (vantagem >= 2 ? 6 : vantagem === 1 ? 3 : 0);
}

// O interruptor do Mestre (cenario.arremessoManual). Desligado, nada voa sozinho.
export const arremessoAutomaticoLigado = (cenario) => cenario?.arremessoManual !== true;

// O que um golpe aplicado conta ao pedido de arremesso. vidaAntes/vidaDepois na escala gravada da Vida.
export function dadosDoGolpe({ ficha, disputa, dano, vidaAntes, vidaDepois }) {
    const maximo = (Number(getVidaMaxExibidaFicha(ficha)) || 0) * FATOR_EXIBICAO_VITAIS;
    const perdida = Math.max(0, (Number(vidaAntes) || 0) - (Number(vidaDepois) || 0));
    return {
        pct: maximo > 0 ? Math.min(100, (perdida / maximo) * 100) : 0,
        vantagem: disputa?.ativa ? vantagemDePoder(disputa.poderAtacante, disputa.poderDefensor) : 0,
        dano: Math.max(0, Number(dano) || 0),
        anulado: !!(disputa?.ativa && disputa.fator <= 0),
    };
}

// No automático o impacto soma a um golpe que já machucou: no máximo metade do que ele tirou (entre 10% e 30% da Vida).
export const IMPACTO_PISO = 10;
export const IMPACTO_TETO = 30;
export function limitarImpacto(pctImpacto, pctGolpe) {
    const teto = Math.min(IMPACTO_TETO, Math.max(IMPACTO_PISO, (Number(pctGolpe) || 0) / 2));
    return Math.round(Math.min(Math.max(0, Number(pctImpacto) || 0), teto) * 10) / 10;
}

// ---------- requisito da Técnica (core/empurrao.js > normalizarTecnica) ----------
const semAcento = (v) => String(v || '').normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase().trim();
const lista = (v) => Object.values(v || {}).filter(Boolean);

// O alvo tem o que a Técnica exige para sequer tentar resistir? Variantes valem (o nome só precisa conter o pedido).
export function atendeRequisito(ficha, req) {
    if (!req) return true;
    if (req.tipo === 'dominio') return (Number(getNivelDominio(ficha, req.nome)) || 0) >= req.valor;
    if (req.tipo === 'atributo') return getRawBase(ficha, req.nome) >= req.valor;
    const procurado = semAcento(req.nome);
    const poderes = lista(ficha?.poderes);
    const nomes = [...poderes, ...poderes.flatMap(p => lista(p.habilidades)), ...lista(ficha?.passivas), ...lista(ficha?.ataquesElementais)];
    return nomes.some(x => semAcento(x.nome).includes(procurado));
}

// ---------- o teste ----------
const d20 = () => Math.floor(Math.random() * 20) + 1;
const modDe = (ficha, atributo) => modificadorDezena(getRawBase(ficha, atributo));
const rotulo = (a) => ROTULO_ATRIBUTO[a] || a;

// Por que o alvo não percebeu o golpe ('' = percebeu).
export function motivoDeNaoPerceber(fichaAtacante, fichaAlvo) {
    const tem = (ficha, id) => stacksDe(ficha, id) > 0;
    if (tem(fichaAlvo, 'surpreso')) return 'Surpreso';
    // 📡 Quem sente a presença do atacante (Sentido Cego, En) não depende de enxergar.
    if (sentePresenca(fichaAlvo, fichaAtacante)) return '';
    if (tem(fichaAlvo, 'cego') || tem(fichaAlvo, 'cegosurdo')) return 'Cego';
    if (tem(fichaAtacante, 'invisivel')) return 'Atacante invisível';
    if (tem(fichaAtacante, 'escondido') || (fichaAtacante && assassinOcultando(fichaAtacante))) return 'Atacante escondido';
    return '';
}

function contexto({ fichaAtacante, fichaAlvo, vantagem = 0, tecnica = null, deTecnica = false, nomeAtacante = '' }) {
    const agarre = nomeAtacante ? agarrePor(fichaAlvo, nomeAtacante) : 0; // agarrado por quem arremessa
    const t = normalizarTecnica(tecnica) || {};
    const desprevenido = motivoDeNaoPerceber(fichaAtacante, fichaAlvo);
    let automatico = null;
    let incapaz = false; // sem como reagir: nem descrevendo
    if (stacksDe(fichaAlvo, 'paralisado') > 0) { automatico = 'Paralisado'; incapaz = true; }
    else if (stacksDe(fichaAlvo, 'inconsciente') > 0) { automatico = 'Inconsciente'; incapaz = true; }
    else if (stacksDe(fichaAlvo, 'dormindo') > 0) { automatico = 'Dormindo'; incapaz = true; }
    else if (t.req && !atendeRequisito(fichaAlvo, t.req)) automatico = `Sem ${descreverRequisito(t.req)} para resistir`;
    else if (vantagem >= 2) automatico = 'Poder muito superior';
    else if (agarre >= STACKS_AGARRE_FIRME) automatico = 'Agarrado com firmeza';
    else if (agarre > 0 && vantagem >= 1) automatico = 'Agarrado por alguém bem mais forte';
    else if (desprevenido && vantagem >= 1) automatico = `${desprevenido} e atacante bem mais forte`;

    const atributoAtq = t.atq || 'forca';
    const forca = modDe(fichaAlvo, 'forca');
    const constituicao = modDe(fichaAlvo, 'constituicao');
    const atributoDef = t.def || (constituicao > forca ? 'constituicao' : 'forca');
    return {
        automatico, incapaz, desprevenido,
        dificuldade: (t.dif ?? (deTecnica ? DIFICULDADE_DE_TECNICA : 0)) + (agarre > 0 ? DIFICULDADE_AGARRADO : 0),
        atributoAtq, atributoDef,
        modAtacante: modDe(fichaAtacante, atributoAtq), modAlvo: modDe(fichaAlvo, atributoDef),
    };
}

// O jogador pode descrever como tenta resistir? Só quem percebeu e pode reagir; e em caso difícil, a não ser que o Mestre
// ofereça sempre. "Difícil" = falha automática, desvantagem ou o atacante somando 5 ou mais que o alvo.
export function podeDescreverTentativa(dados, { sempre = false } = {}) {
    const c = contexto(dados);
    if (c.incapaz || c.desprevenido) return false;
    return sempre || !!c.automatico || c.modAtacante + c.dificuldade - c.modAlvo >= 5;
}

// `ajuda`: o que o Mestre concedeu pela tentativa descrita ('vantagem' | 'facil' | 'sucesso').
// → { resistiu, automatico, desvantagem, ajuda?, atacante?: {dado,mod,total,atributo}, alvo?: {...} }
export function resolverTesteDeArremesso({ rolar = d20, ajuda = '', ...dados } = {}) {
    const c = contexto(dados);
    const com = ajuda ? { ajuda } : {};
    if (ajuda === 'sucesso') return { resistiu: true, automatico: null, desvantagem: false, ...com };
    const concedida = ajuda === 'vantagem' || ajuda === 'facil';
    // A tentativa aceita abre um teste mesmo onde a falha seria automática (menos para quem não pode reagir).
    if (c.automatico && (c.incapaz || !concedida)) return { resistiu: false, automatico: c.automatico, desvantagem: false, ...com };

    const dadoAtacante = rolar();
    const desvantagem = !!c.desprevenido && !concedida;
    const dadoAlvo = concedida ? Math.max(rolar(), rolar()) : (desvantagem ? Math.min(rolar(), rolar()) : rolar());
    const bonus = ajuda === 'facil' ? 10 : 0;
    const atacante = { dado: dadoAtacante, mod: c.modAtacante + c.dificuldade, total: dadoAtacante + c.modAtacante + c.dificuldade, atributo: rotulo(c.atributoAtq) };
    const alvo = { dado: dadoAlvo, mod: c.modAlvo + bonus, total: dadoAlvo + c.modAlvo + bonus, atributo: rotulo(c.atributoDef) };
    return { resistiu: alvo.total >= atacante.total, automatico: null, desvantagem, ...com, atacante, alvo }; // empate: o alvo se segura
}

// Para onde voa: na linha do atacante até o alvo, inclusive na altura (golpe de cima joga para baixo). null = sem direção.
export function trajetoriaAutomatica(posAtacante, posAlvo, casas, escala = 1.5, puxa = false) {
    const n = normalizarEmpurrao(casas);
    if (!posAtacante || !posAlvo || !n) return null;
    if (puxa) return trajetoriaDoPuxao(posAtacante, posAlvo, n, Number(escala) > 0 ? Number(escala) : 1.5);
    const metros = Number(escala) > 0 ? Number(escala) : 1.5;
    const dx = posAlvo.x - posAtacante.x;
    const dy = posAlvo.y - posAtacante.y;
    const dz = (Number(posAlvo.z) || 0) - (Number(posAtacante.z) || 0);
    const horizontal = Math.hypot(dx, dy);
    const limitar = (z) => Math.min(ALTURA_MAXIMA, Math.max(-ALTURA_MAXIMA, Math.round(z * 10) / 10));
    const z = Number(posAlvo.z) || 0;
    if (!(horizontal > 0)) {
        if (dz === 0) return null;
        return { x: posAlvo.x, y: posAlvo.y, z: limitar(z + Math.sign(dz) * n * metros) };
    }
    return {
        x: Math.round(posAlvo.x + (dx / horizontal) * n),
        y: Math.round(posAlvo.y + (dy / horizontal) * n),
        z: limitar(z + (dz / horizontal) * n),
    };
}

// null = já está ao lado (ou não há para onde puxar). Ao lado no chão mas muito acima ou abaixo, ele é puxado na vertical.
function trajetoriaDoPuxao(posAtacante, posAlvo, n, metros) {
    const dx = posAtacante.x - posAlvo.x;
    const dy = posAtacante.y - posAlvo.y;
    const horizontal = Math.hypot(dx, dy);
    const passo = Math.min(n, horizontal - 1);
    const z = Number(posAlvo.z) || 0;
    const dz = (Number(posAtacante.z) || 0) - z;
    const arredondar = (v) => Math.round(v * 10) / 10;
    if (!(passo >= 0.5)) {
        if (Math.abs(dz) <= metros) return null;
        return { x: posAlvo.x, y: posAlvo.y, z: arredondar(z + Math.sign(dz) * Math.min(Math.abs(dz), n * metros)) };
    }
    return {
        x: Math.round(posAlvo.x + (dx / horizontal) * passo),
        y: Math.round(posAlvo.y + (dy / horizontal) * passo),
        z: arredondar(z + dz * (passo / horizontal)),
    };
}
