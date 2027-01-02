// ==========================================
// 🖥️ SEXTA-FEIRA NA TELA — lógica pura.
//
// A ferramenta abrir_na_tela muda a tela de QUEM PERGUNTA, na hora: abre uma aba do app (e a página certa dela) ou
// um poder, Técnica Elemental ou item da própria ficha (o item pisca, como depois de montar — core/destaqueSexta.js).
// A navegação de verdade fica com quem chama (`acoes.navegar`): na gaveta lateral ela acontece na hora; na aba
// Oráculo, só quando a resposta termina (sair da aba no meio cortaria a resposta), e a conversa continua na gaveta.
// ==========================================
import { destinoDoDestaque } from './destaqueSexta.js';

// Páginas do Grimório (components/Ficha Def/Grimorio.jsx) e da Ficha Definitiva (Marcados.jsx).
export const PAGINAS_GRIMORIO = { poderes: 1, elementos: 2, estados: 3 };
export const PAGINAS_FICHA = { identidade: 1, analise: 2, dominios: 3, classificacao: 4, arsenal: 5, relicario: 5, pactos: 6, ajustes: 7, combate: 8 };
// Seções da aba Lore do Mundo (components/compendio/CompendioPanel.jsx); "supremo" = Grimório Supremo (seção registro).
export const SECOES_LORE = { classes: 'classes', grands: 'grands', condicoes: 'condicoes', elementos: 'elementos', regras: 'regras', supremo: 'registro', registro: 'registro', itens: 'itens', catalogo: 'itens' };
const NOMES_SECOES_LORE = { classes: 'Classes', grands: 'Grands', condicoes: 'Condições', elementos: 'Elementos', regras: 'Regras', registro: 'Grimório Supremo', itens: 'Catálogo de Itens' };
const NOMES_PAGINAS_FICHA = ['Identidade', 'Análise de Poder', 'Domínios', 'Classificação', 'Relicário (Arsenal)', 'Pactos', 'Ajustes', 'Combate'];
const NOMES_PAGINAS_GRIMORIO = ['Poderes', 'Elementos', 'Estados'];

// A aba Oráculo fica de fora: abrir a própria conversa por cima da gaveta cortaria a resposta.
export const DESTINOS_TELA = {
    ficha: { aba: 'aba-Ficha Def', rotulo: 'Ficha Definitiva' },
    grimorio: { aba: 'aba-grimorio', rotulo: 'Grimório' },
    arsenal: { aba: 'aba-Ficha Def', paginaFicha: 5, rotulo: 'Arsenal (Ficha › Relicário)' },
    combos: { aba: 'aba-Ficha Def', paginaFicha: 8, capituloFicha: 'combos', rotulo: 'Combos e Follow Ups (Ficha › Combate)' },
    combate: { aba: 'aba-combate', rotulo: 'Combate' },
    mapa: { aba: 'aba-mapa', rotulo: 'Mapa' },
    feed: { aba: 'aba-log', rotulo: 'Feed e Log' },
    lore: { aba: 'aba-compendio', rotulo: 'Lore do Mundo' },
    supremo: { aba: 'aba-compendio', secaoCompendio: 'registro', rotulo: 'Grimório Supremo (Lore do Mundo)' },
    itens: { aba: 'aba-compendio', secaoCompendio: 'itens', rotulo: 'Catálogo de Itens (Lore do Mundo)' },
    comunicacao: { aba: 'aba-comunicacao', rotulo: 'Comunicação' },
    perfil: { aba: 'aba-perfil', rotulo: 'Perfil' },
    config: { aba: 'aba-config', rotulo: 'Configurações' },
    mestre: { aba: 'aba-mestre', rotulo: 'Painel do Mestre', soMestre: true },
};
const IDS_DESTINOS = Object.keys(DESTINOS_TELA);

export const DECLARACOES_TELA = [
    {
        name: 'abrir_na_tela',
        description: 'Muda a tela de quem pergunta, na hora: abre uma aba do app (e a página certa dela) ou abre e destaca um poder, Técnica Elemental ou item da PRÓPRIA ficha. Use sempre que pedirem para abrir, ir para, mudar para ou mostrar uma aba, página ou algo da ficha.',
        parameters: {
            type: 'OBJECT',
            properties: {
                destino: { type: 'STRING', enum: IDS_DESTINOS, description: 'Aba do app ("combos" = Combos e Follow Ups; "supremo" = Grimório Supremo; "itens" = Catálogo de Itens, com pedidos ao Mestre, Forja e troca). "mestre" é só do Mestre. Pode ficar vazio quando "item" for informado.' },
                pagina: { type: 'STRING', description: 'Opcional. Grimório: poderes, elementos ou estados. Ficha: identidade, analise, dominios, classificacao, arsenal, pactos, ajustes ou combate (ou o número de 1 a 8). Lore: classes, grands, condicoes, elementos, regras ou supremo.' },
                item: { type: 'STRING', description: 'Opcional: nome de um poder, Técnica Elemental, item, Combo ou Follow Up da ficha de quem pergunta, para abrir onde ele fica e destacá-lo.' },
            },
        },
    },
];
export const NOMES_TELA = DECLARACOES_TELA.map(d => d.name);

const normalizar = (s) => String(s || '').trim().toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g, '');
const comoLista = (v) => (Array.isArray(v) ? v : (v && typeof v === 'object' ? Object.values(v) : [])).filter(x => x && typeof x === 'object');

// Página pedida ("elementos", "Página 5", "5") → número, ou null. `mapa`: nome → número.
function lerPagina(valor, mapa, total) {
    const v = normalizar(valor).replace(/^pagina\s*/, '').replace(/[^a-z0-9]/g, '');
    if (!v) return null;
    if (/^\d+$/.test(v)) { const n = Number(v); return n >= 1 && n <= total ? n : null; }
    const chave = Object.keys(mapa).find(k => k === v || k.startsWith(v) || v.startsWith(k));
    return chave ? mapa[chave] : null;
}

// Poder, Técnica, item, Combo ou Follow Up da própria ficha pelo nome (exato; senão um parcial único entre todos).
export function acharNaFicha(ficha, nome) {
    const alvo = normalizar(nome);
    if (!ficha || !alvo) return null;
    const candidatos = [];
    ['poderes', 'ataquesElementais', 'inventario', 'combos', 'followUps'].forEach((campo) => {
        comoLista(ficha[campo]).forEach((item) => { if (item.nome && item.id !== undefined && item.id !== null) candidatos.push({ campo, item }); });
    });
    const exato = candidatos.find(c => normalizar(c.item.nome) === alvo);
    if (exato) return exato;
    const parciais = candidatos.filter(c => normalizar(c.item.nome).includes(alvo));
    return parciais.length === 1 ? parciais[0] : null;
}

// Pedido → { aba, paginaFicha?, paginaGrimorio?, destaque?: { campo, id }, rotulo } ou { erro }.
// `estado`: { isMestre, minhaFicha } — sem ficha (dados da mesa desligados) não procura itens.
export function resolverDestinoTela(args, estado = {}) {
    const a = args || {};
    if (a.item) {
        if (!estado.minhaFicha) return { erro: 'Com os dados da mesa desligados eu não procuro itens da ficha: peça a aba ou a página.' };
        const achado = acharNaFicha(estado.minhaFicha, a.item);
        if (!achado) return { erro: `Não achei "${a.item}" entre os poderes, Técnicas, itens, Combos e Follow Ups da sua ficha (ou há mais de um com esse nome).` };
        const destino = destinoDoDestaque(achado.campo);
        if (!destino) return { erro: 'Não sei onde isso fica na tela.' };
        const onde = destino.paginaFicha ? (destino.capituloFicha === 'combos' ? 'Ficha › Combos' : 'Arsenal') : `Grimório › ${NOMES_PAGINAS_GRIMORIO[destino.paginaGrimorio - 1]}`;
        return { ...destino, destaque: { campo: achado.campo, id: achado.item.id }, rotulo: `${achado.item.nome} (${onde})` };
    }
    const id = normalizar(a.destino);
    const base = DESTINOS_TELA[id];
    if (!base) return { erro: `Destinos válidos: ${IDS_DESTINOS.join(', ')}.` };
    if (base.soMestre && !estado.isMestre) return { erro: 'Só o Mestre tem essa aba.' };
    const { soMestre, ...destino } = base;
    if (a.pagina && id === 'grimorio') {
        const p = lerPagina(a.pagina, PAGINAS_GRIMORIO, 3);
        if (!p) return { erro: 'Páginas do Grimório: poderes, elementos ou estados.' };
        return { ...destino, paginaGrimorio: p, rotulo: `Grimório › ${NOMES_PAGINAS_GRIMORIO[p - 1]}` };
    }
    if (a.pagina && id === 'lore') {
        // Aceita singular, plural e nomes do jeito que se fala ("condição", "Grimório Supremo", "modelos").
        const chave = normalizar(a.pagina).replace(/[^a-z]/g, '');
        const raiz = (t) => t.replace(/(coes|cao)$/, 'c').replace(/s$/, '');
        const secao = /supremo|registro|modelo/.test(chave) ? 'registro'
            : /^(?:itens|item|catalogo)|forja/.test(chave) ? 'itens'
            : SECOES_LORE[chave] || SECOES_LORE[Object.keys(SECOES_LORE).find(k => chave.length >= 3 && (k.startsWith(chave) || raiz(k) === raiz(chave))) || ''];
        if (!secao) return { erro: 'Seções da Lore: classes, grands, condicoes, elementos, regras, supremo ou itens.' };
        return { ...destino, secaoCompendio: secao, rotulo: `Lore do Mundo › ${NOMES_SECOES_LORE[secao]}` };
    }
    if (a.pagina && id === 'ficha') {
        const p = lerPagina(a.pagina, PAGINAS_FICHA, 8);
        if (!p) return { erro: 'Páginas da Ficha: identidade, analise, dominios, classificacao, arsenal, pactos, ajustes ou combate (1 a 8).' };
        return { ...destino, paginaFicha: p, rotulo: `Ficha › ${NOMES_PAGINAS_FICHA[p - 1]}` };
    }
    // Página do Grimório ou da Ficha pedida com outra aba (ex.: "mestre" + "elementos"): avisa em vez de abrir a aba errada
    // dizendo que deu certo. A própria aba com o mesmo nome (destino "combate", página "combate") continua valendo.
    const nomePagina = normalizar(a.pagina).replace(/^pagina\s*/, '').replace(/[^a-z0-9]/g, '');
    if (nomePagina.length >= 3 && !/^\d+$/.test(nomePagina) && !destino.paginaFicha && !nomePagina.startsWith(id) && !id.startsWith(nomePagina)) {
        // Só o nome exato de uma página (nada de "est" virar Estados): é um aviso, não pode barrar pedido que funcionava.
        const doGrimorio = Object.prototype.hasOwnProperty.call(PAGINAS_GRIMORIO, nomePagina);
        const daFicha = Object.prototype.hasOwnProperty.call(PAGINAS_FICHA, nomePagina);
        if (doGrimorio || daFicha) {
            return { erro: `A página "${a.pagina}" não fica em ${destino.rotulo}: é ${doGrimorio ? 'do Grimório (destino "grimorio")' : 'da Ficha (destino "ficha")'}. Chame de novo com esse destino.` };
        }
    }
    return destino;
}

// `acoes.navegar(destino)` → 'agora' | 'depois' (a aba Oráculo espera a resposta terminar) | false.
export function executarAcaoTela(nome, args, estado = {}, acoes = {}) {
    try {
        if (!NOMES_TELA.includes(nome)) return { erro: `Ferramenta desconhecida: ${nome}` };
        const destino = resolverDestinoTela(args, estado);
        if (destino.erro) return destino;
        if (typeof acoes.navegar !== 'function') return { erro: 'Não consigo mexer na tela agora.' };
        const quando = acoes.navegar(destino);
        if (!quando) return { erro: 'Não consegui mudar a tela agora.' };
        return {
            ok: true, aberto: destino.rotulo,
            instrucao: quando === 'depois'
                ? 'Diga em poucas palavras que vai abrir assim que terminar de responder (a conversa continua na gaveta lateral).'
                : 'Diga em poucas palavras o que abriu.',
        };
    } catch (err) {
        return { erro: `Falha ao mudar a tela (${err?.message || 'erro desconhecido'}).` };
    }
}

// Pedidos de página (Grimório) só valem por alguns segundos: abrir a aba dias depois não volta para a página pedida.
export const VALIDADE_PEDIDO_PAGINA = 5000; // ms
export function pedidoDePaginaValido(pedido, agora = Date.now()) {
    return !!(pedido && Number(pedido.pagina) >= 1 && Number(pedido.em) > 0 && agora - Number(pedido.em) <= VALIDADE_PEDIDO_PAGINA);
}
// O mesmo para a seção da Lore do Mundo ({ secao, em }).
const SECOES_COMPENDIO_VALIDAS = ['classes', 'grands', 'condicoes', 'elementos', 'regras', 'registro', 'itens'];
export function pedidoDeSecaoValido(pedido, agora = Date.now()) {
    return !!(pedido && SECOES_COMPENDIO_VALIDAS.includes(pedido.secao) && Number(pedido.em) > 0 && agora - Number(pedido.em) <= VALIDADE_PEDIDO_PAGINA);
}
