// ==========================================
// 📦 PACOTES PRONTOS DE TÉCNICAS (lógica pura). Transcrições de fichas (ex.: as abas de elementos do Natsu) que vêm junto com o
// app, para o Mestre pôr no Grimório Supremo como modelos (sem dono) e/ou entregar todas a um personagem com um clique.
// O texto bruto está no formato do Círculo de Invocação (core/importadorTecnicas.js) e passa pela mesma validação: tetos de dados,
// estados, custo padrão da categoria (core/custoPadrao.js) etc.
// ==========================================
import natsuElementos from './pacotes/natsuElementos.json';
import natsuCorpo from './pacotes/natsuCorpo.json';
import natsuMana from './pacotes/natsuMana.json';
import natsuChakra from './pacotes/natsuChakra.json';
import natsuAura from './pacotes/natsuAura.json';
import { prepararImportacaoTecnicas, montarTecnicaFinal } from './importadorTecnicas.js';
import { listarModelos, limparParaModelo, LIMITE_DESCRICAO_MODELO } from './modelosCapacidade.js';
import { TIPO_TECNICA } from './ensinar.js';
import { custoPadraoDaTecnica } from './custoPadrao.js';

export const PACOTES_TECNICAS = [
    {
        id: 'natsu-elementos',
        rotulo: 'Elementos do Natsu',
        descricao: 'Técnicas das abas de elementos da ficha do Natsu: Básicos, Avançados, Primordiais, Astrais e as compostas.',
        bruto: natsuElementos.ataquesElementais,
    },
    { id: 'natsu-corpo', rotulo: 'Corpo do Natsu', descricao: 'Artes Marciais, Técnicas de Espada, Zona, os 10 Portões Internos e os 4 níveis do Kaio-Ken.', bruto: natsuCorpo.ataquesElementais },
    { id: 'natsu-mana', rotulo: 'Mana do Natsu', descricao: 'Magias de Ciclo (do Truque ao 10º), Magias Arcanas/Negras e Magias Ancestrais (Equipamento, Gravidade, Tempo, Ossos...).', bruto: natsuMana.ataquesElementais },
    { id: 'natsu-chakra', rotulo: 'Chakra do Natsu', descricao: 'Clones das Sombras, os Kekkei Genkai e os Kekkei Touta.', bruto: natsuChakra.ataquesElementais },
    { id: 'natsu-aura', rotulo: 'Aura do Natsu', descricao: 'Ki, Domínio Simples, Nen (princípios e tipos), Auras, Materialização e as Respirações com seus golpes.', bruto: natsuAura.ataquesElementais },
];

const chave = (v) => String(v || '').trim().toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g, '');

// As técnicas de um pacote já no formato de ficha.ataquesElementais (sem id). Só as válidas.
// `golpes` (só no pacote): técnica de vários golpes (ex.: 10 espadas de 10d6). O custo padrão olharia um golpe só e sairia barato
// demais; aqui ele é calculado pelo TOTAL dos golpes e fica como custo manual (o formulário e o "aplicar padrão" não o desfazem).
export function tecnicasDoPacote(pacote) {
    const bruto = pacote && Array.isArray(pacote.bruto) ? pacote.bruto : [];
    const elementos = [...new Set(bruto.map(t => t && t.elemento).filter(Boolean))];
    return prepararImportacaoTecnicas(bruto, { elementos, elementoPadrao: 'Neutro' }, 1)
        .map((it, i) => ({ it, golpes: Number(bruto[i] && bruto[i].golpes) || 1, manual: Number(bruto[i] && bruto[i].custoManualPacote) }))
        .filter(({ it }) => it.valido && it.objeto && String(it.objeto.nome || '').trim())
        .map(({ it, golpes, manual }) => {
            const { id, ...resto } = montarTecnicaFinal(it.objeto, undefined); // eslint-disable-line no-unused-vars
            // `custoManualPacote` (só no pacote): custo que a ficha fixa (ex.: Kaio-Ken 20% custa 20%), fora do padrão da categoria.
            if (manual > 0 && manual <= 100) {
                resto.custoValor = manual;
                resto.custoManual = true;
            } else if (golpes > 1 && resto.energiaCombustao !== 'livre') {
                const p = custoPadraoDaTecnica({ ...resto, dadosExtraQtd: Math.round((Number(resto.dadosExtraQtd) || 0) * golpes) });
                if (p) {
                    resto.custoValor = p.custo;
                    resto.custoManual = true;
                    resto.notasIA = `${resto.notasIA ? `${resto.notasIA}\n` : ''}Custo pelo total dos golpes (${golpes}x): ${p.custo}%.`;
                }
            }
            return resto;
        });
}

// Quais ainda não existem como modelo (mesmo nome) no Grimório Supremo.
// Um Set só dos nomes (no tamanho gravado no modelo), em vez de varrer os modelos para cada técnica.
export function tecnicasForaDosModelos(tecnicas, modelos) {
    const nomes = new Set(listarModelos(modelos).filter(m => m.tipo === TIPO_TECNICA).map(m => chaveModelo(m.item.nome)));
    return (Array.isArray(tecnicas) ? tecnicas : []).filter(t => !nomes.has(chaveModelo(t.nome)));
}
const chaveModelo = (v) => String(v || '').trim().slice(0, 60).trim().toLowerCase();

// Modelos do pacote que já existem (mesmo nome) mas ficaram diferentes do pacote (ex.: o dano foi ajustado depois).
// Devolve [{ tecnica, modelo }] para "Atualizar modelos".
export function modelosDesatualizados(tecnicas, modelos) {
    const porNome = new Map(listarModelos(modelos).filter(m => m.tipo === TIPO_TECNICA).map(m => [chaveModelo(m.item.nome), m]));
    // Compara o item inteiro, já limpo do jeito que vai para o modelo (qualquer campo do pacote que mudar conta).
    const ordenar = (v) => (Array.isArray(v) ? v.map(ordenar) : v && typeof v === 'object' ? Object.fromEntries(Object.keys(v).sort().map(k => [k, ordenar(v[k])])) : v);
    const campos = (o) => JSON.stringify(ordenar(limparParaModelo(o, TIPO_TECNICA)));
    return (Array.isArray(tecnicas) ? tecnicas : []).map((t) => {
        const modelo = porNome.get(chaveModelo(t.nome));
        if (!modelo) return null;
        const esperado = itemParaModelo(t);
        return campos(modelo.item) === campos({ ...esperado, nome: modelo.item.nome }) ? null : { tecnica: t, modelo };
    }).filter(Boolean);
}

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
