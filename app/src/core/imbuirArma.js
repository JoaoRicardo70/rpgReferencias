// ==========================================
// ⚔️ AFINIDADE ELEMENTAL — lógica pura. Com o efeito `imbuir_arma` (base, valor = %), usar uma Técnica ou Habilidade de um elemento com
// uma arma na mão deixa essa % dos dados dela na arma: vira um buff temporário de `dano_dados` nos golpes seguintes com arma.
// Vale até o fim do combate, ou por N turnos com `imbuir_arma_turnos`. Um elemento novo substitui o anterior.
// ==========================================
import { valoresDeEfeitos, montarContextoDeCombate } from './efeitosCondicionais.js';
import { chaveElemento } from './elementos.js';
import { ATRIBUTO_DANO_DADOS, formatarDadoDeDano, lerDadoDeDano } from './danoDados.js';
import { LIMITES_SUPORTE } from './suporte.js';

export const ATRIBUTO_IMBUIR_ARMA = 'imbuir_arma';
export const ATRIBUTO_IMBUIR_TURNOS = 'imbuir_arma_turnos';
export const NOME_ARMA_IMBUIDA = 'Arma imbuída';
export const ID_ARMA_IMBUIDA = 'arma_imbuida';

const SEM_ELEMENTO = ['', 'fisico', 'neutro', 'cinetico'];
const grupos = (h) => [{ qtd: h.dadosQtd, faces: h.dadosFaces }, ...(Array.isArray(h.dadosExtra) ? h.dadosExtra : [])]
    .map(lerDadoDeDano).filter(Boolean);
const media = (h) => grupos(h).reduce((t, d) => t + d.qtd * (d.faces + 1) / 2, 0);

// `habilidades` = as do golpe já montadas (core/configGolpe.js). Devolve null ou { buff, texto }: o buff vai para somarBuffTemporario.
export function imbuirArma(ficha, habilidades) {
    if (!ficha) return null;
    const contexto = montarContextoDeCombate(ficha);
    if (!contexto.temArma && !(contexto.armaTipos || []).length) return null;
    const perc = Math.min(100, Math.max(0, ...valoresDeEfeitos(ficha, ATRIBUTO_IMBUIR_ARMA, { contexto })));
    if (!(perc > 0)) return null;
    // Com mais de uma no golpe, fica a de dados mais fortes.
    const fonte = (Array.isArray(habilidades) ? habilidades : [])
        .filter(h => h && !SEM_ELEMENTO.includes(chaveElemento(h.elemento)) && media(h) > 0)
        .sort((a, b) => media(b) - media(a))[0];
    if (!fonte) return null;
    const dados = grupos(fonte).map(d => formatarDadoDeDano({ qtd: Math.max(1, Math.round(d.qtd * perc / 100)), faces: d.faces }));
    const turnos = Math.floor(Math.max(0, ...valoresDeEfeitos(ficha, ATRIBUTO_IMBUIR_TURNOS, { contexto })));
    const elemento = String(fonte.elemento).trim().slice(0, 30);
    return {
        buff: {
            id: ID_ARMA_IMBUIDA, nome: NOME_ARMA_IMBUIDA, fonte: '',
            efeitos: dados.map(valor => ({ atributo: ATRIBUTO_DANO_DADOS, propriedade: 'base', valor, nome: `${NOME_ARMA_IMBUIDA} (${elemento})`, quando: 'empunhando_arma' })),
            ...(turnos > 0 ? { duracaoModo: 'turnos', duracao: Math.min(LIMITES_SUPORTE.duracaoMax, turnos) } : { duracaoModo: 'combate' }),
        },
        texto: `⚔️ Arma imbuída de ${elemento}: +${dados.join(' +')} nos próximos golpes com arma${turnos > 0 ? ` por ${Math.min(LIMITES_SUPORTE.duracaoMax, turnos)} turno(s)` : ' até o fim do combate'}.`,
    };
}
