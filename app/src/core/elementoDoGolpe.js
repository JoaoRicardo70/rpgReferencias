// ==========================================
// 🌈 ELEMENTO DO GOLPE — lógica pura. Quando quem ataca não escolhe o elemento, vale o da Técnica equipada (ou da Habilidade de
// Ataque/Infusão) que entra no golpe, com a versão Verdadeira; sem nenhuma, o da arma imbuída. Com mais de um elemento, o de maior nível
// (core/limiteDados.js); empate = o primeiro. Devolve o id de ELEMENTOS_DO_GOLPE, ou 'fisico'.
// ==========================================
import { idElementoDoGolpe } from './elementos.js';
import { getNivelLimiteDados } from './limiteDados.js';
import { elementoDaArmaImbuida } from './vantagemElemental.js';
import { ID_ARMA_IMBUIDA } from './imbuirArma.js';
import { buffsTemporariosDaFicha } from './suporte.js';

export const SEM_ELEMENTO = 'fisico';
const lista = (v) => (Array.isArray(v) ? v : []);

export function detectarElementoDoGolpe({ poderes, tecnicas, ficha = null, comArma = false } = {}) {
    const candidatos = [
        ...lista(tecnicas).filter(Boolean).map(t => t.elemento),
        ...lista(poderes).filter(p => p && (p.uso === 'ataque' || p.uso === 'infusao') && String(p.vertente || '').toLowerCase().includes('elemental')).map(p => p.elemento),
    ].map(idElementoDoGolpe).filter(id => id && id !== SEM_ELEMENTO);
    if (candidatos.length > 0) {
        const limite = (id) => (getNivelLimiteDados(id) || { limite: 0 }).limite;
        return candidatos.reduce((melhor, id) => (limite(id) > limite(melhor) ? id : melhor));
    }
    if (!comArma) return SEM_ELEMENTO;
    const buff = buffsTemporariosDaFicha(ficha).find(b => b.id === ID_ARMA_IMBUIDA);
    return idElementoDoGolpe(elementoDaArmaImbuida(buff)) || SEM_ELEMENTO;
}
