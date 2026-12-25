// ==========================================
// 🧘 CUSTO DE CONCENTRAR OS SENTIDOS — lógica pura (a busca por ilusões fica em core/ilusoes.js > aoSeConcentrar).
// Custa 1 Ação. Efeitos de quem se concentra (BASE, valor 1; aceitam "quando", então podem valer só em certos casos):
//   concentrar_bonus → custa Ação Bônus · concentrar_livre → Ação Livre (não gasta nada). Com os dois, vale o mais barato.
// ==========================================
import { valoresDeEfeitos, montarContextoDeCombate } from './efeitosCondicionais.js';

// { tipo: 'padrao' | 'bonus' | null (livre), rotulo }
export function custoDeConcentrar(ficha) {
    const contexto = montarContextoDeCombate(ficha);
    const tem = (atributo) => valoresDeEfeitos(ficha, atributo, { contexto }).some(v => Number(v) > 0);
    if (tem('concentrar_livre')) return { tipo: null, rotulo: 'Ação Livre' };
    if (tem('concentrar_bonus')) return { tipo: 'bonus', rotulo: 'Ação Bônus' };
    return { tipo: 'padrao', rotulo: 'Ação' };
}
