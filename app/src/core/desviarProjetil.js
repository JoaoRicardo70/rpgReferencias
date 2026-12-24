// ==========================================
// 🏹 DESVIAR DE PROJÉTIL — lógica pura. Efeito `desviar_projetil` (propriedade BASE; o valor é a dificuldade): atingido por um golpe à
// distância, o portador rola Destreza; se passar, o golpe erra (Sexto Sentido). Não vale em golpe que acerta sozinho nem para quem está
// imobilizado ou incapacitado. O teste é rolado ao publicar o Acerto (services/escolhaDefesa.js).
// ==========================================
import { valoresDeEfeitos, montarContextoDeCombate } from './efeitosCondicionais.js';
import { TIPO_GOLPE_PROJETIL, tipoDoGolpeDaFicha } from './tipoGolpe.js';
import { semComoEsquivar } from './evasao.js';
import { rolarTeste } from './testesFicha.js';

export const ATRIBUTO_DESVIAR_PROJETIL = 'desviar_projetil';

// A menor dificuldade entre os efeitos em vigor (0 = não desvia).
export function dificuldadeDoDesvio(ficha) {
    if (!ficha || typeof ficha !== 'object' || semComoEsquivar(ficha)) return 0;
    const cds = valoresDeEfeitos(ficha, ATRIBUTO_DESVIAR_PROJETIL, { contexto: montarContextoDeCombate(ficha) }).map(v => Math.floor(Number(v)) || 0).filter(v => v > 0);
    return cds.length ? Math.min(...cds) : 0;
}

// Rola o desvio de quem foi atingido. null = não há o que rolar; senão true/false.
export function tentarDesviar(fichaAlvo, fichaAtacante, { rolar } = {}) {
    const cd = dificuldadeDoDesvio(fichaAlvo);
    if (!cd || tipoDoGolpeDaFicha(fichaAtacante) !== TIPO_GOLPE_PROJETIL) return null;
    const r = rolarTeste(fichaAlvo, 'destreza', rolar ? { rolar } : {});
    return !!r && r.total >= cd;
}
