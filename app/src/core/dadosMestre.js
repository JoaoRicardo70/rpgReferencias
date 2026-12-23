// ==========================================
// 🎲 DADOS DO MESTRE — os testes e defesas do Mestre são privados por padrão: só Mestre/Co-Mestre veem no Feed e ele revela aos
// jogadores quando quiser. "Rolagem" = qualquer entrada do feed que não seja aviso do sistema (narração, movimentos...).
// A entrada privada é gravada com `privado: true` e some do feed dos jogadores (nem a animação do dado chega neles).
// ==========================================

const CHAVE = 'rpg_dados_mestre_privados';
const EVENTO = 'rpg-dados-mestre';

// Rolagens que ficam privadas POR PADRÃO: testes, saving throws e defesas do Mestre. Ataques (acerto/dano) seguem públicos porque
// o jogador alvo precisa deles pra receber o aviso de defesa/reação.
export const TIPOS_PRIVADOS_PADRAO = ['skill', 'saving', 'evasiva', 'resistencia'];

export function ehRolagem(entrada) {
    return !!entrada && typeof entrada === 'object' && !!entrada.tipo && entrada.tipo !== 'sistema';
}

// O Mestre escolhe se os dados dele são privados por padrão (liga na primeira vez).
export function lerDadosMestrePrivados() {
    try { return localStorage.getItem(CHAVE) !== '0'; } catch (e) { return true; }
}

export function gravarDadosMestrePrivados(privados) {
    try { localStorage.setItem(CHAVE, privados ? '1' : '0'); } catch (e) { /* sem localStorage: vale só nesta sessão */ }
    try { window.dispatchEvent(new Event(EVENTO)); } catch (e) { /* fora do navegador */ }
}

export function assinarDadosMestre(callback) {
    window.addEventListener(EVENTO, callback);
    return () => window.removeEventListener(EVENTO, callback);
}

// Esta entrada deve ser gravada como privada? `privado` explícito na entrada vence; senão vale o padrão do Mestre.
export function deveSerPrivada(entrada, { ehMestre = false, privadosPorPadrao = true } = {}) {
    if (!entrada || typeof entrada !== 'object') return false;
    if (typeof entrada.privado === 'boolean') return entrada.privado;
    return !!ehMestre && !!privadosPorPadrao && TIPOS_PRIVADOS_PADRAO.includes(entrada.tipo);
}

// Quem pode ver a entrada: a pública, todos; a privada, só o Mestre (que não esteja em Modo Jogador).
export function entradaVisivel(entrada, ehMestre) {
    if (!entrada || typeof entrada !== 'object') return false;
    return !entrada.privado || !!ehMestre;
}

// ==========================================
// 🎯 VALOR DO ACERTO — o Mestre pode esconder só o NÚMERO do Dado de Acerto dele. A entrada continua pública (o jogador alvo
// precisa saber se foi atingido pra Reações e Defesa), mas o valor sai do que chega no feed de quem não é Mestre.
// ==========================================
const CHAVE_ACERTO = 'rpg_acerto_mestre_oculto';
export const CAMPOS_VALOR_DO_ACERTO = ['acertoTotal', 'rolagem', 'profBonusTexto', 'naturalD20', 'dadoNatural', 'vantagemLiquida', 'desvantagemDoAlvo', 'acertoAutomatico', 'acertoAutomaticoGeral'];

export function lerAcertoOculto() {
    try { return localStorage.getItem(CHAVE_ACERTO) !== '0'; } catch (e) { return true; }
}

export function gravarAcertoOculto(oculto) {
    try { localStorage.setItem(CHAVE_ACERTO, oculto ? '1' : '0'); } catch (e) { /* sem localStorage: vale só nesta sessão */ }
    try { window.dispatchEvent(new Event(EVENTO)); } catch (e) { /* fora do navegador */ }
}

// Esta entrada de Acerto deve sair com o valor oculto? (`valorOculto` explícito vence; senão vale a opção do Mestre.)
export function acertoDeveFicarOculto(entrada, { ehMestre = false, ocultarPorPadrao = true } = {}) {
    if (!entrada || typeof entrada !== 'object' || entrada.tipo !== 'acerto') return false;
    if (typeof entrada.valorOculto === 'boolean') return entrada.valorOculto;
    return !!ehMestre && !!ocultarPorPadrao;
}

// Cópia da entrada sem o valor do Acerto (o que um jogador recebe). Devolve a mesma entrada se não há o que esconder.
export function ocultarValorDoAcerto(entrada) {
    if (!entrada || entrada.tipo !== 'acerto' || !entrada.valorOculto) return entrada;
    const copia = { ...entrada };
    CAMPOS_VALOR_DO_ACERTO.forEach(k => { delete copia[k]; });
    // A marca "acerto automático" de cada alvo (core/disputaPoder.js > marcaNaturalAcerto) também entregaria o efeito: sai junto; acertou/errou fica.
    if (Array.isArray(copia.alvosArea)) copia.alvosArea = copia.alvosArea.map(a => { if (!a || (!a.automatico && !a.proibicao)) return a; const { automatico, proibicao, ...resto } = a; return resto; });
    return copia;
}
