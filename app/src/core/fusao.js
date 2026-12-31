// ==========================================
// 🔀 FUSÃO DE PODERES — lógica pura. Junta 2 a 4 itens de ficha.poderes que ficam ligados (Formas, Poderes...) num item novo:
//   poder.fusao = { origens: [{ id?, nome }], perfeita: bool, manuais?: [{ chave, valor }] }
// `poder.efeitos` tem os efeitos de todas as origens, cada um com `origemFusao` (posição da origem, a partir de 1).
//   Imperfeita: valem como se as origens estivessem ligadas juntas (x50 e x50 em mformas = x100), ou o valor posto
//               à mão em `manuais` (core/fusaoConta.js).
//   Perfeita:   multiplicadores iguais se MULTIPLICAM (x2500). A conta é de core/fusaoConta.js, na leitura (core/estagios.js).
// Só entram os efeitos ATIVOS: os passivos já valem pelos próprios itens. A Fusão não fica ligada junto com as origens nem com
// outra Fusão que use uma delas (core/grupoExclusivo.js).
// ==========================================
import { lerSemDefesa } from './semDefesa.js';
import { resolverEfeitosEntidade } from './efeitos-resolver.js';
import { efeitosPerfeitos, lerManuais, valorManualValido } from './fusaoConta.js';
import { capturarMaximosAtuais, rescalarVitaisProporcional } from './vitals.js';
import { acharPoder, comNomesNasReferencias, semAcento } from './requisitosHabilidade.js';
import { idCategoriaPoder } from './categoriasPoder.js';

export const MIN_ORIGENS_FUSAO = 2;
export const MAX_ORIGENS_FUSAO = 4;
export const LIMITE_NOME_FUSAO = 80;

// Têm regras próprias: área no Mapa, acesso de Raça e, na Singularidade, a proibição de copiar (uma Fusão dela seria copiável).
const CATEGORIAS_FORA = new Set(['expansao', 'habilidadeRaca', 'singularidade']);
// O Mestre libera por personagem: a Fusão continua na categoria delas, senão poderia ser ensinada a quem não tem acesso.
const CATEGORIAS_RESTRITAS = new Set(['infinity', 'ocular']);
const clonar = (v) => JSON.parse(JSON.stringify(v ?? null));
const lista = (v) => (Array.isArray(v) ? v : (v && typeof v === 'object' ? Object.values(v) : [])).filter(x => x && typeof x === 'object');
const nomeDe = (p) => p.nome || 'Sem nome';

// Itens que podem entrar numa Fusão: os que ficam ligados e têm efeito ativo.
export function podeFundir(poder) {
    if (!poder || typeof poder !== 'object') return false;
    if (poder.uso === 'direto' || poder.uso === 'ataque' || poder.uso === 'infusao') return false;
    return !CATEGORIAS_FORA.has(idCategoriaPoder(poder.categoria)) && lista(resolverEfeitosEntidade(poder).efeitos).length > 0;
}
export const itensParaFundir = (ficha) => lista(ficha && ficha.poderes).filter(podeFundir);

// Categorias que a Fusão pode ter: Forma (só Formas geram o desgaste que a Maestria reduz) ou a de uma das origens.
export function categoriasDaFusao(itens) {
    const ids = [...new Set((itens || []).map(p => idCategoriaPoder(p.categoria)).filter(Boolean))];
    const restritas = ids.filter(c => CATEGORIAS_RESTRITAS.has(c));
    return restritas.length ? restritas : [...new Set(['forma', ...ids])];
}

// Fusão limpa de um Poder, ou null.
export function lerFusao(poder) {
    const f = poder && poder.fusao;
    if (!f || typeof f !== 'object') return null;
    const origens = lista(f.origens).map(o => ({ ...(o.id !== undefined && o.id !== null && o.id !== '' ? { id: String(o.id) } : {}), nome: String(o.nome || '').trim() })).filter(o => o.id || o.nome);
    const manuais = lerManuais(f);
    return origens.length ? { origens, perfeita: f.perfeita === true, ...(manuais.length ? { manuais } : {}) } : null;
}

// Tudo que compõe um item: ele mesmo e, numa Fusão, as origens (e as origens delas).
function composicao(ficha, poder, vistos = new Set()) {
    if (!poder || vistos.has(String(poder.id))) return vistos;
    vistos.add(String(poder.id));
    (lerFusao(poder)?.origens || []).forEach(o => composicao(ficha, acharPoder(ficha, o.id, o.nome), vistos));
    return vistos;
}
// Os dois têm algo em comum por causa de uma Fusão (Fusão e origem, ou duas Fusões com a mesma origem): não ficam ligados juntos.
export function conflitoDeFusao(ficha, a, b) {
    if (!a || !b || (!a.fusao && !b.fusao) || String(a.id) === String(b.id)) return false;
    const deA = composicao(ficha, a);
    return [...composicao(ficha, b)].some(id => deA.has(id));
}

// Efeitos de cada item como estão agora (sub-forma e estágio atuais), marcados com a posição da origem. Uma origem que já é Fusão
// entra com a soma: nem o produto liberado para ela nem o valor posto à mão ficam gravados na nova (iriam parar na Perfeita dela).
const juntarEfeitos = (itens) => itens.flatMap((p, i) => lista(resolverEfeitosEntidade(p.fusao ? { ...p, fusao: null } : p).efeitos)
    .map(e => ({ ...clonar(e), nome: String(e.nome || '').trim() || nomeDe(p), origemFusao: i + 1 })));

// { itens, imperfeita, perfeita } ou { motivo }.
export function previaFusao(ficha, ids) {
    const possiveis = itensParaFundir(ficha);
    const itens = [...new Set((ids || []).map(String))].map(id => possiveis.find(p => String(p.id) === id)).filter(Boolean);
    if (itens.length < MIN_ORIGENS_FUSAO || itens.length > MAX_ORIGENS_FUSAO) return { motivo: `Escolha de ${MIN_ORIGENS_FUSAO} a ${MAX_ORIGENS_FUSAO} itens para fundir.` };
    for (let i = 0; i < itens.length; i++) {
        for (let j = i + 1; j < itens.length; j++) {
            if (conflitoDeFusao(ficha, itens[i], itens[j])) return { motivo: `"${nomeDe(itens[i])}" e "${nomeDe(itens[j])}" já têm uma origem em comum.` };
        }
    }
    const imperfeita = juntarEfeitos(itens);
    return { itens, imperfeita, perfeita: efeitosPerfeitos(imperfeita) };
}

// Cria a Fusão no rascunho Immer. Sempre nasce Imperfeita e desligada. Devolve { ok, id } ou { ok: false, motivo }.
export function criarFusao(ficha, { ids, nome, categoria = 'forma', nasceDe = null, agora = Date.now() } = {}) {
    const previa = previaFusao(ficha, ids);
    if (previa.motivo) return { ok: false, motivo: previa.motivo };
    const nomeLimpo = String(nome || '').replace(/\s+/g, ' ').trim().slice(0, LIMITE_NOME_FUSAO);
    if (!nomeLimpo) return { ok: false, motivo: 'Dê um nome à Fusão.' };
    if (lista(ficha.poderes).some(p => semAcento(p.nome) === semAcento(nomeLimpo))) return { ok: false, motivo: 'Já existe um item com esse nome.' };
    const { itens } = previa;
    const possiveis = categoriasDaFusao(itens);
    const cat = possiveis.includes(categoria) ? categoria : possiveis[0];
    const fadigas = itens.map(p => parseFloat(p.fadigaPorUso)).filter(Number.isFinite);
    const origem = comNomesNasReferencias(ficha, { nasceDe, requisitos: [] }).nasceDe;
    // Todas as origens no mesmo grupo "só um por vez" (core/grupoExclusivo.js): a Fusão entra nele.
    const grupo = String(itens[0].grupoExclusivo || '').trim();
    const mesmoGrupo = grupo && itens.every(p => semAcento(p.grupoExclusivo) === semAcento(grupo));
    ficha.poderes.push({
        id: agora, nome: nomeLimpo, descricao: `Fusão de ${itens.map(nomeDe).join(' e ')}.`, vertente: '', elemento: '', elementosAfetados: '',
        categoria: cat, ativa: false, efeitos: previa.imperfeita, efeitosPassivos: [], imagemUrl: itens.find(p => p.imagemUrl)?.imagemUrl || '',
        dadosQtd: 0, dadosFaces: 20, custoPercentual: 0, custoPercentualMax: 0, semComoPoder: false, alcance: 1, area: 0, armaVinculada: '', pasta: itens[0].pasta || '',
        maestria: 0, ...(cat === 'forma' ? { fadigaPorUso: fadigas.length ? Math.max(...fadigas) : 15 } : { maestriaRequerida: 0 }),
        ...(origem ? { nasceDe: origem } : {}), ...(mesmoGrupo ? { grupoExclusivo: grupo } : {}),
        ...(itens.some(p => p.secreta === true || p.genjutsu) ? { secreta: true } : {}),
        ...Object.assign({}, ...itens.map(lerSemDefesa)), // 🎯 Indesviável/Imbloqueável de qualquer origem
        fusao: { origens: itens.map(p => ({ id: String(p.id), nome: nomeDe(p) })), perfeita: false },
    });
    return { ok: true, id: agora };
}

// Muda algo da Fusão e, se ela estiver ligada, acerta a Vida e as Energias como ao ligar uma Forma.
function mudarMantendoVitais(ficha, poder, mudar) {
    const antes = poder.ativa ? capturarMaximosAtuais(ficha) : null;
    mudar();
    if (antes) rescalarVitaisProporcional(ficha, antes);
}

// O Mestre libera (ou tira) a Fusão Perfeita.
export function definirFusaoPerfeita(ficha, id, perfeita) {
    const p = acharPoder(ficha, id);
    const f = lerFusao(p);
    if (!f || f.perfeita === !!perfeita) return false;
    mudarMantendoVitais(ficha, p, () => { p.fusao = { ...f, perfeita: !!perfeita }; });
    return true;
}

// Põe à mão o valor de um multiplicador na Imperfeita (vazio = volta para a soma automática). false se o valor não serve ou não mudou.
// `chaveAntiga` (opcional, core/fusaoConta.js): a chave de antes da regra do Poder direto; o valor gravado nela sai junto.
export function definirValorImperfeita(ficha, id, chave, valor, chaveAntiga = '') {
    const p = acharPoder(ficha, id);
    const f = lerFusao(p);
    const vazio = String(valor ?? '').trim() === '';
    const novo = vazio ? null : valorManualValido(valor);
    if (!f || !chave || (!vazio && novo === null)) return false;
    const antiga = chaveAntiga && chaveAntiga !== chave ? chaveAntiga : '';
    const temAntiga = !!antiga && (f.manuais || []).some(m => m.chave === antiga);
    const atual = (f.manuais || []).find(m => m.chave === chave)?.valor ?? null;
    if (!temAntiga && atual === (novo === null ? null : String(novo))) return false;
    const { manuais = [], ...resto } = f;
    const outros = manuais.filter(m => m.chave !== chave && (!antiga || m.chave !== antiga));
    const novos = novo === null ? outros : [...outros, { chave, valor: String(novo) }];
    mudarMantendoVitais(ficha, p, () => { p.fusao = { ...resto, ...(novos.length ? { manuais: novos } : {}) }; });
    return true;
}

// Refaz os efeitos que vieram das origens com os valores de agora; os acrescentados à mão ficam.
// false se uma origem saiu da ficha, virou Singularidade (não funde) ou aponta para o mesmo item que outra (cópia com nomes repetidos).
// Se uma origem virou Infinity ou Ocular, a Fusão passa para a categoria dela.
export function atualizarFusao(ficha, id) {
    const p = acharPoder(ficha, id);
    const f = lerFusao(p);
    if (!f) return false;
    const itens = f.origens.map(o => acharPoder(ficha, o.id, o.nome));
    if (itens.some(x => !x || x === p || CATEGORIAS_FORA.has(idCategoriaPoder(x.categoria))) || new Set(itens.map(x => String(x.id))).size !== itens.length) return false;
    const possiveis = categoriasDaFusao(itens);
    if (CATEGORIAS_RESTRITAS.has(possiveis[0]) && !possiveis.includes(idCategoriaPoder(p.categoria))) p.categoria = possiveis[0];
    mudarMantendoVitais(ficha, p, () => {
        p.efeitos = [...clonar(juntarEfeitos(itens)), ...clonar(lista(p.efeitos).filter(e => !e.origemFusao))];
        p.fusao = { ...f, origens: itens.map(x => ({ id: String(x.id), nome: nomeDe(x) })) };
    });
    return true;
}

// Cópia para outra ficha (Ensinar, Dar, modelos): vai Imperfeita e só com os nomes; a Perfeita o Mestre libera para cada um.
export function fusaoParaCopia(copia) {
    const f = lerFusao(copia);
    if (f) copia.fusao = { ...f, origens: f.origens.map(o => ({ nome: o.nome })).filter(o => o.nome), perfeita: false };
    else if (copia) delete copia.fusao;
    return copia;
}
