// ==========================================
// 🎯 INDESVIÁVEL E IMBLOQUEÁVEL — lógica pura. Duas marcas simples do golpe (caixas), sem precisar montar o efeito `acerto_automatico`:
//   indesviavel  = acerta quem escolhe Esquiva;  imbloqueavel = acerta quem escolhe Bloqueio;  as duas = sempre acerta.
// Ficam no item (Habilidade, Técnica Elemental, arma) ou valem só no golpe da vez (caixas da rolagem do Acerto, nunca gravadas na ficha).
// Quem defende só descobre depois de escolher (core/escolhaDefesa.js). Quem decide o acerto é core/efeitosCondicionais.js > temAcertoAutomatico.
// ==========================================
import { fontesDoGolpe } from './fontesDoGolpe.js';
import { itemAnulado } from './anulacao.js';

export const MARCAS_SEM_DEFESA = [
    { campo: 'indesviavel', defesa: 'evasiva', rotulo: 'Indesviável', dica: 'Acerta se o alvo escolher Esquiva. Ele só descobre depois de escolher.' },
    { campo: 'imbloqueavel', defesa: 'resistencia', rotulo: 'Imbloqueável', dica: 'Acerta se o alvo escolher Bloqueio. Ele só descobre depois de escolher.' },
];

// Só as marcas ligadas: { indesviavel: true } (vazio = nenhuma; false nunca é gravado).
export const lerSemDefesa = (o) => Object.fromEntries(MARCAS_SEM_DEFESA.filter(m => o && o[m.campo] === true).map(m => [m.campo, true]));

// Grava no objeto (rascunho Immer ou item novo) só as marcas ligadas e apaga as outras.
export function aplicarSemDefesa(objeto, marcas) {
    const limpas = lerSemDefesa(marcas);
    MARCAS_SEM_DEFESA.forEach(({ campo }) => { if (limpas[campo]) objeto[campo] = true; else delete objeto[campo]; });
    return objeto;
}

export const textoSemDefesa = (o) => MARCAS_SEM_DEFESA.filter(m => o && o[m.campo] === true).map(m => m.rotulo).join(' e ');

// As marcas do golpe que `ficha` dá agora: Habilidades ligadas, Técnicas e armas equipadas, mais as da vez (`daVez`).
export function semDefesaDoGolpe(ficha, daVez = null) {
    const { poderes, tecnicas } = fontesDoGolpe(ficha);
    const armas = (Array.isArray(ficha?.inventario) ? ficha.inventario : []).filter(i => i && i.equipado && i.tipo === 'arma' && !itemAnulado(ficha, 'inventario', i.id));
    return Object.assign({}, ...[...poderes, ...tecnicas, ...armas, daVez].map(lerSemDefesa));
}

// O golpe acerta sozinho contra esta defesa ('evasiva' | 'resistencia')? Sem saber a defesa, só se tiver as duas marcas.
export function ignoraADefesa(ficha, defesa, daVez = null) {
    const marcas = semDefesaDoGolpe(ficha, daVez);
    const alvo = MARCAS_SEM_DEFESA.find(m => m.defesa === defesa);
    return alvo ? !!marcas[alvo.campo] : MARCAS_SEM_DEFESA.every(m => marcas[m.campo]);
}
