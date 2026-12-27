// ==========================================
// 📦 PACOTES PRONTOS DE TÉCNICAS (lógica pura). Transcrições de fichas (ex.: as abas de elementos do Natsu) que vêm junto com o
// app, para o Mestre pôr no Grimório Supremo como modelos (sem dono) e/ou entregar todas a um personagem com um clique.
// O texto bruto está no formato do Círculo de Invocação (core/importadorTecnicas.js) e passa pela mesma validação: tetos de dados,
// estados, custo padrão da categoria (core/custoPadrao.js) etc.
// ==========================================
import natsuElementos from './pacotes/natsuElementos.json';
import { prepararImportacaoTecnicas, montarTecnicaFinal } from './importadorTecnicas.js';
import { listarModelos, LIMITE_DESCRICAO_MODELO } from './modelosCapacidade.js';
import { TIPO_TECNICA } from './ensinar.js';

export const PACOTES_TECNICAS = [
    {
        id: 'natsu-elementos',
        rotulo: 'Elementos do Natsu',
        descricao: 'Técnicas das abas de elementos da ficha do Natsu: Básicos, Avançados, Primordiais, Astrais e as compostas.',
        bruto: natsuElementos.ataquesElementais,
    },
];

const chave = (v) => String(v || '').trim().toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g, '');

// As técnicas de um pacote já no formato de ficha.ataquesElementais (sem id). Só as válidas.
export function tecnicasDoPacote(pacote) {
    const bruto = pacote && Array.isArray(pacote.bruto) ? pacote.bruto : [];
    const elementos = [...new Set(bruto.map(t => t && t.elemento).filter(Boolean))];
    return prepararImportacaoTecnicas(bruto, { elementos, elementoPadrao: 'Neutro' }, 1)
        .filter(it => it.valido && it.objeto && String(it.objeto.nome || '').trim())
        .map(it => { const { id, ...resto } = montarTecnicaFinal(it.objeto, undefined); return resto; }); // eslint-disable-line no-unused-vars
}

// Quais ainda não existem como modelo (mesmo nome) no Grimório Supremo.
// Um Set só dos nomes (no tamanho gravado no modelo), em vez de varrer os modelos para cada técnica.
export function tecnicasForaDosModelos(tecnicas, modelos) {
    const nomes = new Set(listarModelos(modelos).filter(m => m.tipo === TIPO_TECNICA).map(m => chaveModelo(m.item.nome)));
    return (Array.isArray(tecnicas) ? tecnicas : []).filter(t => !nomes.has(chaveModelo(t.nome)));
}
const chaveModelo = (v) => String(v || '').trim().slice(0, 60).trim().toLowerCase();

// O modelo genérico tira as notas do dono (notasIA): as regras extras da transcrição vão para o fim da descrição, para não se perderem.
export function itemParaModelo(tecnica) {
    const t = JSON.parse(JSON.stringify(tecnica || {}));
    const notas = String(t.notasIA || '').trim();
    if (notas && !String(t.descricao || '').includes(notas)) t.descricao = `${String(t.descricao || '').trim()}\n\n📝 ${notas}`.slice(0, LIMITE_DESCRICAO_MODELO);
    return t;
}

// Quais a ficha ainda não tem (mesmo nome no mesmo elemento).
export function tecnicasForaDaFicha(ficha, tecnicas) {
    const tem = new Set((ficha && Array.isArray(ficha.ataquesElementais) ? ficha.ataquesElementais : [])
        .map(t => `${chave(t && t.elemento)}|${chave(t && t.nome)}`));
    return (Array.isArray(tecnicas) ? tecnicas : []).filter(t => !tem.has(`${chave(t.elemento)}|${chave(t.nome)}`));
}

// Entrega na ficha (mutável, dentro do Immer) as que ela ainda não tem. Devolve quantas entraram.
export function adicionarPacoteNaFicha(ficha, tecnicas, prefixoId = `pac_${Date.now()}`) {
    if (!ficha) return 0;
    const faltam = tecnicasForaDaFicha(ficha, tecnicas);
    if (!Array.isArray(ficha.ataquesElementais)) ficha.ataquesElementais = [];
    faltam.forEach((t, i) => { ficha.ataquesElementais.push({ ...JSON.parse(JSON.stringify(t)), id: `${prefixoId}_${i}`, equipado: false }); });
    return faltam.length;
}
