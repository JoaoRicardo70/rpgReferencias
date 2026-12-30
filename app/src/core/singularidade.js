// ==========================================
// 🌌 A SINGULARIDADE (Grau 0) — lógica pura. Ela contém tudo o que existe dentro e fora do universo do RPG; o portador só
// alcança a parte que o ACESSO (%) liberou. Nada aqui é cópia: o que entra é técnica do próprio portador.
//   • Acesso: de 5 em 5% (só o Mestre mexe). Até 75% cada 5% vale 5%; depois, cada 5% vale um salto de 25% (100% = 200 efetivo).
//   • Despertares: 1 a cada 5% efetivo (10% = 2; 75% = 15; 100% = 40). Cada um desbloqueia, de vez, um item do Arquivo.
//   • Marcos: Infinities a partir de 50%; outras Singularidades e Poderes extrauniversais a partir de 75%.
//   • Arquivo: o que o portador conhece. Capacidade usada na luta em que ele está entra como "visto" (pendente) e o Mestre
//     confirma; o Mestre também escreve entradas livres (coisas que não estão em nenhuma ficha).
//   • Expansões de Domínio: toda Expansão que o portador VÊ aberta (na cena dele) entra no Arquivo já conhecida e desbloqueia sem
//     gastar Despertar. Usa sozinha ou junto com o Réquiem da Singularidade (as Expansões do mesmo dono não disputam entre si).
//   • Redução automática: o divisor de Poder passa a seguir o acesso, calibrado no divisor que a ficha já usava.
// Dados: ficha.hierarquia.singularidadeAcesso, ficha.hierarquia.singularidadeReducao = { ligada, acessoRef, divisorRef },
//        ficha.singularidade = { arquivo: [entrada], marcoVisto }, item desbloqueado com `despertarSingularidade: { entradaId, em }`.
// ==========================================
import { categoriaDoPoderFicha, idCategoriaPoder, infoCategoriaPoder } from './categoriasPoder.js';
import { expansoesAbertas, fichaDentro } from './expansaoDominio.js';
import { getPosicaoEntidade } from './alcance.js';
import { prepararItemEnsinado } from './ensinar.js';
import { aplicarExcecaoRaca } from './racas.js';

export const LIMITE_ARQUIVO = 300;
export const LIMITE_PENDENTES = 60;
export const LIMITE_CAPACIDADES_GOLPE = 12;
export const TIPO_ENTRADA_PODER = 'poder';
export { TIPO_ENTRADA_TECNICA } from './singularidadeAcesso.js';
export {
    PASSO_ACESSO, MARCO_SALTO, FATOR_SALTO, MARCO_INFINITY, MARCO_EXTRA, ACESSO_EFETIVO_MAX, MARCOS_SINGULARIDADE,
    ehASingularidade, acessoDaSingularidade, normalizarAcesso, acessoEfetivo, despertaresTotais, itensDesbloqueados,
    resumoDespertares, proximoDegrau, motivoMarco, divisorIndividualDaFicha, ligarReducaoAutomatica, desligarReducaoAutomatica, desbloqueioGratis,
} from './singularidadeAcesso.js';
import { TIPO_ENTRADA_TECNICA, PASSO_ACESSO, ehASingularidade, itensDesbloqueados, resumoDespertares, motivoMarco } from './singularidadeAcesso.js';

const texto = (v) => String(v == null ? '' : v).trim();
const comoLista = (v) => (Array.isArray(v) ? v : (v && typeof v === 'object' ? Object.values(v) : [])).filter(Boolean);
const limparChave = (v) => texto(v).replace(/[.#$[\]/]/g, '_');

// ---------- Arquivo ----------

export function arquivoDaSingularidade(ficha) {
    return comoLista(ficha?.singularidade?.arquivo).filter(e => e && typeof e === 'object' && texto(e.id) && texto(e.nome));
}

const garantirArquivo = (f) => {
    if (!f.singularidade || typeof f.singularidade !== 'object') f.singularidade = {};
    f.singularidade.arquivo = arquivoDaSingularidade(f);
    return f.singularidade.arquivo;
};

const mesmaFonte = (a, b) => a.origem !== 'livre' && b.origem !== 'livre'
    && limparChave(a.dono) === limparChave(b.dono) && a.tipo === b.tipo
    && (texto(a.itemId) && texto(b.itemId) ? texto(a.itemId) === texto(b.itemId) : texto(a.nome).toLowerCase() === texto(b.nome).toLowerCase());

// O que um golpe usou, para gravar no Feed: [{ tipo, id, nome, categoria }].
export function capacidadesDoGolpe(poderes, magias) {
    const saida = [];
    comoLista(poderes).forEach(p => { if (texto(p.nome)) saida.push({ tipo: TIPO_ENTRADA_PODER, id: texto(p.id), nome: texto(p.nome).slice(0, 120), categoria: categoriaDoPoderFicha(p) }); });
    comoLista(magias).forEach(m => { if (texto(m.nome)) saida.push({ tipo: TIPO_ENTRADA_TECNICA, id: texto(m.id), nome: texto(m.nome).slice(0, 120), categoria: TIPO_ENTRADA_TECNICA }); });
    return saida.slice(0, LIMITE_CAPACIDADES_GOLPE);
}

// Golpes do Feed depois do marco que outro personagem deu (públicos e com capacidades), em ordem.
export function golpesParaOArquivo(feed, marco, meuNome) {
    const eu = limparChave(meuNome);
    return comoLista(feed)
        .filter(e => e.tipo === 'dano' && e._chave && (!marco || e._chave > marco) && e.privado !== true
            && limparChave(e.nome) && limparChave(e.nome) !== eu && Array.isArray(e.capacidadesUsadas) && e.capacidadesUsadas.length > 0)
        .sort((a, b) => (a._chave < b._chave ? -1 : 1));
}

// Registra como "visto" (pendente). Devolve a entrada nova, ou null (já existe, inválida ou Arquivo cheio).
export function registrarVisto(f, { dono, tipo, id, nome, categoria }, agora = Date.now()) {
    if (!f || !ehASingularidade(f) || !texto(nome) || !texto(dono)) return null;
    const lista = garantirArquivo(f);
    const nova = {
        id: `v${agora.toString(36)}${Math.floor(Math.random() * 1e6).toString(36)}`,
        origem: 'visto', estado: 'pendente', dono: texto(dono), tipo: tipo === TIPO_ENTRADA_TECNICA ? TIPO_ENTRADA_TECNICA : TIPO_ENTRADA_PODER,
        itemId: texto(id), nome: texto(nome).slice(0, 120), categoria: texto(categoria) || (tipo === TIPO_ENTRADA_TECNICA ? TIPO_ENTRADA_TECNICA : 'habilidade'), ts: agora,
    };
    if (lista.some(e => mesmaFonte(e, nova))) return null;
    if (lista.length >= LIMITE_ARQUIVO || lista.filter(e => e.estado === 'pendente').length >= LIMITE_PENDENTES) return null;
    lista.push(nova);
    return nova;
}

export const CATEGORIA_EXPANSAO_VISTA = 'expansao';
// Só a Expansão VISTA ABERTA no Mapa (registrarExpansaoVista marca `vistaAberta`) desbloqueia de graça; entrada livre do Mestre
// ou capturada de um golpe segue a regra normal (gasta Despertar).
export const entradaEhExpansao = (entrada, item = null) => !!entrada && entrada.tipo === TIPO_ENTRADA_PODER && entrada.origem === 'visto' && entrada.vistaAberta === true
    && (item ? categoriaDoPoderFicha(item) === CATEGORIA_EXPANSAO_VISTA : idCategoriaPoder(entrada.categoria) === CATEGORIA_EXPANSAO_VISTA);

// Expansão vista: entra (ou passa a) conhecida, sem o Mestre confirmar — ela estava aberta no Mapa, na cena do portador.
// Devolve a entrada (nova ou a que já existia e mudou) ou null.
export function registrarExpansaoVista(f, { dono, id, nome }, agora = Date.now()) {
    if (!f || !ehASingularidade(f) || !texto(nome) || !texto(dono)) return null;
    const lista = garantirArquivo(f);
    const nova = {
        id: `x${agora.toString(36)}${Math.floor(Math.random() * 1e6).toString(36)}`,
        origem: 'visto', estado: 'conhecido', dono: texto(dono), tipo: TIPO_ENTRADA_PODER,
        itemId: texto(id), nome: texto(nome).slice(0, 120), categoria: CATEGORIA_EXPANSAO_VISTA, vistaAberta: true, ts: agora,
    };
    const ja = lista.find(e => mesmaFonte(e, nova));
    if (ja) {
        if (ja.estado === 'conhecido' && ja.categoria === CATEGORIA_EXPANSAO_VISTA && ja.vistaAberta === true) return null;
        ja.estado = 'conhecido';
        ja.categoria = CATEGORIA_EXPANSAO_VISTA;
        ja.vistaAberta = true;
        return ja;
    }
    if (lista.length >= LIMITE_ARQUIVO) return null;
    lista.push(nova);
    return nova;
}

// Expansões que o portador está vendo agora: as abertas por OUTROS na cena em que o token dele está (numa Expansão de plano
// isolado, só se ele estiver dentro dela). `fichas` = { nome: ficha }, com a própria. Devolve [{ dono, id, nome }].
export function expansoesQueVejo(fichas, eu, cenaId) {
    const minha = fichas && fichas[eu];
    if (!minha || !cenaId) return [];
    const pos = getPosicaoEntidade(minha, cenaId);
    const naCena = !!pos && (!pos.cenaId || pos.cenaId === cenaId);
    return expansoesAbertas(fichas, cenaId)
        .filter(x => x.dono !== eu && x.poder && texto(x.poder.nome))
        .filter(x => (x.ativa && x.ativa.plano ? fichaDentro(x.ativa, minha, null) : naCena))
        .map(x => ({ dono: x.dono, id: texto(x.poder.id), nome: texto(x.poder.nome) }));
}

export function confirmarEntrada(f, id) {
    const e = arquivoDaSingularidade(f).find(x => x.id === id);
    if (!e) return false;
    garantirArquivo(f).forEach(x => { if (x.id === id) x.estado = 'conhecido'; });
    return true;
}

export function descartarEntrada(f, id) {
    if (!arquivoDaSingularidade(f).some(x => x.id === id)) return false;
    if (itensDesbloqueados(f).some(i => i.despertarSingularidade.entradaId === id)) return false; // já desbloqueada: fica
    f.singularidade.arquivo = arquivoDaSingularidade(f).filter(x => x.id !== id);
    return true;
}

// Entrada escrita pelo Mestre (coisa de fora das fichas). Já entra conhecida.
export function adicionarEntradaLivre(f, { nome, categoria, descricao, extrauniversal }, agora = Date.now()) {
    if (!f || !ehASingularidade(f) || !texto(nome)) return null;
    const lista = garantirArquivo(f);
    if (lista.length >= LIMITE_ARQUIVO) return null;
    const cat = idCategoriaPoder(categoria) || 'habilidade';
    const nova = {
        id: `l${agora.toString(36)}${Math.floor(Math.random() * 1e6).toString(36)}`,
        origem: 'livre', estado: 'conhecido', tipo: TIPO_ENTRADA_PODER, nome: texto(nome).slice(0, 120), categoria: cat,
        descricao: texto(descricao).slice(0, 2000), extrauniversal: extrauniversal === true, ts: agora,
    };
    lista.push(nova);
    return nova;
}

export function entradaJaDesbloqueada(ficha, id) {
    return itensDesbloqueados(ficha).some(i => i.despertarSingularidade.entradaId === id);
}

// O item original de uma entrada "vista" (na ficha de quem usou), ou null.
export function resolverItemDaEntrada(entrada, personagens) {
    if (!entrada || entrada.origem === 'livre') return null;
    const todos = personagens || {};
    const ficha = todos[entrada.dono] || todos[limparChave(entrada.dono)];
    if (!ficha || typeof ficha !== 'object') return null;
    const lista = comoLista(entrada.tipo === TIPO_ENTRADA_TECNICA ? ficha.ataquesElementais : ficha.poderes);
    return (texto(entrada.itemId) && lista.find(i => texto(i.id) === texto(entrada.itemId)))
        || lista.find(i => texto(i.nome).toLowerCase() === texto(entrada.nome).toLowerCase()) || null;
}

// Categoria que vale para o marco: a do item original (se existir) ou a da entrada.
export function categoriaDaEntrada(entrada, item) {
    if (entrada?.tipo === TIPO_ENTRADA_TECNICA) return TIPO_ENTRADA_TECNICA;
    return item ? categoriaDoPoderFicha(item) : (idCategoriaPoder(entrada?.categoria) || 'habilidade');
}

// Pode desbloquear? { ok, motivo }.
export function podeDesbloquear(ficha, entrada, item) {
    if (!ehASingularidade(ficha)) return { ok: false, motivo: 'Só A Singularidade (Grau 0) desbloqueia do Arquivo.' };
    if (!entrada) return { ok: false, motivo: 'Entrada não encontrada.' };
    if (entrada.estado !== 'conhecido') return { ok: false, motivo: 'O Mestre ainda não confirmou que você conhece isto.' };
    if (entradaJaDesbloqueada(ficha, entrada.id)) return { ok: false, motivo: 'Já desbloqueado.' };
    if (entrada.origem !== 'livre' && !item) return { ok: false, motivo: 'A ficha de origem não tem mais isto.' };
    const { livres, acesso } = resumoDespertares(ficha);
    const marco = motivoMarco(categoriaDaEntrada(entrada, item), acesso, { extrauniversal: entrada.extrauniversal === true });
    if (marco) return { ok: false, motivo: marco };
    if (entradaEhExpansao(entrada, item)) return { ok: true, motivo: '', gratis: true }; // Expansão vista: não gasta Despertar
    if (livres <= 0) return { ok: false, motivo: `Sem Despertar livre (o próximo vem com +${PASSO_ACESSO}% de acesso).` };
    return { ok: true, motivo: '' };
}

// Desbloqueia: o item entra de vez na ficha como técnica do próprio portador. Devolve o item ou null.
export function desbloquearEntrada(f, entrada, item, novoId, agora = Date.now()) {
    if (!podeDesbloquear(f, entrada, item).ok) return null;
    let novo;
    if (entrada.origem === 'livre') {
        novo = { nome: entrada.nome, descricao: entrada.descricao || '', categoria: entrada.categoria || 'habilidade', ativa: false };
    } else {
        novo = prepararItemEnsinado(item);
        if (entrada.tipo === TIPO_ENTRADA_PODER && !texto(novo.categoria)) novo.categoria = categoriaDoPoderFicha(item);
    }
    if (entrada.tipo === TIPO_ENTRADA_PODER) aplicarExcecaoRaca(novo, true); // ela contém tudo: a Raça não barra (nem numa entrada livre)
    novo.id = novoId;
    const gratis = entradaEhExpansao(entrada, item);
    novo.despertarSingularidade = { entradaId: entrada.id, em: agora, ...(entrada.origem === 'livre' ? {} : { de: entrada.dono }), ...(entrada.extrauniversal ? { extrauniversal: true } : {}), ...(gratis ? { gratis: true } : {}) };
    if (gratis) { novo.ativa = false; delete novo.expansaoAtiva; }
    const nota = `🌌 Desbloqueado pela Singularidade${entrada.origem === 'livre' ? '' : ` (visto em ${entrada.dono})`}${gratis ? '; abre sozinha ou junto com o Réquiem da Singularidade, sem gastar Despertar' : ''}`;
    novo.notasIA = novo.notasIA ? `${nota}. ${novo.notasIA}` : nota;
    if (entrada.tipo === TIPO_ENTRADA_TECNICA) {
        novo.equipado = false;
        if (!Array.isArray(f.ataquesElementais)) f.ataquesElementais = comoLista(f.ataquesElementais);
        f.ataquesElementais.push(novo);
    } else {
        if (!Array.isArray(f.poderes)) f.poderes = comoLista(f.poderes);
        f.poderes.push(novo);
    }
    return novo;
}

export const rotuloCategoriaEntrada = (entrada) => (entrada?.tipo === TIPO_ENTRADA_TECNICA ? 'Técnica elemental' : (infoCategoriaPoder(entrada?.categoria).singular || 'Habilidade'));
