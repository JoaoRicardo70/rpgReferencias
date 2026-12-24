// ==========================================
// 🥷 DIFÍCIL DE DETECTAR — lógica pura. Efeito `dificil_de_detectar` (propriedade BASE; o valor é quantas desvantagens): quem rola Percepção
// contra o portador rola com desvantagem (Zetsu). Vale na aba Testes, contra o alvo escolhido, e no teste de um contra o outro dos estados.
// ==========================================
import { valoresDeEfeitos, montarContextoDeCombate } from './efeitosCondicionais.js';

export const ATRIBUTO_DIFICIL_DETECTAR = 'dificil_de_detectar';
export const TESTES_DE_DETECCAO = ['percepcao'];
export const LIMITE_DIFICIL_DETECTAR = 10;

export function desvantagemParaDetectar(fichaAlvo, testeId = 'percepcao') {
    if (!fichaAlvo || typeof fichaAlvo !== 'object' || !TESTES_DE_DETECCAO.includes(testeId)) return 0;
    const maior = Math.max(0, ...valoresDeEfeitos(fichaAlvo, ATRIBUTO_DIFICIL_DETECTAR, { contexto: montarContextoDeCombate(fichaAlvo) }).map(v => Math.floor(Number(v)) || 0));
    return Math.min(LIMITE_DIFICIL_DETECTAR, maior);
}
