// ==========================================
// ⏳ RECARGA EM TURNOS (cooldown) — lógica pura. Um Poder pode exigir esperar N turnos do dono antes de ser usado de novo:
//   recargaTurnos — inteiro 0 a 99 (0 ou ausente = sem recarga) ou um dado ("1d4+1"), sorteado a cada uso
//   recargaRestante — turnos que ainda faltam (estado; só existe na ficha enquanto > 0)
// "Usar" = LIGAR o Poder (o mesmo evento que gasta `usosMax`, em core/usosPoder.js); vale também para Poder sem usosMax.
// O contador cai 1 no início de cada turno do dono e zera ao descansar (core/vitals.js > descansarCompleto).
// ==========================================
import { normalizarDuracaoSpec, sortearDuracao, descreverDuracaoSpec } from './duracaoEstados.js';
import { passarTurnoDosBloqueios, zerarBloqueios } from './bloqueioDepois.js';
import { passarTurnoDasAjudas, zerarAjudas } from './ajudar.js';

export const LIMITE_RECARGA = 99;

export function normalizarRecarga(valor) {
    const n = Math.floor(Number(String(valor ?? '').replace(',', '.')));
    if (!Number.isFinite(n) || n <= 0) return 0;
    return Math.min(LIMITE_RECARGA, n);
}

// A recarga CONFIGURADA: um inteiro (0 = sem recarga) ou o texto do dado ("1d4+1").
export function normalizarRecargaConfig(valor) {
    const spec = typeof valor === 'string' && /d/i.test(valor) ? normalizarDuracaoSpec(valor) : null;
    return typeof spec === 'string' ? spec : normalizarRecarga(valor);
}

// O que foi digitado não é um número nem um dado que o app entende ("d4", "1d4-1")? Vazio e 0 são "sem recarga".
export const recargaDigitadaInvalida = (valor) => { const s = String(valor ?? '').trim(); return s !== '' && !normalizarRecargaConfig(s) && !(Number(s) === 0); };

// Quantos turnos esperar DESTA vez (o dado é rolado aqui).
export function sortearRecarga(valor, rng = Math.random) {
    const config = normalizarRecargaConfig(valor);
    return typeof config === 'string' ? normalizarRecarga(sortearDuracao(config, rng)) : config;
}

export const descreverRecargaConfig = (valor) => { const c = normalizarRecargaConfig(valor); return c ? `⏳ recarga de ${descreverDuracaoSpec(c)}` : ''; };

export function recargaRestanteDe(poder) {
    return poder ? normalizarRecarga(poder.recargaRestante) : 0;
}

export function emRecarga(poder) {
    return recargaRestanteDe(poder) > 0;
}

export function mensagemRecarga(poder) {
    const n = recargaRestanteDe(poder);
    return `${poder && poder.nome ? poder.nome : 'Poder'} em recarga: faltam ${n} turno${n === 1 ? '' : 's'}`;
}

// Selo do cartão: "⏳ recarga 2" (restante) ou "⏳ recarga de 2 turnos" (só configurada). Vazio sem recarga.
export function descreverRecarga(poder) {
    if (!poder) return '';
    const restante = recargaRestanteDe(poder);
    if (restante > 0) return `⏳ recarga ${restante}`;
    return descreverRecargaConfig(poder.recargaTurnos);
}

// Ao usar: começa a contar. Muta o Poder do rascunho. Sem recarga configurada não escreve nada.
export function iniciarRecarga(poder) {
    const total = sortearRecarga(poder && poder.recargaTurnos);
    if (total > 0) poder.recargaRestante = total;
}

// Início do turno do dono: todo Poder em recarga perde 1 turno (e os bloqueios pós-uso, core/bloqueioDepois.js, e as ajudas, core/ajudar.js). Devolve quantos mudaram.
export function passarTurnoDasRecargas(ficha) {
    let mudou = passarTurnoDosBloqueios(ficha) + passarTurnoDasAjudas(ficha);
    (Array.isArray(ficha && ficha.poderes) ? ficha.poderes : []).forEach((p) => {
        if (!p || p.recargaRestante === undefined) return;
        const novo = recargaRestanteDe(p) - 1;
        if (novo > 0) p.recargaRestante = novo; else delete p.recargaRestante;
        mudou++;
    });
    // ⚡ Habilidades dentro do Poder (core/habilidadesPoder.js): o mapa fica (vazio) para o início de turno gravar a limpeza no servidor.
    const mapa = ficha && ficha.combate && ficha.combate.recargasHab;
    if (mapa) {
        Object.keys(mapa).forEach((chave) => {
            const novo = normalizarRecarga(mapa[chave]) - 1;
            if (novo > 0) mapa[chave] = novo; else delete mapa[chave];
            mudou++;
        });
    }
    return mudou;
}

// Descanso: zera todas as recargas em andamento.
export function zerarRecargas(ficha) {
    zerarBloqueios(ficha);
    zerarAjudas(ficha);
    if (ficha && ficha.combate && ficha.combate.recargasHab) delete ficha.combate.recargasHab;
    (Array.isArray(ficha && ficha.poderes) ? ficha.poderes : []).forEach((p) => { if (p && p.recargaRestante !== undefined) delete p.recargaRestante; });
}
