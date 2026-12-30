// ==========================================
// 🌌 A SINGULARIDADE — parte leve (acesso, Despertares, marcos e redução automática do Poder). Lógica pura, sem imports
// pesados: core/poder.js e Ficha Def/Marcados.jsx usam o divisor daqui. O resto (Arquivo, desbloquear) está em core/singularidade.js.
// ==========================================
import { idCategoriaPoder } from './categoriasPoder.js';

const texto = (v) => String(v == null ? '' : v).trim();
const comoLista = (v) => (Array.isArray(v) ? v : (v && typeof v === 'object' ? Object.values(v) : [])).filter(Boolean);

export const PASSO_ACESSO = 5;
export const MARCO_SALTO = 75;          // a partir daqui, cada 5% vale 25%
export const FATOR_SALTO = 5;           // 25% / 5%
export const MARCO_INFINITY = 50;
export const MARCO_EXTRA = 75;          // outras Singularidades + Poderes extrauniversais
export const ACESSO_EFETIVO_MAX = MARCO_SALTO + (100 - MARCO_SALTO) * FATOR_SALTO; // 200
export const TIPO_ENTRADA_TECNICA = 'tecnica';

// A ficha tem A Singularidade (Grau 0)?
export const ehASingularidade = (ficha) => String(ficha?.hierarquia?.singularidade ?? '') === '0';

// Acesso de 0 a 100, em degraus de 5 (para baixo). Sem o campo, aceita uma descrição antiga que seja só "10%".
export function acessoDaSingularidade(ficha) {
    const h = ficha?.hierarquia || {};
    let bruto = h.singularidadeAcesso;
    if (bruto === undefined || bruto === null || bruto === '') {
        const m = /^\s*(\d{1,3}(?:[.,]\d+)?)\s*%\s*$/.exec(texto(h.singularidadeDesc));
        bruto = m ? m[1].replace(',', '.') : 0;
    }
    return normalizarAcesso(bruto);
}

export function normalizarAcesso(v) {
    const n = Number(v);
    if (!Number.isFinite(n) || n <= 0) return 0;
    return Math.min(100, Math.floor(n / PASSO_ACESSO) * PASSO_ACESSO);
}

export function acessoEfetivo(acesso) {
    const a = normalizarAcesso(acesso);
    return a <= MARCO_SALTO ? a : MARCO_SALTO + (a - MARCO_SALTO) * FATOR_SALTO;
}

export const despertaresTotais = (acesso) => Math.floor(acessoEfetivo(acesso) / PASSO_ACESSO);

// Itens já desbloqueados (Poderes + Técnicas) — cada um gastou 1 Despertar.
export function itensDesbloqueados(ficha) {
    return [...comoLista(ficha?.poderes), ...comoLista(ficha?.ataquesElementais)].filter(i => i && typeof i === 'object' && i.despertarSingularidade && typeof i.despertarSingularidade === 'object');
}

// Expansões de Domínio vistas entram sem gastar Despertar (`despertarSingularidade.gratis`): a Singularidade tem todas as que vê.
export const desbloqueioGratis = (item) => !!(item && item.despertarSingularidade && item.despertarSingularidade.gratis === true);

export function resumoDespertares(ficha) {
    const acesso = acessoDaSingularidade(ficha);
    const total = despertaresTotais(acesso);
    const usados = itensDesbloqueados(ficha).filter(i => !desbloqueioGratis(i)).length;
    return { acesso, efetivo: acessoEfetivo(acesso), total, usados, livres: Math.max(0, total - usados) };
}

// Próximo degrau: o que muda ao subir 5%.
export function proximoDegrau(acesso) {
    const a = normalizarAcesso(acesso);
    if (a >= 100) return null;
    const prox = a + PASSO_ACESSO;
    const marco = prox === MARCO_INFINITY ? 'Infinities' : (prox === MARCO_EXTRA ? 'outras Singularidades e Poderes extrauniversais' : '');
    return { acesso: prox, despertares: despertaresTotais(prox) - despertaresTotais(a), marco };
}

// Marcos: quais categorias o acesso alcança. `categoria` = id de categoria de Poder ou 'tecnica'.
export function motivoMarco(categoria, acesso, { extrauniversal = false } = {}) {
    const a = normalizarAcesso(acesso);
    if (extrauniversal && a < MARCO_EXTRA) return `Poderes extrauniversais só a partir de ${MARCO_EXTRA}% de acesso.`;
    const cat = categoria === TIPO_ENTRADA_TECNICA ? TIPO_ENTRADA_TECNICA : idCategoriaPoder(categoria);
    if (cat === 'infinity' && a < MARCO_INFINITY) return `Infinities só a partir de ${MARCO_INFINITY}% de acesso.`;
    if (cat === 'singularidade' && a < MARCO_EXTRA) return `Outras Singularidades só a partir de ${MARCO_EXTRA}% de acesso.`;
    return '';
}

export const MARCOS_SINGULARIDADE = [
    { acesso: MARCO_INFINITY, rotulo: 'Infinities' },
    { acesso: MARCO_EXTRA, rotulo: 'Singularidades e Poderes extrauniversais' },
    // Depois de 75%: cada 5% vale um salto de 25% (5 Despertares). Começa a valer no primeiro degrau depois do marco.
    { acesso: MARCO_SALTO + PASSO_ACESSO, rotulo: `Daí em diante, cada ${PASSO_ACESSO}% vale ${PASSO_ACESSO * FATOR_SALTO}% (${FATOR_SALTO} Despertares)` },
];

// ---------- Redução automática do Poder ----------

// Divisor de Poder da ficha. Com a redução ligada, interpola (em escala log, no acesso efetivo) entre o ponto calibrado
// { acessoRef, divisorRef } e o acesso total (100% = o divisor normal da mesa). Sem ela, o divisor individual de sempre.
export function divisorIndividualDaFicha(ficha, divisorMesa) {
    const manual = parseFloat(ficha?.divisorPoder);
    const r = ficha?.hierarquia?.singularidadeReducao;
    if (!ehASingularidade(ficha) || !r || r.ligada !== true) return manual;
    const ref = Number(r.divisorRef);
    if (!Number.isFinite(ref) || ref <= 0) return manual;
    const fim = (() => { const m = parseFloat(divisorMesa); return Number.isFinite(m) && m > 0 ? m : 1; })();
    const eRef = acessoEfetivo(r.acessoRef);
    const e = acessoEfetivo(acessoDaSingularidade(ficha));
    if (eRef >= ACESSO_EFETIVO_MAX) return ref;
    // 0 no ponto calibrado, 1 com acesso total. Abaixo do ponto calibrado vale o divisor calibrado (sem extrapolar).
    const t = Math.min(1, Math.max(0, (e - eRef) / (ACESSO_EFETIVO_MAX - eRef)));
    if (t === 0) return ref;
    if (t === 1) return fim;
    const logD = Math.log(ref) + (Math.log(fim) - Math.log(ref)) * t;
    const d = Math.exp(logD);
    return Number.isFinite(d) && d > 0 ? d : ref;
}

// Liga a redução. Na primeira vez, o divisor e o acesso atuais viram o ponto de calibração (o Poder não muda na hora).
export function ligarReducaoAutomatica(f, divisorMesa) {
    if (!f || !ehASingularidade(f)) return false;
    if (!f.hierarquia) f.hierarquia = {};
    // Já calibrada antes (desligada depois): religa com a mesma calibração, sem perder a progressão.
    const antes = f.hierarquia.singularidadeReducao;
    if (antes && Number(antes.divisorRef) > 0 && Number.isFinite(Number(antes.divisorRef))) {
        f.hierarquia.singularidadeReducao = { ...antes, ligada: true };
        return true;
    }
    const manual = parseFloat(f.divisorPoder);
    const mesa = parseFloat(divisorMesa);
    const ref = Number.isFinite(manual) && manual > 0 ? manual : (Number.isFinite(mesa) && mesa > 0 ? mesa : 1);
    f.hierarquia.singularidadeAcesso = acessoDaSingularidade(f);
    f.hierarquia.singularidadeReducao = { ligada: true, acessoRef: f.hierarquia.singularidadeAcesso, divisorRef: ref };
    return true;
}

export function desligarReducaoAutomatica(f) {
    if (!f?.hierarquia?.singularidadeReducao) return false;
    f.hierarquia.singularidadeReducao = { ...f.hierarquia.singularidadeReducao, ligada: false };
    return true;
}

