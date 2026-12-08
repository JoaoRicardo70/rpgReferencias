// ==========================================
// 🎁 DAR / ENSINAR PELO GRIMÓRIO SUPREMO — lógica pura. O Mestre escolhe uma capacidade, quais Formas (e Modos) vão, até que
// estágio e a Maestria inicial. "Dar" põe a cópia direto na ficha; "Ensinar" manda a oferta comum (core/ensinar.js).
// A cópia do "Dar" passa pelas MESMAS regras de quem aceita uma oferta (Singularidade, categoria liberada, Raça).
// ==========================================
import { montarOferta, aceitarOferta, verificarAcessoOferta, prepararItemEnsinado, TIPO_PODER } from './ensinar';
import { categoriaDoPoderFicha, infoCategoriaPoder, poderEhCopiavel, MENSAGEM_SINGULARIDADE_NAO_COPIA } from './categoriasPoder';
import { temEstagios, normalizarEstagios } from './estagios';

export const ehNpcFicha = (f) => !!(f && (f.isNPC || (f.bio && f.bio.mesa === 'npc')));
const comoLista = (v) => (Array.isArray(v) ? v : (v && typeof v === 'object' ? Object.values(v) : [])).filter(Boolean);

// Categorias especiais cuja liberação o Mestre pode marcar junto (Singularidade fica de fora de propósito).
const CAMPOS_LIBERACAO = { ocular: 'ocular', infinity: 'infinity' };

// [{ indice, nome, modos: [{ indice, nome }] }]
export function listarFormas(item) {
    return comoLista(item && item.formas).map((f, indice) => ({
        indice,
        nome: String(f.nome || '').trim() || `Forma ${indice + 1}`,
        modos: comoLista(f.configs).map((c, i) => ({ indice: i, nome: String(c.nome || '').trim() || `Modo ${i + 1}` })),
    }));
}

// Último estágio que a técnica tem (0 = sem limite); null = não usa estágios.
export function maximoDeEstagios(item) {
    return temEstagios(item) ? normalizarEstagios(item.estagios).maximo : null;
}

// Cópia do item só com o que foi escolhido.
//   escolha.formas — { [indiceDaForma]: true | [indicesDosModos] }; ausente = vão todas
//   escolha.estagioMaximo — número >= 1; vazio/inválido = igual ao original
//   escolha.habilidadesFora — ids das Habilidades (core/habilidadesPoder.js) que NÃO vão
export function apararCapacidade(item, tipo, escolha = {}) {
    const copia = JSON.parse(JSON.stringify(item || {}));
    if (tipo !== TIPO_PODER) return copia;
    // Poder antigo sem categoria: grava a categoria para a Maestria do dono não viajar na cópia.
    if (!String(copia.categoria || '').trim()) copia.categoria = categoriaDoPoderFicha(copia);
    if (escolha.formas && copia.formas) {
        copia.formas = comoLista(copia.formas).reduce((lista, forma, i) => {
            const marcado = escolha.formas[i];
            if (!marcado) return lista;
            if (Array.isArray(marcado) && forma.configs) {
                const todos = comoLista(forma.configs);
                const configs = todos.filter((c, j) => marcado.includes(j));
                // Forma com todos os Modos desmarcados não vai (iria sem efeito nenhum).
                if (todos.length === 0 || configs.length > 0) lista.push({ ...forma, configs });
            } else lista.push(forma);
            return lista;
        }, []);
    }
    if (Array.isArray(escolha.habilidadesFora) && escolha.habilidadesFora.length > 0 && copia.habilidades) {
        const fora = new Set(escolha.habilidadesFora.map(String));
        copia.habilidades = comoLista(copia.habilidades).filter(h => !fora.has(String(h.id)));
    }
    const teto = Math.floor(Number(escolha.estagioMaximo));
    if (temEstagios(copia) && Number.isFinite(teto) && teto >= 1) {
        const cfg = normalizarEstagios(copia.estagios);
        if (cfg.maximo === 0 || teto < cfg.maximo) {
            copia.estagios = { ...copia.estagios, maximo: teto, marcos: cfg.marcos.filter(m => m.estagio <= teto), nomes: cfg.nomes.slice(0, teto) };
        }
    }
    return copia;
}

// Liberação que falta na ficha para a categoria do item: { campo, rotulo } ou null.
export function liberacaoNecessaria(item, tipo, ficha) {
    if (tipo !== TIPO_PODER) return null;
    const cat = infoCategoriaPoder(categoriaDoPoderFicha(item));
    const campo = CAMPOS_LIBERACAO[cat.id];
    if (!campo || cat.liberada(ficha)) return null;
    return { campo, rotulo: cat.dicaLiberacao };
}

// A ficha com a liberação marcada (cópia rasa; não altera a original).
export const comLiberacao = (ficha, liberacao) => (liberacao ? { ...ficha, hierarquia: { ...(ficha && ficha.hierarquia), [liberacao.campo]: true } } : ficha);

// Habilidade de Raça que o destinatário não teria como usar: texto do motivo ('' = tem acesso).
export function motivoSemAcessoDeRaca({ item, tipo, ficha, dono, fichaDono, cenario, liberacao }) {
    const m = montarOferta({ professor: dono, tipo, item, nivel: 0 });
    if (!m.ok) return '';
    const acesso = verificarAcessoOferta(comLiberacao(ficha, liberacao), m.oferta, { cenario, isMestre: true, fichaRemetente: fichaDono });
    return acesso.permitido ? '' : (acesso.mensagem || 'A Raça deste personagem não dá acesso a esta Habilidade.');
}

// O item final que "Dar" grava na ficha: { ok, item } ou { ok: false, erro, precisaExcecao? }.
export function montarItemConcedido({ item, tipo, dono, fichaDono, ficha, nivel, cenario, id, excecaoConfirmada, agora = Date.now(), ehModelo = false }) {
    if (!ficha) return { ok: false, erro: 'Ficha não encontrada.' };
    if (tipo === TIPO_PODER && !poderEhCopiavel(item)) return { ok: false, erro: MENSAGEM_SINGULARIDADE_NAO_COPIA };
    const m = montarOferta({ professor: dono, tipo, item, nivel });
    if (!m.ok) return { ok: false, erro: m.erro };
    const rascunho = { ...comLiberacao(ficha, liberacaoNecessaria(item, tipo, ficha)), ensinamentos: { [m.id]: m.oferta }, poderes: [], ataquesElementais: [] };
    const contexto = { cenario, isMestre: true, fichaRemetente: fichaDono, excecaoConfirmada };
    const acesso = verificarAcessoOferta(rascunho, m.oferta, contexto);
    if (!acesso.permitido && excecaoConfirmada !== true) return { ok: false, erro: acesso.mensagem, precisaExcecao: !!acesso.precisaConfirmarExcecao };
    const novo = aceitarOferta(rascunho, m.oferta, id, contexto);
    if (!novo) return { ok: false, erro: acesso.mensagem || 'Não foi possível montar a cópia.' };
    // De um NPC, o nome não vai para a ficha de quem recebe.
    const donoSecreto = ehModelo || ehNpcFicha(fichaDono);
    // Técnica não tem Maestria: o nível de aprendizado fica registrado na nota.
    const nota = tipo === TIPO_PODER ? '' : ` — nível ${m.oferta.nivel}%`;
    const base = ehModelo ? 'Concedido pelo Mestre (modelo do Grimório Supremo)' : (donoSecreto ? 'Concedido pelo Mestre' : `Concedido pelo Mestre (de ${dono})`);
    const origem = `${base}${nota}`;
    if (donoSecreto) novo.ensinadoPor = 'Mestre';
    novo.concedidoEm = agora;
    const anteriores = String((prepararItemEnsinado(item).notasIA) || '');
    novo.notasIA = anteriores ? `${origem}. ${anteriores}` : origem;
    return { ok: true, item: novo };
}
