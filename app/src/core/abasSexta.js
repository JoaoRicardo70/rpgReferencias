// ==========================================
// 📖 SEXTA-FEIRA LÊ TODAS AS ABAS — lógica pura (ferramenta ler_aba).
//
// Cada página da Ficha Definitiva (I a VIII), do Grimório (Poderes, Elementos, Estados, Força), o Grimório Supremo, o
// Compêndio (Lore do Mundo: Classes, Grands, Condições, Elementos, Regras) e o Painel do Mestre viram dados enxutos para
// ela responder e ajudar em qualquer aba. O que já tem ferramenta própria continua nela (feed_recente, posicoes_no_mapa,
// buscar_lore, olhar_a_tela).
//
// 🔒 Mesmas permissões de sempre: Mestre/Co-Mestre lê tudo; o jogador, só a própria ficha (das outras, o resumo público),
// do Supremo só o que foi liberado para ele e nada do Painel do Mestre.
// 🧹 Fotos (data:…) e textos enormes saem; a resposta tem teto de tamanho e `busca` filtra listas grandes.
// ==========================================
import { resolverPersonagem, resumoFichaDetalhado } from './sextaFeiraFerramentas.js';
import { racaPrincipalVisivel, contextoDoViewer, composicaoVisivel, mascararTextoRaca } from './racasVisibilidade.js';
import { modelosVisiveis } from './supremoSexta.js';
import { capacidadeDoModelo } from './modelosCapacidade.js';
import { pedidosPendentes } from './registroCapacidades.js';
import { FATOR_EXIBICAO_VITAIS } from './vitals.js';
import { algumaRegraLigada, regrasDaAdaptacao, resumoDaAdaptacaoInfinita } from './adaptacaoInfinita.js';
import { nomeDoEstado } from './condicoes.js';
import { montarCatalogo, raridadesDaEntrada, resumoDoItem, rotuloDoGrupo, listarTaxas } from './catalogoItens.js';
import { listarPedidos } from './pedidosItens.js';
import { resumoDosPadroes } from './danoRaridade.js';
import {
    CLASSES_REGULARES_BASE, CLASSES_EXTRA_BASE, CONDICOES_BASE, ELEMENTOS_BASE, REGRAS_BASE, overridesDoCompendio, mesclarCompendio, comTextoDeCodigo,
} from './compendioBase.js';

export const LIMITE_RESPOSTA_ABA = 9000;      // caracteres do conteúdo em JSON
export const LIMITE_TEXTO_CAMPO = 500;        // cada texto longo é cortado aqui
export const LIMITE_ITENS_LISTA = 60;         // itens por lista
export const MAX_DETALHES_BUSCA = 5;          // itens completos devolvidos numa busca

// Páginas e de onde vêm os dados. `campos`: chaves da ficha mostradas como estão (enxutas).
export const ABAS_LEITURA = {
    // Vida/Mana/Chakra/Corpo/Aura vêm do resumo (já na escala mostrada na tela, ÷1000), nunca crus.
    identidade: { rotulo: 'Ficha › I · Identidade e Vitais', campos: ['bio', 'forca', 'energiaForca', 'iniciativa', 'supressaoPoder', 'limiteSupressao', 'ascensaoBase', 'multiplicadorVida', 'multiplicadorMorte', 'condicoes', 'notas'] },
    analise: { rotulo: 'Ficha › II · Análise de Poder', campos: ['constituicao', 'destreza', 'inteligencia', 'sabedoria', 'carisma', 'stamina', 'energiaEsp', 'divisores', 'statusPool', 'statusPoolAlocado', 'statusPoolGasto', 'statusPrestigioAplicado', 'proficiencias', 'proficienciaBase', 'ganhosPermanentes', 'multiplicadorForcaPrestigio', 'multiplicadorForcaAscensao', 'divisorPoder'] },
    dominios: { rotulo: 'Ficha › III · Domínios', campos: ['dominios'] },
    classificacao: { rotulo: 'Ficha › IV · Classificação (Poder, Infinity, Singularidade)', campos: ['hierarquia'] },
    relicario: { rotulo: 'Ficha › V · Relicário (Arma Espiritual, Fantasma Nobre, Arsenal)', campos: ['armaEspiritual', 'fantasmaNobre'] },
    pactos: { rotulo: 'Ficha › VI · Pactos (Seres Selados)', campos: ['seresSelados'] },
    ajustes: { rotulo: 'Ficha › VII · Ajustes (multiplicadores de dano e combate)', campos: ['dano', 'combate'] },
    combate: { rotulo: 'Ficha › VIII · Combate (Testes, Acerto, Ataque, Defesa, Combos)', campos: ['ataqueConfig', 'acoes', 'posicoes'] },
    poderes: { rotulo: 'Grimório › Poderes', campos: [] },
    elementos: { rotulo: 'Grimório › Elementos (Técnicas Elementais)', campos: [] },
    estados: { rotulo: 'Grimório › Estados, Afinidades e Reduções', campos: ['afinidades', 'reducoesDano', 'condicoes', 'estadosAtivos', 'imunidadesEstados'] },
    forca: { rotulo: 'Grimório › A Força', campos: [] },
    supremo: { rotulo: 'Lore › Grimório Supremo', campos: [] },
    itens: { rotulo: 'Lore › Catálogo de Itens', campos: [] },
    compendio: { rotulo: 'Lore do Mundo › Compêndio', campos: [] },
    mestre: { rotulo: 'Painel do Mestre', campos: [] },
};
export const IDS_ABAS_LEITURA = Object.keys(ABAS_LEITURA);
const ABAS_DA_FICHA = ['identidade', 'analise', 'dominios', 'classificacao', 'relicario', 'pactos', 'ajustes', 'combate', 'poderes', 'elementos', 'estados', 'forca'];
const SECOES_COMPENDIO_LEITURA = ['classes', 'grands', 'condicoes', 'elementos', 'regras'];

export const DECLARACAO_LER_ABA = {
    name: 'ler_aba',
    description: 'Lê o conteúdo de qualquer aba/página do app para ajudar nela: páginas da Ficha (identidade, analise, dominios, classificacao, relicario, pactos, ajustes, combate), do Grimório (poderes, elementos, estados, forca), o Grimório Supremo (supremo), o Catálogo de Itens (itens: armas, poções, metais, explosivos..., com pedidos e taxas de troca; use busca), o Compêndio da Lore (compendio, com secao) e o Painel do Mestre (mestre, só Mestre). Use sempre que perguntarem sobre algo de uma aba que as outras ferramentas não cobrem. Com "busca", filtra listas grandes e devolve os itens achados completos. Para o Mapa use posicoes_no_mapa, para o Feed feed_recente, para os capítulos buscar_lore; para algo visual (Perfil, Configurações, Comunicação) olhar_a_tela.',
    parameters: {
        type: 'OBJECT',
        properties: {
            aba: { type: 'STRING', enum: IDS_ABAS_LEITURA, description: 'Qual aba/página ler.' },
            nome: { type: 'STRING', description: 'Personagem (vazio = quem pergunta). Jogadores só leem a própria ficha por inteiro.' },
            secao: { type: 'STRING', enum: SECOES_COMPENDIO_LEITURA, description: 'Só para aba "compendio": classes, grands, condicoes, elementos ou regras (vazio = um resumo de todas).' },
            busca: { type: 'STRING', description: 'Opcional: texto para filtrar (nome de poder, técnica, modelo, condição, regra…).' },
        },
        required: ['aba'],
    },
};

// ---------- utilitários ----------
const normalizar = (s) => String(s || '').trim().toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g, '');
const lista = (v) => (Array.isArray(v) ? v : (v && typeof v === 'object' ? Object.values(v) : [])).filter(x => x !== null && x !== undefined);
const CHAVES_DE_IMAGEM = /^(avatar|imagem|imagemUrl|img|foto|icone(Url)?|iconeUrl|arte|capa|fundo|moldura|cartaUrl)$/i;

// Cópia enxuta: tira fotos (data:…, chaves de imagem com URL longa), corta textos e listas, limita a profundidade.
export function enxugar(valor, { limiteTexto = LIMITE_TEXTO_CAMPO, limiteLista = LIMITE_ITENS_LISTA, profundidade = 0 } = {}) {
    if (valor === null || valor === undefined) return valor;
    if (typeof valor === 'string') {
        if (valor.startsWith('data:')) return '[imagem]';
        return valor.length > limiteTexto ? `${valor.slice(0, limiteTexto)}…` : valor;
    }
    if (typeof valor !== 'object') return typeof valor === 'function' ? undefined : valor;
    if (profundidade >= 7) return '[…]';
    const opcoes = { limiteTexto, limiteLista, profundidade: profundidade + 1 };
    if (Array.isArray(valor)) {
        const saida = valor.slice(0, limiteLista).map(v => enxugar(v, opcoes)).filter(v => v !== undefined);
        if (valor.length > limiteLista) saida.push(`… mais ${valor.length - limiteLista}`);
        return saida;
    }
    const saida = {};
    Object.keys(valor).forEach((k) => {
        const v = valor[k];
        if (CHAVES_DE_IMAGEM.test(k) && typeof v === 'string' && (v.startsWith('data:') || v.length > 200)) return;
        const e = enxugar(v, opcoes);
        if (e !== undefined && e !== '' && !(Array.isArray(e) && !e.length) && !(e && typeof e === 'object' && !Array.isArray(e) && !Object.keys(e).length)) saida[k] = e;
    });
    return saida;
}

// Item de uma lista "casa" com a busca (nome primeiro; senão qualquer texto dele).
function casaBusca(item, termo) {
    const t = normalizar(termo);
    if (!t) return true;
    if (!item || typeof item !== 'object') return normalizar(item).includes(t);
    if (normalizar(item.nome || item.titulo).includes(t)) return true;
    try { return normalizar(JSON.stringify(item)).includes(t); } catch (e) { return false; }
}

// Mantém o conteúdo dentro do teto: aperta os textos e, se ainda não couber, corta e avisa.
export function caber(conteudo, limite = LIMITE_RESPOSTA_ABA) {
    let atual = enxugar(conteudo);
    if (JSON.stringify(atual).length <= limite) return { conteudo: atual };
    atual = enxugar(conteudo, { limiteTexto: 160, limiteLista: 25 });
    if (JSON.stringify(atual).length <= limite) return { conteudo: atual, resumido: 'Textos e listas encurtados para caber: use "busca" para ver um item inteiro.' };
    atual = enxugar(conteudo, { limiteTexto: 80, limiteLista: 12 });
    const json = JSON.stringify(atual);
    if (json.length <= limite) return { conteudo: atual, resumido: 'Bem resumido para caber: use "busca" para ver um item inteiro.' };
    return { conteudoTexto: `${json.slice(0, limite)}…`, resumido: 'Cortado no limite: use "busca" para ver um item inteiro.' };
}

const custoDe = (i) => (i.custoPercentual !== undefined && i.custoPercentual !== '' ? `${i.custoPercentual}%`
    : (i.custoValor !== undefined && i.custoValor !== '' ? `${i.custoValor}${i.custoTipo === 'fixo' ? '' : '%'}` : ''));
const dadosDe = (i) => (Number(i.dadosQtd) > 0 ? `${i.dadosQtd}d${i.dadosFaces}` : (Number(i.dadosExtraQtd) > 0 ? `${i.dadosExtraQtd}d${i.dadosExtraFaces}` : ''));

function resumoPoder(p) {
    return enxugar({
        nome: p.nome, categoria: p.categoria, ativa: p.ativa || undefined, elemento: p.elemento || undefined, pasta: p.pasta || undefined,
        dados: dadosDe(p) || undefined, custo: custoDe(p) || undefined, deDentroDe: p.paiId || p.poderPaiId || undefined,
        descricao: p.descricao ? String(p.descricao).slice(0, 140) : undefined,
    });
}
function resumoTecnica(t) {
    return enxugar({
        nome: t.nome, elemento: t.elemento || 'Neutro', dados: dadosDe(t) || undefined, custo: custoDe(t) || undefined,
        preparada: t.equipado || undefined, tipo: t.tipoMecanica || undefined, aplica: lista(t.aplicaEstados).map(e => e && e.id).filter(Boolean),
    });
}

// Listas grandes: sem busca, o resumo de cada item; com busca, os achados (até MAX_DETALHES_BUSCA completos).
// `completo(item)`: como o item inteiro sai numa busca (padrão: ele mesmo).
function listaComBusca(itens, resumir, busca, completo = (i) => i) {
    const todos = lista(itens).filter(i => i && typeof i === 'object');
    if (!busca) return { total: todos.length, itens: todos.map(resumir) };
    const achados = todos.filter(i => casaBusca(i, busca));
    return {
        total: todos.length, achados: achados.length,
        itens: achados.slice(0, MAX_DETALHES_BUSCA).map(i => enxugar(completo(i), { limiteTexto: 1200 })),
        ...(achados.length > MAX_DETALHES_BUSCA ? { outros: achados.slice(MAX_DETALHES_BUSCA, 40).map(i => i.nome).filter(Boolean) } : {}),
    };
}

function camposDaFicha(ficha, campos) {
    const saida = {};
    campos.forEach((k) => { if (ficha[k] !== undefined && ficha[k] !== null && ficha[k] !== '') saida[k] = ficha[k]; });
    return saida;
}

// ---------- páginas da ficha ----------
// 🙈 Raças privadas/secretas (core/racasVisibilidade.js): fora do Mestre, a bio mostra só o que o viewer pode ver — a
// composição visível, a Raça principal mascarada se estiver oculta, sem o mapa de visibilidade nem o histórico, e os nomes
// das Raças ocultas trocados nos textos livres.
function bioVisivel(bioOriginal, nome, ficha, estado) {
    const bio = { ...bioOriginal };
    if (estado && estado.isMestre) return bio;
    const cenario = estado && estado.cenario;
    const viewer = contextoDoViewer({ nomeDono: nome, meuNome: estado && estado.meuNome, isMestre: false });
    ['racaVisibilidade', 'composicaoRacialHistorico', 'racas'].forEach((k) => { delete bio[k]; });
    let composicao = [];
    try { composicao = composicaoVisivel(cenario, ficha, viewer); } catch (e) { composicao = []; }
    if (composicao.length) bio.composicaoRacial = composicao; else delete bio.composicaoRacial;
    const racaVis = racaPrincipalVisivel(cenario, ficha, viewer);
    if (racaVis.oculta) { bio.raca = racaVis.texto || 'Raça desconhecida'; delete bio.racaId; }
    Object.keys(bio).forEach((k) => {
        if (typeof bio[k] === 'string' && k !== 'raca') bio[k] = mascararTextoRaca(cenario, ficha, bio[k], viewer);
    });
    return bio;
}
// Itens completos (busca) sem a lista de Raças com acesso, que pode revelar uma Raça oculta (fora do Mestre).
const semRacasAcesso = (estado) => (item) => {
    if (estado && estado.isMestre) return item;
    const { racasAcesso, ...resto } = item;
    return resto;
};

function conteudoDaFicha(aba, nome, ficha, estado, busca) {
    const def = ABAS_LEITURA[aba];
    const base = camposDaFicha(ficha, def.campos);
    switch (aba) {
        case 'identidade': {
            const resumo = resumoFichaDetalhado(nome, ficha, estado);
            const bio = base.bio ? bioVisivel(base.bio, nome, ficha, estado) : undefined;
            // As notas também passam pela máscara das Raças ocultas (fora do Mestre).
            if (typeof base.notas === 'string' && !(estado && estado.isMestre)) {
                base.notas = mascararTextoRaca(estado && estado.cenario, ficha, base.notas, contextoDoViewer({ nomeDono: nome, meuNome: estado && estado.meuNome, isMestre: false }));
            }
            return { resumo, ...base, ...(bio ? { bio } : {}) };
        }
        case 'analise': {
            const resumo = resumoFichaDetalhado(nome, ficha, estado);
            return { poderCalculado: resumo.poderCalculado, ascensaoBase: resumo.ascensaoBase, prestigio: resumo.prestigio, pontosPrestigioDisponiveis: resumo.pontosPrestigioDisponiveis, fadigaPorcentagem: resumo.fadigaPorcentagem, ...base };
        }
        case 'classificacao': {
            const hierarquicos = lista(ficha.poderes).filter(p => p && ['poder', 'infinity', 'singularidade', 'ocular'].includes(normalizar(p.categoria)));
            // ♾️ Regras da Adaptação Infinita ligadas e o que a luta já rendeu (core/adaptacaoInfinita.js).
            const infinita = algumaRegraLigada(ficha) ? (() => {
                const r = resumoDaAdaptacaoInfinita(ficha, nomeDoEstado);
                return enxugar({ regras: Object.keys(regrasDaAdaptacao(ficha)), turnos: r.turnos || undefined, turnosAtingido: r.atingido || undefined, elementos: r.elementos.map(e => `${e.rotulo}: ${e.estado} (${e.golpes})`), condicoes: r.estados.map(e => `${e.rotulo}: ${e.vezes}x`), imuneDanoContinuo: r.imunesDot.length ? r.imunesDot : undefined, caiuA0: r.caido || undefined });
            })() : undefined;
            return { ...base, poderesDaHierarquia: listaComBusca(hierarquicos, resumoPoder, busca, semRacasAcesso(estado)), ...(infinita ? { adaptacaoInfinita: infinita } : {}) };
        }
        case 'relicario':
            return { ...base, arsenal: listaComBusca(ficha.inventario, i => enxugar({ nome: i.nome, tipo: i.tipo, equipado: i.equipado || undefined, raridade: i.raridade || undefined, dados: dadosDe(i) || undefined }), busca) };
        case 'combate':
            return {
                ...base,
                combos: listaComBusca(ficha.combos, c => enxugar({ nome: c.nome, etapas: lista(c.etapas || c.passos).length || undefined }), busca),
                followUps: listaComBusca(ficha.followUps, f => enxugar({ nome: f.nome, gatilho: f.gatilho || undefined }), busca),
            };
        case 'poderes':
            return { poderes: listaComBusca(ficha.poderes, resumoPoder, busca, semRacasAcesso(estado)) };
        case 'elementos':
            return { tecnicas: listaComBusca(ficha.ataquesElementais, resumoTecnica, busca, semRacasAcesso(estado)) };
        case 'forca': {
            const daForca = {};
            Object.keys(ficha).forEach((k) => { if (/^(forca|energiaForca)/i.test(k) && k !== 'forca') daForca[k] = ficha[k]; });
            const tecnicas = lista(ficha.poderes).filter(p => p && (normalizar(p.categoria) === 'forca' || p.forca || p.ladoForca));
            return { barra: ficha.forca, ...daForca, ...(tecnicas.length ? { tecnicas: listaComBusca(tecnicas, resumoPoder, busca, semRacasAcesso(estado)) } : {}) };
        }
        default:
            return base;
    }
}

// ---------- Grimório Supremo ----------
function conteudoDoSupremo(registro, estado, busca) {
    const visiveis = modelosVisiveis(registro, { isMestre: estado.isMestre, meuNome: estado.meuNome });
    const comoCatalogo = visiveis.map(m => ({ modelo: m, cap: capacidadeDoModelo(m) }));
    const porCategoria = {};
    comoCatalogo.forEach(({ cap }) => { porCategoria[cap.rotuloCategoria] = (porCategoria[cap.rotuloCategoria] || 0) + 1; });
    const itens = comoCatalogo.map(({ modelo, cap }) => ({ ...modelo.item, _categoria: cap.rotuloCategoria }));
    const saida = {
        total: visiveis.length, porCategoria,
        modelos: listaComBusca(itens, i => enxugar({ nome: i.nome, categoria: i._categoria, elemento: i.elemento || undefined, dados: dadosDe(i) || undefined, custo: custoDe(i) || undefined }), busca),
        observacao: estado.isMestre
            ? 'Mestre: para criar/editar um modelo use propor_habilidade/propor_magia com alvo "Supremo" (editar = nome do modelo); para ver um modelo inteiro, ver_item_da_ficha com nome "Supremo".'
            : 'Só os modelos que o Mestre liberou para você. Para receber um, peça pelo botão Solicitar na aba Lore › Grimório Supremo.',
    };
    if (estado.isMestre) {
        const pedidos = pedidosPendentes(registro && registro.pedidos);
        if (pedidos.length) saida.pedidosEsperando = pedidos.slice(0, 20).map(p => ({ de: p.de, chave: p.chave }));
    }
    return saida;
}

// ---------- Catálogo de Itens ----------
function conteudoDoCatalogo(mesa, estado, busca) {
    const itens = montarCatalogo(mesa).map(e => ({ nome: e.nome, categoria: rotuloDoGrupo(e.grupo), descricao: e.desc, estilos: e.estilos, versoes: Object.fromEntries(raridadesDaEntrada(e).map(r => [r, resumoDoItem(e.versoes[r]).join(' · ') || 'sem números'])) }));
    const porCategoria = {};
    itens.forEach((i) => { porCategoria[i.categoria] = (porCategoria[i.categoria] || 0) + 1; });
    const eu = normalizar(estado.meuNome);
    return enxugar({
        danoPadraoPorRaridade: resumoDosPadroes(), porCategoria,
        ...(busca ? { itens: listaComBusca(itens, i => i.nome, busca) } : { dica: 'Use busca para ver um item com os números de cada raridade.' }),
        taxasDeTroca: listarTaxas(mesa && mesa.taxas).map(t => `${t.deQtd}× ${t.de} por ${t.paraQtd}× ${t.para}`),
        pedidosEsperando: listarPedidos(mesa && mesa.pedidos).filter(p => estado.isMestre || normalizar(p.de) === eu).slice(0, 20).map(p => ({ de: p.de, tipo: p.tipo, nome: p.nome, ...(p.tipo === 'item' ? { raridade: p.raridade, qtd: p.qtd } : { ideia: p.ideia }) })),
        observacao: estado.isMestre ? 'O Mestre aprova, entrega, edita e cria itens no Compêndio › Catálogo de Itens (abrir_na_tela destino "itens"). Você não grava nada aqui.' : 'O jogador pede pelo botão Pedir, no Compêndio › Catálogo de Itens (abrir_na_tela destino "itens"). Você não grava nada aqui.',
    });
}

// ---------- Compêndio ----------
function conteudoDoCompendio(estado, secao, busca) {
    const ov = overridesDoCompendio(estado.personagens, estado.minhaFicha);
    const resumoItem = (i) => (i && i._grand
        ? enxugar({ grand: i.nome, titular: i.titular || undefined, candidatos: i.candidatos || undefined })
        : enxugar({ nome: i.nome || i.titulo, titulo: i.nome && i.titulo ? i.titulo : undefined, passiva: i.passiva || undefined, desc: i.desc ? String(i.desc).slice(0, 160) : undefined }));
    const secoes = {
        // O efeito das Classes com mecânica em código vem sempre do código, como na aba.
        classes: () => mesclarCompendio([...CLASSES_REGULARES_BASE, ...CLASSES_EXTRA_BASE], ov.classes).map(comTextoDeCodigo),
        condicoes: () => mesclarCompendio(CONDICOES_BASE, ov.condicoes),
        elementos: () => mesclarCompendio(ELEMENTOS_BASE, ov.elementos),
        regras: () => mesclarCompendio(REGRAS_BASE, ov.regras),
        // Grands: "<classe>_<mesa>" = titular; "<classe>_<mesa>_candidatos" = lista; "_icone" = foto (de fora).
        grands: () => {
            const grands = ov.grands || {};
            // Classe só com candidatos (ainda sem titular) também entra.
            const ids = [...new Set(Object.keys(grands).filter(k => !/_icone$/.test(k)).map(k => k.replace(/_candidatos$/, '')))];
            return ids.map((id) => {
                const v = grands[id];
                const candidatos = grands[`${id}_candidatos`];
                return {
                    _grand: true, id, nome: id,
                    titular: v && typeof v === 'object' && !Array.isArray(v) ? (v.titular || v.nome || '') : (Array.isArray(v) ? v.join(', ') : v),
                    ...(Array.isArray(candidatos) ? { candidatos } : (candidatos && typeof candidatos === 'object' ? { candidatos: Object.values(candidatos) } : {})),
                };
            });
        },
    };
    if (secao && secoes[secao]) return { secao, ...listaComBusca(secoes[secao](), resumoItem, busca) };
    // Sem seção: quantos itens tem cada uma (e, com busca, os achados de todas).
    const saida = {};
    SECOES_COMPENDIO_LEITURA.forEach((s) => {
        const itens = secoes[s]();
        saida[s] = busca ? listaComBusca(itens, resumoItem, busca) : { total: itens.length, nomes: itens.map(i => i.nome || i.titulo || i.id).filter(Boolean).slice(0, 40) };
    });
    return saida;
}

// ---------- Painel do Mestre ----------
function conteudoDoMestre(estado, registro) {
    const pendentes = lista(estado.sextaFeiraPendentes).filter(p => p && typeof p === 'object');
    const jogadores = Object.entries(estado.personagens || {})
        .filter(([, f]) => f && typeof f === 'object' && !(f.isNPC || (f.bio && f.bio.mesa === 'npc')))
        .map(([n, f]) => ({ nome: n, vida: f.vida && f.vida.atual !== undefined ? Math.floor((Number(f.vida.atual) || 0) / FATOR_EXIBICAO_VITAIS) : undefined }));
    const npcs = Object.entries(estado.personagens || {}).filter(([, f]) => f && (f.isNPC || (f.bio && f.bio.mesa === 'npc'))).map(([n]) => n);
    return {
        pedidosDaSexta: pendentes.slice(0, 20).map(p => ({ tipo: p.tipo, alvo: p.alvo, nome: p.objeto && p.objeto.nome, de: p.solicitante, edicao: !!p.edicao })),
        pedidosDoSupremo: registro ? pedidosPendentes(registro.pedidos).slice(0, 20).map(p => ({ de: p.de, chave: p.chave })) : 'não carregado',
        turno: estado.resumoTurnoMapa ? enxugar(estado.resumoTurnoMapa, { limiteLista: 20 }) : null,
        jogadores, npcs: npcs.slice(0, 40),
    };
}

// ---------- execução ----------
// opcoes.carregarRegistro(): Promise<{ modelos, liberacoes, pedidos }> (mesas/<mesa>/registro), só quando precisa.
export async function executarLerAba(args, estado = {}, { carregarRegistro, carregarItens } = {}) {
    try {
        const a = args || {};
        const aba = normalizar(a.aba);
        const def = ABAS_LEITURA[aba];
        if (!def) return { erro: `Abas que dá para ler: ${IDS_ABAS_LEITURA.join(', ')}.` };
        const busca = String(a.busca || '').trim().slice(0, 80);
        let conteudo;
        let personagem;
        if (ABAS_DA_FICHA.includes(aba)) {
            const achado = resolverPersonagem(estado, a.nome);
            if (!achado || achado.supremo) return { erro: `Não encontrei o personagem "${a.nome || 'de quem pergunta'}". Use listar_personagens.` };
            const podeVer = !!estado.isMestre || normalizar(achado.nome) === normalizar(estado.meuNome);
            if (!podeVer) return { erro: `A ficha de ${achado.nome} é só do dono e do Mestre: de outros jogadores dá para ver o resumo público (consultar_ficha).` };
            personagem = achado.nome;
            conteudo = conteudoDaFicha(aba, achado.nome, achado.ficha, estado, busca);
        } else if (aba === 'itens') {
            let mesa = null;
            if (typeof carregarItens === 'function') { try { mesa = await carregarItens(); } catch (e) { mesa = null; } }
            conteudo = conteudoDoCatalogo(mesa, estado, busca);
            if (!mesa) conteudo.aviso = 'Não consegui ler o que o Mestre mudou: esta é a lista que vem com o app.';
        } else if (aba === 'supremo' || aba === 'mestre') {
            if (aba === 'mestre' && !estado.isMestre) return { erro: 'O Painel do Mestre é só do Mestre.' };
            let registro = null;
            if (typeof carregarRegistro === 'function') {
                try { registro = await carregarRegistro(); } catch (e) { registro = null; }
            }
            if (aba === 'supremo') {
                if (!registro) return { erro: 'Não consegui ler o Grimório Supremo agora (sem conexão?).' };
                conteudo = conteudoDoSupremo(registro, estado, busca);
            } else {
                conteudo = conteudoDoMestre(estado, registro);
            }
        } else {
            const secao = SECOES_COMPENDIO_LEITURA.includes(normalizar(a.secao)) ? normalizar(a.secao) : '';
            conteudo = conteudoDoCompendio(estado, secao, busca);
        }
        const cabido = caber(conteudo);
        return {
            aba: def.rotulo,
            ...(personagem ? { personagem } : {}),
            ...(busca ? { busca } : {}),
            ...cabido,
            instrucao: 'Responda com base nestes dados (são os mesmos da aba). Para mudar algo de poderes, Técnicas, itens, Combos ou Follow Ups use as propor_*; o resto a pessoa ajusta na própria aba (abrir_na_tela leva até lá).',
        };
    } catch (err) {
        return { erro: `Falha ao ler a aba (${err?.message || 'erro desconhecido'}).` };
    }
}
