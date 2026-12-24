// ==========================================
// 🩹 DANO SOFRIDO NA LUTA — lógica pura. `ficha.combate.danoDaLuta` soma (na escala gravada da barra) a Vida que o personagem perdeu neste combate,
// para o gatilho "no fim da luta, curar X% do dano que sofri" (curar com modo percDanoDaLuta). Só conta em quem tem um gatilho desses, para
// não criar campo nas outras fichas, e não conta o dano que a pessoa causa a si. Zera ao entrar na luta e no fim dela.
// ==========================================
export const MODO_CURA_DANO_DA_LUTA = 'percDanoDaLuta';
export const CAMINHO_DANO_DA_LUTA = 'combate/danoDaLuta';

// A ação pode estar dentro de uma tabela ou de uma escolha: basta o modo aparecer em qualquer nível.
const usaDanoDaLuta = (acao) => !!acao && typeof acao === 'object' && (acao.modo === MODO_CURA_DANO_DA_LUTA || Object.values(acao).some(v => (Array.isArray(v) ? v.some(usaDanoDaLuta) : usaDanoDaLuta(v))));

export const danoDaLuta = (ficha) => Math.max(0, Number(ficha && ficha.combate && ficha.combate.danoDaLuta) || 0);

// Soma `perdido` (bruto). `coletados` = core/gatilhos.js > coletarGatilhos. true se gravou.
export function registrarDanoDaLuta(ficha, perdido, coletados) {
    if (!ficha || !(perdido > 0) || !(Number(ficha.iniciativa) > 0)) return false;
    if (!(coletados || []).some(c => ((c.gatilho && c.gatilho.acoes) || []).some(usaDanoDaLuta))) return false;
    if (!ficha.combate) ficha.combate = {};
    ficha.combate.danoDaLuta = danoDaLuta(ficha) + perdido;
    return true;
}

export function zerarDanoDaLuta(ficha) {
    if (!ficha || !ficha.combate || ficha.combate.danoDaLuta === undefined) return false;
    delete ficha.combate.danoDaLuta;
    return true;
}
