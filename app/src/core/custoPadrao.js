// ==========================================
// 💠 CUSTO PADRÃO DAS TÉCNICAS ELEMENTAIS (faixa por categoria)
//
// Cada categoria do Grimório tem uma faixa de custo (% da energia). O custo de uma Técnica sai sozinho
// pela força dela dentro da faixa:
//   • elementos com teto de dados (core/limiteDados.js): pelo dano dos dados (qtd x faces) dentro da faixa de dano do nível,
//     do piso (teto do nível anterior) ao teto. No piso ou abaixo = custo mínimo; no teto (ou acima) = custo máximo.
//   • Magias de Ciclo e Arcanas/Negras: pelo Ciclo (1º = mínimo, 10º = máximo).
//   • categorias sem teto nem Ciclo (Ancestrais, Ki, Nen, Respiração, Portões): pelo teto próprio da técnica
//     (`limiteDados`, que só o Mestre define no formulário); sem ele, pela régua padrão (REGUA_PADRAO_SEM_NIVEL).
//   • categorias de custo único (Artes Marciais, Técnicas de Espada, Zona, Domínio Simples): sempre o mesmo.
// O desconto do Domínio (core/dominios.js) vem DEPOIS, sobre este custo. O Mestre pode marcar uma técnica com
// custo manual (`custoManual: true`) para fugir do padrão. Elementos sem faixa (Neutro, Truques, Aura Pura,
// Projeção de Aura, Reforço Físico, Fusões) continuam com o custo digitado.
// ==========================================
import { normalizarNome } from './polaridade.js';
import { getNivelLimiteDados } from './limiteDados.js';

// `nivel`: id do nível em core/limiteDados.js (o mesmo teto de dados). `energia`: energias aceitas (só informativo).
export const FAIXAS_CUSTO = [
    { id: 'basicos', rotulo: 'Elementos Básicos', min: 1, max: 10, nivel: 'basicos' },
    { id: 'basicos_verdadeiros', rotulo: 'Elementos Básicos Verdadeiros', min: 10, max: 20, nivel: 'basicos_verdadeiros' },
    { id: 'avancados', rotulo: 'Elementos Avançados', min: 20, max: 40, nivel: 'avancados' },
    { id: 'avancados_verdadeiros', rotulo: 'Elementos Avançados Verdadeiros', min: 40, max: 60, nivel: 'avancados_verdadeiros' },
    { id: 'primordiais', rotulo: 'Elementos Primordiais', min: 30, max: 100, nivel: 'primordiais' },
    { id: 'primordiais_verdadeiros', rotulo: 'Elementos Primordiais Verdadeiros', min: 40, max: 100, nivel: 'primordiais_verdadeiros' },
    { id: 'absolutos', rotulo: 'Elementos Primordiais Absolutos', min: 60, max: 100, nivel: 'absolutos' },
    { id: 'astrais', rotulo: 'Elementos Astrais', min: 1, max: 100, nivel: 'astrais', energia: ['pontosVitais', 'pontosMortais'] },
    { id: 'kekkei_genkai', rotulo: 'Kekkei Genkai', min: 25, max: 35, nivel: 'kekkei_genkai' },
    { id: 'kekkei_touta', rotulo: 'Kekkei Touta', min: 45, max: 55, nivel: 'kekkei_touta' },
    { id: 'ciclo', rotulo: 'Magias de Ciclo', min: 10, max: 20, porCiclo: true },
    { id: 'arcanas', rotulo: 'Magias Arcanas/Negras', min: 20, max: 70, porCiclo: true },
    { id: 'ancestrais', rotulo: 'Magias Ancestrais', min: 20, max: 60 },
    { id: 'ki', rotulo: 'Ki', min: 1, max: 80 },
    { id: 'nen', rotulo: 'Nen', min: 30, max: 50 },
    { id: 'respiracao', rotulo: 'Respiração', min: 20, max: 60 },
    { id: 'dominio_simples', rotulo: 'Domínio Simples', min: 40, max: 40 },
    { id: 'artes_marciais', rotulo: 'Artes Marciais', min: 10, max: 10 },
    { id: 'tecnicas_espada', rotulo: 'Técnicas de Espada', min: 10, max: 10 },
    { id: 'zona', rotulo: 'Zona', min: 15, max: 15 },
    { id: 'portoes', rotulo: 'Portões Internos', min: 10, max: 50 }
];

// Régua das categorias sem teto de nível (Ancestrais, Ki, Nen, Respiração, Portões) quando o Mestre não definiu um teto na
// técnica: 750 de dano nos dados = custo máximo (o mesmo teto dos Avançados Verdadeiros e dos Primordiais).
export const REGUA_PADRAO_SEM_NIVEL = 750;

const POR_ID = Object.fromEntries(FAIXAS_CUSTO.map(f => [f.id, f]));
const ANCESTRAIS = ['magia de sangue', 'magia de osso', 'magia de ossos', 'magia draconica', 'magia de borracha', 'magia de espelho', 'magia de sal',
    'magia de alma', 'magia de tremor', 'magia de gravidade', 'magia de tempo', 'magia de equipamento', 'magia de explosao', 'magia espacial',
    'magia de metamorfose', 'magia metamorfose'];

// Ciclo (1..10) de 'Magias de 3º Ciclo' / 'Magias Arcanas/Negra de 3º Ciclo'; null fora disso.
function cicloDoNome(n) {
    const m = /de (\d+)\s*[ºo°]?\s*ciclo$/.exec(n);
    const c = m ? Number(m[1]) : NaN;
    return c >= 1 && c <= 10 ? c : null;
}

// Faixa da categoria de um elemento ('Fogo', 'Gelo Verdadeiro', 'Elemento Madeira', 'Magias de 2º Ciclo', 'Nen'...) ou null.
export function faixaCustoDoElemento(nomeElemento) {
    const n = normalizarNome(nomeElemento).replace(/\s+/g, ' ');
    if (!n || n === 'neutro' || n.includes('truque')) return null;
    if (/^magias arcanas\/negras? de /.test(n)) return cicloDoNome(n) ? POR_ID.arcanas : null;
    if (/^magias de /.test(n)) return cicloDoNome(n) ? POR_ID.ciclo : null;
    if (ANCESTRAIS.includes(n)) return POR_ID.ancestrais;
    if (n === 'ki' || n.startsWith('ki ')) return POR_ID.ki;
    if (n === 'nen' || n.startsWith('nen ')) return POR_ID.nen;
    if (n.startsWith('respiracao')) return POR_ID.respiracao;
    if (n === 'dominio simples') return POR_ID.dominio_simples;
    if (n === 'artes marciais' || n === 'habilidades marciais') return POR_ID.artes_marciais;
    if (n === 'tecnicas de espada') return POR_ID.tecnicas_espada;
    if (n === 'zona') return POR_ID.zona;
    if (/\bportoes? internos?\b|\bportao\b|\bportoes\b/.test(n)) return POR_ID.portoes;
    const nivel = getNivelLimiteDados(nomeElemento);
    return nivel ? (FAIXAS_CUSTO.find(f => f.nivel === nivel.id) || null) : null;
}

const num = (v) => { const x = Number(v); return Number.isFinite(x) ? x : 0; };

// Custo padrão de uma Técnica (objeto com elemento e dados) ou null quando o elemento não tem faixa.
// Aceita os nomes da ficha (dadosExtraQtd/dadosExtraFaces) e os do formulário (dadosQtd/dadosFaces).
// Devolve { custo, faixa, fracao, base: 'fixo'|'dados'|'ciclo', dano, limite, piso, ciclo }.
export function custoPadraoDaTecnica(tecnica) {
    const t = tecnica || {};
    const faixa = faixaCustoDoElemento(t.elemento);
    if (!faixa) return null;
    const montar = (fracao, base, extra = {}) => {
        const f = Math.max(0, Math.min(1, fracao));
        return { custo: Math.round(faixa.min + (faixa.max - faixa.min) * f), faixa, fracao: f, base, dano: 0, limite: null, piso: 0, ciclo: null, ...extra };
    };
    if (faixa.min === faixa.max) return montar(0, 'fixo');
    if (faixa.porCiclo) {
        const ciclo = cicloDoNome(normalizarNome(t.elemento).replace(/\s+/g, ' '));
        return montar((ciclo - 1) / 9, 'ciclo', { ciclo });
    }
    if (faixa.id === 'portoes') {
        // Nº do portão no elemento ("6º Portão") ou no nome da técnica ("6º Portão: Visão"). A ficha: "Portões internos (até o 6) 10%-50%",
        // então do 1º ao 6º sobe de 10% a 50%; do 7º em diante fica nos 50% (o preço desses é o efeito colateral de cada um).
        const ler = (v) => /(\d+)\s*[ºo°]?\s*portao/.exec(normalizarNome(v));
        const m = ler(t.elemento) || ler(t.nome);
        const p = m ? Number(m[1]) : NaN;
        if (p >= 1 && p <= 10) return montar(Math.min(1, (p - 1) / 5), 'ciclo', { ciclo: p });
    }
    const qtd = Math.max(0, Math.floor(num(t.dadosExtraQtd ?? t.dadosQtd)));
    const faces = Math.max(0, Math.floor(num(t.dadosExtraFaces ?? t.dadosFaces)));
    const dano = qtd * faces;
    const nivel = faixa.nivel ? getNivelLimiteDados(t.elemento) : null;
    const proprio = num(t.limiteDados);
    const limite = nivel ? nivel.limite : (proprio > 0 ? proprio : null);
    // Sem teto do nível nem teto do Mestre na técnica: a régua padrão.
    const regua = limite || REGUA_PADRAO_SEM_NIVEL;
    // Com nível: a faixa de dano começa no piso (teto do nível anterior). Abaixo do piso = custo mínimo; no teto = máximo.
    const piso = nivel && num(nivel.piso) > 0 && num(nivel.piso) < regua ? num(nivel.piso) : 0;
    return montar((dano - piso) / (regua - piso), 'dados', { dano, limite: regua, piso });
}

// Custo que a Técnica deve guardar: o padrão quando há faixa e ela não é manual nem de energia Livre; senão o próprio.
export function custoEfetivoPadrao(tecnica) {
    const t = tecnica || {};
    if (t.custoManual || t.energiaCombustao === 'livre') return null;
    const p = custoPadraoDaTecnica(t);
    return p ? p.custo : null;
}

// Custo Máx. que mantém a MARGEM antiga (Custo Máx. − Custo) sobre o custo novo, até 100%: o "dado por energia" e a
// margem de "como Poder" (custoValorMax) continuam valendo. Sem margem antiga (máx. ≤ custo) devolve 0.
export function maxComMargem(novoCusto, custoAntigo, maxAntigo) {
    // Sem custo antigo (só o máximo foi mandado): o máximo vale como está, se ficar acima do custo novo.
    if (!(num(custoAntigo) > 0)) return num(maxAntigo) > num(novoCusto) ? Math.min(100, num(maxAntigo)) : 0;
    const margem = num(maxAntigo) - num(custoAntigo);
    if (!(num(maxAntigo) > 0) || !(margem > 0)) return 0;
    return Math.min(100, Math.round((num(novoCusto) + margem) * 100) / 100);
}

// Aplica o padrão numa lista de Técnicas da ficha (mutável, dentro do Immer). Devolve quantas mudaram.
// Pula as manuais e as de energia Livre; o Custo Máx. acompanha mantendo a margem (maxComMargem).
export function aplicarCustoPadraoNaLista(lista) {
    let mudou = 0;
    (Array.isArray(lista) ? lista : []).forEach((t) => {
        if (!t) return;
        const novo = custoEfetivoPadrao(t);
        if (novo === null || num(t.custoValor) === novo) return;
        const max = maxComMargem(novo, t.custoValor, t.custoValorMax);
        t.custoValor = novo;
        if (max > novo) t.custoValorMax = max; else if (t.custoValorMax !== undefined) t.custoValorMax = 0;
        mudou++;
    });
    return mudou;
}

// Quantas Técnicas da lista estão fora do padrão (para o botão do Mestre).
export function contarForaDoPadrao(lista) {
    return (Array.isArray(lista) ? lista : []).filter((t) => {
        const novo = custoEfetivoPadrao(t);
        return novo !== null && num(t && t.custoValor) !== novo;
    }).length;
}

// Texto da faixa ("1%–10%" ou "40%").
export const textoFaixa = (f) => (f.min === f.max ? `${f.min}%` : `${f.min}%–${f.max}%`);

// Tabela curta para a Sexta-Feira.
export function textoFaixasCusto() {
    return FAIXAS_CUSTO.map(f => `${f.rotulo} ${textoFaixa(f)}`).join(' · ');
}
