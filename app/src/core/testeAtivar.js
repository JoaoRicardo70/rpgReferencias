// ==========================================
// 🎲 TESTE PARA ATIVAR — lógica pura. Uma Habilidade ou Forma pode exigir uma rolagem para LIGAR
// ("role um d20 puro e tire mais de 5"). Falhou: não liga, e não gasta energia nem uso.
//
//   poder.testeAtivar = { teste: 'puro' | atributo ou perícia (core/listaDeTestes.js), cd: 1..999 }   (passa com total >= cd)
//
// Em combate, a falha fecha a nova tentativa até o próximo turno do dono (usa a recarga, core/recargaPoder.js). Vale para quem liga à mão;
// um gatilho que liga o Poder (core/custoPorTurno.js > ligarPoderNoRascunho) não pede teste, e desligar nunca pede.
// ==========================================
import { ehTesteValido, rotuloDoTeste } from './listaDeTestes.js';
import { rolarTeste } from './testesFicha.js';

export const TESTE_PURO = 'puro';
export const LIMITE_CD_ATIVAR = 999;
const d20 = () => Math.floor(Math.random() * 20) + 1;

// Configuração limpa ou null (sem teste válido ou sem CD).
export function normalizarTesteAtivar(bruto) {
    if (!bruto || typeof bruto !== 'object' || Array.isArray(bruto)) return null;
    const cd = Math.floor(Number(String(bruto.cd ?? '').replace(',', '.')));
    if (!Number.isFinite(cd) || cd < 1 || (bruto.teste !== TESTE_PURO && !ehTesteValido(bruto.teste))) return null;
    return { teste: bruto.teste, cd: Math.min(LIMITE_CD_ATIVAR, cd) };
}

export const nomeDoTesteAtivar = (teste) => (teste === TESTE_PURO ? 'd20 puro' : rotuloDoTeste(teste));

// Selo do cartão: "teste: d20 puro 6+". Vazio sem teste.
export function descreverTesteAtivar(poder) {
    const cfg = normalizarTesteAtivar(poder && poder.testeAtivar);
    return cfg ? `teste para ligar: ${nomeDoTesteAtivar(cfg.teste)} ${cfg.cd}+` : '';
}

// Rola o teste. null = a Habilidade não pede. Devolve { passou, total, dado, cd, rotulo }.
export function rolarTesteAtivar(ficha, poder, rolar = d20) {
    const cfg = normalizarTesteAtivar(poder && poder.testeAtivar);
    if (!cfg) return null;
    let r = null;
    if (cfg.teste !== TESTE_PURO) r = rolarTeste(ficha, cfg.teste, { rolar });
    if (!r) { const dado = rolar(); r = { dado, total: dado }; }
    return { passou: r.total >= cfg.cd, total: r.total, dado: r.dado, cd: cfg.cd, rotulo: nomeDoTesteAtivar(cfg.teste) };
}

// A tentativa falhou: em combate, só tenta de novo no próximo turno. Muta o Poder do rascunho.
export function registrarFalhaAoAtivar(ficha, poder) {
    if (Number(ficha && ficha.iniciativa) > 0) poder.recargaRestante = 1;
}
