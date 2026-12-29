import { ehNpc } from './tipoPersonagem.js';
import { LIMITE_RECADO } from './recadosSexta.js';
import { htmlParaTexto } from "./escaparHtml.js";
import { acharItemParaEditar, dadosParaEditar, montarEdicao, linhasDaEdicao, itemParaVer, escolherChaves } from './edicaoSexta.js';
import { acharCartaoParaEditar } from './revisaoProposta.js';
import { casarHabilidadesDaEdicao, planejarFilhas, temMudancaNasFilhas, filhasDoPoder, habilidadeDaFilha, MAX_FILHAS_POR_EDICAO } from './edicaoFilhas.js';
import { mediasDoGrupo } from './npcSexta.js';
import { ALVO_SUPREMO, ehAlvoSupremo, fichaDoSupremo, ERRO_SO_MESTRE_SUPREMO, ERRO_TIPO_SUPREMO, TIPO_MODELO_POR_PROPOSTA } from './supremoSexta.js';
// ==========================================
// SEXTA-FEIRA — FERRAMENTAS (function calling do Gemini), lógica pura.
//
// Em vez de mandar a mesa inteira em cada pergunta, a Sexta-Feira recebe a lista de ferramentas
// abaixo e pede só o que precisa (uma ficha, o combate, o feed, a lore, a Árvore, uma simulação).
// Quem executa é o navegador de quem perguntou, com os dados que o app já tem (store + Firebase).
//
// 🔒 Permissões por papel:
//   - Mestre/Co-Mestre: vê tudo (fichas completas de todos, NPCs, Futuro dos Registros).
//   - Jogador: a PRÓPRIA ficha completa; dos outros só o público (nome, raça, classe, % de Vida);
//     Registros só do Presente; simulações só da própria ficha.
//
// 🔢 Todo número vem das funções do motor (core/poder.js, core/fadiga.js, core/vitals.js,
// core/prestigioDistribuicao.js) — a IA nunca calcula Poder/Fadiga por conta própria.
// ==========================================
import { calcularPoderAtual } from './poder.js';
import { racaPrincipalVisivel, contextoDoViewer } from './racasVisibilidade.js';
import { getRawBase } from './attributes.js';
import { calcularFadigaAtual, calcularGanhoFadigaDinamico } from './fadiga.js';
import { getTetoExibidoComFator, FATOR_EXIBICAO_VITAIS } from './vitals.js';
import {
    CATEGORIAS_PRESTIGIO, MULTS_BASE_PRESTIGIO, PRESTIGIO_PARA_ASCENDER,
    calcularBaseDoPrestigio, getPontosPrestigioDisponiveis,
} from './prestigioDistribuicao.js';
import {
    TIPO_POR_FERRAMENTA, TIPOS_SO_MESTRE, normalizarProposta, normalizarHabilidadesInternas, avaliarEquilibrio, resumirProposta, ROTULO_TIPO, CAMPO_FICHA_POR_TIPO,
    comPastaDoElemento, pastaDoElemento, FERRAMENTA_DO_LOTE, MAX_LOTE,
} from './sextaFeiraCriacao.js';
import { lerReferencia, MAX_FATO_MEMORIA } from './fichaReferencia.js';
import { normalizarPedidoMecanica, TIPOS_ONDE_MECANICA } from './mecanicasPedidas.js';
import { consultarRegrasDaMesa, TEMAS_REGRAS } from './regrasMesaSexta.js';
import { avisosDeEnergiaVisiveis } from './vantagemEnergia.js';

const VITAIS = ['vida', 'mana', 'aura', 'chakra', 'corpo'];
const LIMITE_FEED = 30;
const LIMITE_TEXTO_LORE = 6000;
const LIMITE_TURNOS_PROJECAO = 100;

// ---------- declarações enviadas ao Gemini (formato functionDeclarations da API REST) ----------
export const DECLARACOES_FERRAMENTAS = [
    {
        name: 'listar_personagens',
        description: 'Lista os personagens de jogadores e os NPCs da mesa, com o que quem pergunta pode ver de cada um.',
        parameters: { type: 'OBJECT', properties: {} },
    },
    {
        name: 'consultar_ficha',
        description: 'Dados de um personagem calculados pelo motor do jogo: Poder Calculado, vitais, Fadiga, Supressão, Prestígio, Ascensão, poderes ativos, armas e magias. Jogadores só veem a ficha completa do próprio personagem.',
        parameters: {
            type: 'OBJECT',
            properties: { nome: { type: 'STRING', description: 'Nome do personagem (vazio = quem está perguntando).' } },
        },
    },
    {
        name: 'estado_combate',
        description: 'Cena atual do Mapa, ordem de turno, de quem é a vez e quem vem depois.',
        parameters: { type: 'OBJECT', properties: {} },
    },
    {
        name: 'feed_recente',
        description: 'Últimos acontecimentos do feed de combate (ataques, testes, danos, mensagens do sistema), do mais antigo pro mais recente.',
        parameters: {
            type: 'OBJECT',
            properties: { quantidade: { type: 'INTEGER', description: `Quantos eventos (1 a ${LIMITE_FEED}, padrão 15).` } },
        },
    },
    {
        name: 'buscar_lore',
        description: 'Procura um termo nos Registros Akáshicos (capítulos e arcos da história da mesa) e devolve os trechos que o mencionam.',
        parameters: {
            type: 'OBJECT',
            properties: { termo: { type: 'STRING', description: 'Nome, lugar ou assunto a procurar.' } },
            required: ['termo'],
        },
    },
    {
        name: 'ler_ficha_referencia',
        description: 'Lê a FICHA DE REFERÊNCIA guardada de um personagem (o texto original da ficha, ex.: o Google Docs dele). Sem secao: devolve os títulos das seções. Com secao: o texto das seções que batem (ex.: "Técnicas de Fogo"), cada uma marcada com o caminho "▸ [Parte › Título]"; "partes" diz de que parte(s) veio e "tambemCitam" lista seções separadas que só têm o termo no nome (não use sem pedirem). Use para trazer técnicas, habilidades ou itens da ficha para as mecânicas atuais (depois, propor_varias_*).',
        parameters: {
            type: 'OBJECT',
            properties: {
                alvo: { type: 'STRING', description: 'Personagem (vazio = quem está pedindo). Jogadores só leem a própria.' },
                secao: { type: 'STRING', description: 'Título ou palavras da seção (vazio = índice).' },
                pagina: { type: 'INTEGER', description: 'Para seções longas: 2, 3… continua o texto.' },
            },
        },
    },
    {
        name: 'buscar_arvore',
        description: 'Procura personagens/NPCs na Árvore Genealógica da mesa (famílias, parentesco, papel, classe, elemento, status, lore).',
        parameters: {
            type: 'OBJECT',
            properties: { termo: { type: 'STRING', description: 'Nome, família ou papel a procurar (vazio = lista as famílias).' } },
        },
    },
    {
        name: 'transcricoes_recentes',
        description: 'Falas transcritas da mesa (voz do Mestre como narrador ou NPC, e dos jogadores) nas últimas horas, da mais antiga pra mais recente.',
        parameters: {
            type: 'OBJECT',
            properties: {
                horas: { type: 'NUMBER', description: 'Quantas horas pra trás (padrão 6, máximo 48).' },
                termo: { type: 'STRING', description: 'Opcional: só falas que contenham este termo (ex.: nome de um NPC).' },
            },
        },
    },
    {
        name: 'registrar_mecanica_faltando',
        description: 'Registra uma MECÂNICA QUE FALTA no app: use quando um efeito de uma ficha/técnica não cabe em nenhum campo das ferramentas de criação (nem efeitos, estados, gatilhos, suporte, aoAcertar, reflexo, reutilizacao). Vira um pedido em ⚙️ Config → 📝 Mecânicas pedidas, com um prompt pronto para os programadores. Não use para o que já dá para fazer; um pedido por mecânica (o mesmo título não duplica).',
        parameters: {
            type: 'OBJECT',
            properties: {
                titulo: { type: 'STRING', description: 'Nome curto da mecânica (ex.: "Dano que ignora escudos", "Clone que copia a última técnica").' },
                tecnica: { type: 'STRING', description: 'Nome da técnica/poder/item onde apareceu.' },
                trecho: { type: 'STRING', description: 'O trecho da ficha que descreve o efeito, como está.' },
                comoFunciona: { type: 'STRING', description: 'Como a mecânica deve funcionar no jogo, com números e quando vale.' },
                exemplo: { type: 'STRING', description: 'Opcional: um exemplo de uso em combate.' },
                onde: { type: 'STRING', enum: TIPOS_ONDE_MECANICA, description: 'Onde ela entra no app.' },
            },
            required: ['titulo', 'comoFunciona'],
        },
    },
    {
        name: 'memorizar_fato',
        description: 'SOMENTE quando o Mestre pedir explicitamente para você lembrar/guardar algo: grava um fato na memória permanente da mesa.',
        parameters: {
            type: 'OBJECT',
            properties: {
                texto: { type: 'STRING', description: 'O fato, em uma frase curta e completa.' },
                soMestre: { type: 'BOOLEAN', description: 'true se for segredo que só o Mestre pode ver.' },
            },
            required: ['texto'],
        },
    },
    {
        name: 'mandar_recado',
        description: 'Entrega um recado a OUTRA pessoa da mesa, quando quem fala pedir para avisar, chamar ou mandar recado para alguém ("avisa o João que..."). O recado aparece no chat da pessoa com você e como notificação no celular dela. Escreva o texto já no seu estilo, curto, dizendo quem pediu.',
        parameters: {
            type: 'OBJECT',
            properties: {
                para: { type: 'STRING', description: 'Nome do personagem/jogador que vai receber (use listar_personagens se não souber).' },
                texto: { type: 'STRING', description: `O recado, até ${LIMITE_RECADO} caracteres.` },
            },
            required: ['para', 'texto'],
        },
    },
    {
        name: 'consultar_regras',
        description: `Regras NOVAS da mesa que não estão nas fichas: ${TEMAS_REGRAS.map(t => t.id).join(', ')}. Use antes de explicar ou aplicar uma dessas mecânicas (energia Flexível/Fixa das Técnicas, Adaptação Infinita, capítulos da página IV, Vantagens entre Elementos, Defesa com elemento na Reação, Vantagens entre energias, Modo Logia, ordem de turno/iniciativa no Mapa, microfone e fone). Sem tema devolve a lista.`,
        parameters: {
            type: 'OBJECT',
            properties: {
                tema: { type: 'STRING', description: 'Id do tema ou uma palavra (ex.: "energia", "adaptacao", "vantagens", "logia", "turnos", "audio").' },
            },
        },
    },
    {
        name: 'simular_prestigio',
        description: 'Simula colocar pontos de Prestígio numa categoria (vida, mana, aura, chakra ou corpo) e devolve o Poder Calculado antes e depois, sem mudar nada na ficha.',
        parameters: {
            type: 'OBJECT',
            properties: {
                categoria: { type: 'STRING', description: 'vida, mana, aura, chakra ou corpo.' },
                pontos: { type: 'INTEGER', description: 'Quantos pontos de Prestígio adicionar.' },
                nome: { type: 'STRING', description: 'Personagem (vazio = quem está perguntando).' },
            },
            required: ['categoria', 'pontos'],
        },
    },
    {
        name: 'projetar_fadiga',
        description: 'Projeta a Fadiga de Combate turno a turno lutando com uma Supressão de Poder fixa (sem mudar nada na ficha), e quantos turnos até atingir uma Fadiga alvo.',
        parameters: {
            type: 'OBJECT',
            properties: {
                supressao: { type: 'NUMBER', description: 'Porcentagem do Poder em uso (1 a 100). Vazio = a atual.' },
                turnos: { type: 'INTEGER', description: `Quantos turnos projetar (1 a ${LIMITE_TURNOS_PROJECAO}, padrão 10).` },
                fadigaAlvo: { type: 'NUMBER', description: 'Opcional: Fadiga % alvo pra contar quantos turnos leva.' },
                nome: { type: 'STRING', description: 'Personagem (vazio = quem está perguntando).' },
            },
        },
    },
    {
        name: 'ver_item_da_ficha',
        description: 'Mostra como está, campo a campo, um poder/habilidade, Técnica Elemental, item, Combo ou Follow Up da ficha. Use antes de editar algo que já existe (propor_* com "editar"). Jogadores só veem a própria ficha. Mestre: nome "Supremo" mostra um modelo do Grimório Supremo (habilidade ou magia).',
        parameters: {
            type: 'OBJECT',
            properties: {
                tipo: { type: 'STRING', enum: ['habilidade', 'magia', 'item', 'combo', 'follow_up'], description: 'O que é: habilidade (poderes/Formas), magia (Técnica Elemental), item, combo ou follow_up.' },
                item: { type: 'STRING', description: 'Nome (ou id) do item na ficha.' },
                nome: { type: 'STRING', description: 'Personagem (vazio = quem está perguntando). "Supremo" = Grimório Supremo (só Mestre).' },
            },
            required: ['tipo', 'item'],
        },
    },
];

// Tipo da ferramenta de ver/editar → campo da ficha.
const CAMPO_POR_TIPO_VER = { habilidade: 'poderes', magia: 'ataquesElementais', item: 'inventario', combo: 'combos', follow_up: 'followUps' };
// Tipo da ferramenta de ver → tipo da proposta (para achar o cartão aberto da conversa).
const TIPO_PROPOSTA_POR_TIPO_VER = { habilidade: 'poder', magia: 'magia', item: 'item', combo: 'combo', follow_up: 'followup' };

// ---------- utilitários ----------
const num = (v) => { const n = parseFloat(v); return Number.isFinite(n) ? n : 0; };
const arred = (v, casas = 1) => { const f = Math.pow(10, casas); return Math.round(num(v) * f) / f; };
const normalizar = (s) => String(s || '').trim().toLowerCase();
const lista = (v) => (Array.isArray(v) ? v : (v && typeof v === 'object' ? Object.values(v) : [])).filter(Boolean);
const clonar = (obj) => JSON.parse(JSON.stringify(obj || {}));

// Personagem de jogador pelo nome (exato, depois sem maiúsculas, depois parcial único).
export function resolverPersonagem(estado, nome) {
    // 📚 Grimório Supremo (core/supremoSexta.js): os modelos como uma ficha, carregados por executarFerramenta (só Mestre).
    if (ehAlvoSupremo(nome) && estado && estado.supremoFicha) return { nome: ALVO_SUPREMO, ficha: estado.supremoFicha, supremo: true };
    const meuNome = estado.meuNome || '';
    const alvo = normalizar(nome);
    if (!alvo || alvo === normalizar(meuNome)) return estado.minhaFicha ? { nome: meuNome, ficha: estado.minhaFicha } : null;
    const todos = Object.entries(estado.personagens || {}).filter(([, f]) => f && typeof f === 'object');
    const exato = todos.find(([n]) => normalizar(n) === alvo);
    if (exato) return { nome: exato[0], ficha: exato[1] };
    const parciais = todos.filter(([n]) => normalizar(n).includes(alvo));
    if (parciais.length === 1) return { nome: parciais[0][0], ficha: parciais[0][1] };
    return null;
}

function podeVerDetalhes(estado, nome) {
    return !!estado.isMestre || normalizar(nome) === normalizar(estado.meuNome);
}

function resumoVital(ficha, k) {
    if (!ficha?.[k]) return null;
    let teto = 0;
    try { teto = num(getTetoExibidoComFator(k, ficha)); } catch (e) { teto = 0; }
    const atualBruto = ficha[k].atual === undefined ? teto : num(ficha[k].atual);
    return {
        atual: Math.floor(atualBruto / FATOR_EXIBICAO_VITAIS),
        maximo: Math.floor(teto / FATOR_EXIBICAO_VITAIS),
        porcentagem: teto > 0 ? arred(Math.min(100, Math.max(0, (atualBruto / teto) * 100))) : 0,
    };
}

function prestigioDaCategoria(ficha, cat) {
    if (cat === 'status') return Math.floor(num(ficha?.statusPrestigioAplicado));
    // Mesma leitura de getBasePFor (Ficha Def/Marcados.jsx): getRawBase aceita bases salvas como texto.
    const div = num(ficha?.divisores?.[cat]) || 1;
    return Math.floor((num(getRawBase(ficha, cat)) / (MULTS_BASE_PRESTIGIO[cat] || 1)) * div) || 0;
}

function poderDe(ficha, estado) {
    try { return calcularPoderAtual(ficha, estado.divisorPoderMesa).poderGlobal; } catch (e) { return 0; }
}

// Ficha completa (dono ou Mestre).
export function resumoFichaDetalhado(nome, ficha, estado) {
    const bio = ficha.bio || {};
    // 🙈 Raça oculta para quem pergunta (core/racasVisibilidade.js): sem meuNome no estado, quem pede é o dono (visão de jogador); Mestre vê tudo.
    const racaVis = racaPrincipalVisivel(estado && estado.cenario, ficha, contextoDoViewer({ nomeDono: nome, meuNome: estado && estado.meuNome, isMestre: !!(estado && estado.isMestre), souDono: estado && estado.meuNome ? undefined : true }));
    const vitais = {};
    VITAIS.forEach((k) => { const r = resumoVital(ficha, k); if (r) vitais[k] = r; });
    const prestigio = {};
    CATEGORIAS_PRESTIGIO.forEach((cat) => { prestigio[cat] = prestigioDaCategoria(ficha, cat); });
    let supressao = num(ficha.supressaoPoder);
    if (ficha.supressaoPoder === undefined || ficha.supressaoPoder === '') supressao = 100;
    const inventario = lista(ficha.inventario);
    const poderes = lista(ficha.poderes);
    return {
        nome,
        raca: racaVis.oculta ? (racaVis.texto || 'N/A') : (bio.raca || 'N/A'),
        classe: bio.classe || 'N/A',
        poderCalculado: poderDe(ficha, estado),
        supressaoPoder: arred(supressao),
        fadigaPorcentagem: arred(calcularFadigaAtual(ficha)),
        ascensaoBase: parseInt(ficha.ascensaoBase, 10) || 1,
        vitais,
        prestigio,
        pontosPrestigioDisponiveis: getPontosPrestigioDisponiveis(ficha),
        iniciativa: num(ficha.iniciativa),
        formasAtivas: poderes.filter(p => p.ativa && normalizar(p.categoria) === 'forma').map(p => p.nome),
        poderesAtivos: poderes.filter(p => p.ativa && normalizar(p.categoria) !== 'forma').map(p => p.nome),
        armasEquipadas: inventario.filter(i => i.equipado && i.tipo === 'arma').map(i => i.nome),
        magiasPreparadas: lista(ficha.ataquesElementais).filter(m => m.equipado).map(m => `${m.nome} (${m.elemento || 'Neutro'})`),
    };
}

// O que qualquer jogador pode ver de outro personagem.
function resumoFichaPublico(nome, ficha, estado) {
    const bio = ficha.bio || {};
    const vida = resumoVital(ficha, 'vida');
    // Só a Raça PÚBLICA de outro personagem: privada/secreta saem como "Raça desconhecida".
    const racaVis = racaPrincipalVisivel(estado && estado.cenario, ficha, contextoDoViewer({ souDono: false, isMestre: false }));
    return { nome, raca: racaVis.oculta ? (racaVis.texto || 'N/A') : (bio.raca || 'N/A'), classe: bio.classe || 'N/A', vidaPorcentagem: vida ? vida.porcentagem : null, observacao: 'Só dados públicos: a ficha completa de outro personagem é exclusiva do dono e do Mestre.' };
}

// `verNumeros`: só o Mestre vê o dano recalculado pela Disputa de Poder (os jogadores sabem só a rolagem).
export function resumirEventoFeed(e, verNumeros = false) {
    if (!e || typeof e !== 'object') return null;
    const partes = [`[${e.tipo || 'evento'}] ${e.nome || '?'}`];
    if (e.texto) partes.push(String(e.texto));
    if (e.nomeTeste) partes.push(`teste: ${e.nomeTeste}`);
    if (e.armaStr) partes.push(`com ${htmlParaTexto(e.armaStr)}`);
    if (e.alvoNome) partes.push(`alvo: ${e.alvoNome}`);
    if (e.total !== undefined) partes.push(`total: ${e.total}`);
    if (e.acertoTotal !== undefined) partes.push(`acerto: ${e.acertoTotal}`);
    if (e.dano !== undefined) partes.push(`dano: ${e.dano}`);
    if (verNumeros && e.danoAplicado !== undefined && e.danoAplicado !== e.dano) partes.push(`no alvo: ${e.danoAplicado}`);
    if (verNumeros && e.textoDisputa) partes.push(String(e.textoDisputa));
    if (verNumeros && e.textoMestre) partes.push(String(e.textoMestre));
    if (verNumeros) partes.push(...avisosDeEnergiaVisiveis(e.avisosEnergia, null, true));
    if (e.acertouAlvo !== undefined) partes.push(e.acertouAlvo ? 'ACERTOU' : 'ERROU');
    return partes.join(' | ').substring(0, 300);
}

function trechosComTermo(capitulos, termo, rotulo) {
    const alvo = normalizar(termo);
    const achados = [];
    lista(capitulos).forEach((cap) => lista(cap.arcos).forEach((arco) => {
        String(arco.texto || '').split('\n').forEach((linha) => {
            if (linha.trim().length > 3 && normalizar(linha).includes(alvo)) {
                achados.push(`(${rotulo} > ${cap.titulo} > ${arco.titulo}) ${linha.trim()}`);
            }
        });
    }));
    return achados;
}

// ---------- 🛠️ criação com confirmação (core/sextaFeiraCriacao.js) ----------
async function executarProposta(tipo, a, estado, registrarProposta, cartoesDaConversa) {
    try {
        if (TIPOS_SO_MESTRE.includes(tipo) && !estado.isMestre) return { erro: 'Só o Mestre pode preparar isso.' };
        if (typeof registrarProposta !== 'function') return { erro: 'Criação indisponível nesta conversa.' };
        const dados = { ...a };
        delete dados.alvo;
        delete dados.substitui;
        delete dados.editar;
        let alvo = null;
        let fichaAlvo = null;
        if (tipo === 'poder' || tipo === 'magia' || tipo === 'item' || tipo === 'combo' || tipo === 'followup') {
            const achado = resolverPersonagem(estado, a.alvo);
            if (!achado) return { erro: `Não encontrei o personagem "${a.alvo || 'de quem pede'}". Use listar_personagens.` };
            if (!podeVerDetalhes(estado, achado.nome)) return { erro: 'Jogadores só podem pedir criações para o próprio personagem.' };
            alvo = achado.nome;
            fichaAlvo = achado.ficha;
            if (achado.supremo) {
                if (!TIPO_MODELO_POR_PROPOSTA[tipo]) return { erro: ERRO_TIPO_SUPREMO };
                if (a.habilidades !== undefined || a.removerHabilidades !== undefined) {
                    return { erro: 'No Grimório Supremo as habilidades de dentro de um Poder não entram: crie cada uma como um modelo próprio (propor_habilidade com alvo "Supremo"), sem o campo habilidades.' };
                }
            }
        }
        const nomesConhecidos = [
            ...(estado.meuNome ? [estado.meuNome] : []),
            ...Object.keys(estado.personagens || {}),
        ];
        // ✏️ Edição de algo que já existe na ficha (core/edicaoSexta.js): o que veio por cima do item atual.
        if (a.editar !== undefined && a.editar !== null && String(a.editar).trim()) {
            // O rascunho que ela acabou de escrever ainda é um cartão (não está na ficha): editar = ajustar o cartão.
            const achadoCartao = alvo ? acharCartaoParaEditar(lerCartoes(cartoesDaConversa), { tipo, alvo, referencia: a.editar }) : null;
            if (achadoCartao && achadoCartao.enviado) {
                return { erro: `O cartão "${achadoCartao.enviado.objeto?.nome || a.editar}" já foi enviado ao Mestre e espera aprovação: diga isso. Dá para editar depois que ele aprovar (aí está na ficha), ou preparar um cartão novo já corrigido (sem editar).` };
            }
            if (achadoCartao && achadoCartao.cartao) {
                return executarAjusteDeCartao(tipo, a, estado, registrarProposta, { alvo, fichaAlvo, nomesConhecidos }, achadoCartao.cartao);
            }
            return executarEdicao(tipo, a, estado, registrarProposta, { alvo, fichaAlvo, nomesConhecidos });
        }
        // 👹 NPC (core/npcSexta.js): os números saem calibrados pelas fichas dos jogadores da mesa.
        const extrasNpc = tipo === 'npc' ? {
            // Só fichas de jogadores, cada uma uma vez: a de quem fala (se não for o Mestre) e as da mesa, sem repetir a dele.
            medias: mediasDoGrupo([
                ...(estado.minhaFicha && !estado.isMestre ? [estado.minhaFicha] : []),
                ...Object.entries(estado.personagens || {}).filter(([n]) => normalizar(n) !== normalizar(estado.meuNome)).map(([, f]) => f),
            ]),
            padrao: estado.fichaPadrao || {},
        } : {};
        const normalizado = normalizarProposta(tipo, dados, { nomesConhecidos, contadores: ((fichaAlvo && fichaAlvo.contadores) || []).map(c => ({ id: c.id, nome: c.nome })), ...extrasNpc });
        const { avisos, valido, quantidade } = normalizado;
        if (!valido) return { erro: 'Proposta incompleta.', avisos };
        // 🗂️ Poder novo vai para a pasta do elemento no Grimório (Fogo, Luz… ou Neutro).
        const objeto = tipo === 'poder' ? comPastaDoElemento(normalizado.objeto) : normalizado.objeto;
        if (tipo === 'npc' && Object.keys(estado.personagens || {}).some(n => normalizar(n) === normalizar(objeto.nome))) {
            avisos.push(`Já existe um personagem "${objeto.nome}" na mesa: criar vai perguntar se sobrescreve a ficha dele.`);
        }
        // ✏️ Já há um item com esse nome na ficha: o normal é editar o que existe, não criar outro igual.
        const campoFicha = CAMPO_FICHA_POR_TIPO[tipo];
        if (campoFicha && fichaAlvo && objeto && objeto.nome && lista(fichaAlvo[campoFicha]).some(i => i && normalizar(i.nome) === normalizar(objeto.nome))) {
            avisos.push(`Já existe "${objeto.nome}" na ficha de ${alvo}: se a ideia era mudar o que já existe, refaça com editar = "${objeto.nome}" (este cartão criaria outro).`);
        }
        const supremo = !!(fichaAlvo && fichaAlvo.ehSupremo);
        // O Supremo não tem nível de personagem: sem comparação de equilíbrio com a "ficha" dos modelos.
        const avisosEquilibrio = supremo ? [] : avaliarEquilibrio(tipo, objeto, fichaAlvo);
        if (supremo && objeto && objeto.nome && lista(fichaAlvo[campoFicha]).some(i => i && normalizar(i.nome) === normalizar(objeto.nome))) {
            return { erro: `Já existe o modelo "${objeto.nome}" no Grimório Supremo: para mudar, refaça com editar = "${objeto.nome}" (ver_item_da_ficha com nome "Supremo" mostra como ele está).` };
        }
        const registro = await registrarProposta({ tipo, objeto, alvo, avisos: [...avisos, ...avisosEquilibrio], quantidade: quantidade || 1, substitui: a.substitui ? String(a.substitui) : null, ...(supremo ? { destino: 'supremo' } : {}) });
        // registrarProposta devolve o id (string) ou { id, versao, mudancas } quando é um ajuste de outra proposta.
        const id = typeof registro === 'object' && registro ? registro.id : registro;
        const revisao = typeof registro === 'object' && registro && registro.versao > 1 ? { versao: registro.versao, mudancas: registro.mudancas || [] } : null;
        // 🎯 Protocolo de criação: o que o alvo já tem do mesmo tipo, para ela comparar e revisar o próprio cartão.
        const referencias = referenciasDaFicha(tipo, fichaAlvo);
        return {
            ok: true, proposta: id, tipo: ROTULO_TIPO[tipo], alvo, resumo: resumirProposta(tipo, objeto),
            ...(revisao ? { versao: revisao.versao, mudou: revisao.mudancas } : {}),
            ajustes: avisos, equilibrio: avisosEquilibrio,
            ...(referencias.length ? { referencias } : {}),
            revisao: 'Antes de responder, revise o cartão: compare com "referencias" (o que o alvo já tem) e leia "equilibrio" e "ajustes". Se algo destoar do nível do personagem ou do pedido, ajuste o MESMO cartão (substitui = este id) agora.',
            instrucao: tipo === 'npc'
                ? 'Diga que preparou a ficha do NPC: o cartão mostra os números (com * os calibrados pela ameaça) e o botão para criar o NPC na mesa. Nada foi gravado ainda.'
                : supremo
                ? 'Diga que preparou o modelo para o Grimório Supremo: o cartão tem o botão Aplicar, que grava o modelo lá (ninguém recebe ainda: depois o Mestre dá/ensina pelo Supremo ou pede para você preparar o cartão na ficha da pessoa). Nada foi gravado ainda.'
                : estado.isMestre
                ? 'Diga que preparou a proposta: ela aparece como um cartão abaixo da sua resposta, com o botão Aplicar. Nada foi gravado ainda.'
                : 'Diga que preparou a proposta: ela aparece como um cartão abaixo da sua resposta, e o jogador pode enviá-la para o Mestre aprovar. Nada foi gravado ainda.',
        };
    } catch (err) {
        return { erro: `Falha ao preparar a proposta (${err?.message || 'erro desconhecido'}).` };
    }
}

// 📦 Várias criações de uma vez (propor_varias_*): cada item passa pelo mesmo caminho da criação individual e vira o
// seu próprio cartão. A resposta volta enxuta (sem as referências repetidas), com o que saiu e o que falhou.
async function executarLote(tipo, a, estado, registrarProposta, cartoesDaConversa) {
    const itens = Array.isArray(a.itens) ? a.itens.filter(i => i && typeof i === 'object') : [];
    if (!itens.length) return { erro: 'Mande a lista em "itens" (cada item com os campos da criação).' };
    const deixados = Math.max(0, itens.length - MAX_LOTE);
    const cartoes = [];
    for (const item of itens.slice(0, MAX_LOTE)) {
        const { editar, substitui, ...dados } = item;
        const r = await executarProposta(tipo, { ...dados, alvo: dados.alvo || a.alvo }, estado, registrarProposta, cartoesDaConversa);
        cartoes.push(r && r.ok
            ? { nome: String(dados.nome || '').slice(0, 80), proposta: r.proposta, resumo: r.resumo, ...(r.ajustes?.length ? { ajustes: r.ajustes } : {}), ...(r.equilibrio?.length ? { equilibrio: r.equilibrio } : {}) }
            : { nome: String(dados.nome || '').slice(0, 80), erro: [(r && r.erro) || 'Falhou.', ...(Array.isArray(r?.avisos) ? r.avisos.slice(0, 2) : [])].join(' ') });
    }
    const criados = cartoes.filter(c => c.proposta).length;
    if (!criados) return { erro: `Nenhum cartão saiu: ${cartoes.map(c => `${c.nome || '?'}: ${c.erro}`).join(' | ')}`.slice(0, 600) };
    return {
        ok: true, criados, cartoes,
        ...(deixados ? { faltaram: `${deixados} item(ns) passaram do limite de ${MAX_LOTE}: chame de novo com o resto.` } : {}),
        instrucao: `Diga que preparou ${criados} cartões (eles aparecem abaixo da sua resposta${estado.isMestre ? ', com Aplicar e "Aprovar todos"' : ''}). `
            + 'EFEITOS: o lote só leva os campos básicos. Antes de responder, para cada item cujo texto original tem efeito (estado, cura, escudo, buff, condição, gatilho, reflexo, reuso, custo por turno, recarga, usos, ao acertar), complete o cartão com a ferramenta individual (editar = id do cartão, o mesmo alvo do lote), todos na mesma rodada; efeito que nenhum campo cobre: registrar_mecanica_faltando (um por mecânica). Se não der tempo de completar algum, diga quais cartões ficaram só com o básico. '
            + 'Cite em uma frase o que adaptou às mecânicas atuais. Se algum item falhou, diga qual e por quê. Nada foi gravado ainda.'
            + (cartoes.some(c => (c.ajustes || []).some(x => /^Sem dados de dano/.test(x))) ? ' Antes de responder: os cartões com "Sem dados de dano" nos ajustes precisam de dados (dadosExtraQtd e dadosExtraFaces, até o teto do elemento) — corrija TODOS de uma vez, na mesma rodada, com a ferramenta individual (editar = id do cartão, o mesmo alvo do lote). Se a técnica não causa dano, mande tipoMecanica "suporte" no lugar.' : '')
            + (cartoes.some(c => (c.ajustes || []).some(x => /passa de 100%/.test(x))) ? ' Os cartões com custo acima de 100% receberam o custo em pontos: corrija custoValor para uma PORCENTAGEM da energia (5–30% comum), na mesma rodada, com editar = id do cartão.' : ''),
    };
}

// 🎯 Até 4 itens do mesmo tipo que o alvo já tem (nome, dados e custo): base de comparação para a criação nova.
const CAMPO_REFERENCIA = { poder: 'poderes', magia: 'ataquesElementais', item: 'inventario' };
export function referenciasDaFicha(tipo, ficha) {
    const campo = CAMPO_REFERENCIA[tipo];
    if (!campo || !ficha) return [];
    return lista(ficha[campo])
        .filter(i => i && typeof i === 'object' && i.nome && i.nome !== '📖 Linhagem & Lore')
        .slice(-4)
        .map((i) => {
            const dados = Number(i.dadosQtd) > 0 ? `${i.dadosQtd}d${i.dadosFaces}` : (Number(i.dadosExtraQtd) > 0 ? `${i.dadosExtraQtd}d${i.dadosExtraFaces}` : 'sem dados');
            const custo = i.custoPercentual !== undefined ? `${i.custoPercentual}%` : (i.custoValor !== undefined ? String(i.custoValor) : '');
            return [String(i.nome).slice(0, 60), dados, custo ? `custo ${custo}` : ''].filter(Boolean).join(' · ');
        });
}

// 🧩 As habilidades de dentro de um Poder da ficha que a edição cria, ajusta ou tira (core/edicaoFilhas.js).
// { habilidades: [{ filhaId, hab }], removerHabilidades: [nomes], filhas: plano } ou null se ela não mexeu nelas.
function prepararFilhasDaEdicao(ficha, poder, brutas, remover, avisos, anteriores = []) {
    const previos = (Array.isArray(anteriores) ? anteriores : []).filter(p => p && p.hab && p.hab.nome);
    if (brutas === undefined && remover === undefined && !previos.length) return null;
    if (brutas !== undefined && brutas !== null && !Array.isArray(brutas)) avisos.push('habilidades precisa ser uma lista; foi ignorado.');
    const filhas = filhasDoPoder(ficha, poder && poder.id);
    const nomeDaFilha = (id) => { const f = id !== null && id !== undefined ? filhas.find(x => String(x.id) === String(id)) : null; return f ? f.nome : ''; };
    // ✏️ Ajuste de um cartão de edição aberto: o que ele já trazia é a base (o que ela não mandar de novo fica como estava,
    // inclusive um campo que ela tinha apagado); o que ela mandar agora vale por cima, achado pelo nome que está no cartão
    // (ou pelo nomeAtual = o nome na ficha).
    const candidatos = previos.map(p => ({ filhaId: p.filhaId ?? null, bruto: { ...p.hab }, enviados: Array.isArray(p.enviados) ? p.enviados : [] }));
    (Array.isArray(brutas) ? brutas : []).filter(b => b && typeof b === 'object' && String(b.nome ?? '').trim()).slice(0, MAX_FILHAS_POR_EDICAO).forEach((b) => {
        const { nomeAtual, ...resto } = b;
        const procurado = normalizar(nomeAtual || b.nome);
        const i = candidatos.findIndex(c => normalizar(c.bruto.nome) === procurado || (c.filhaId !== null && normalizar(nomeDaFilha(c.filhaId)) === procurado));
        if (i >= 0) {
            const c = candidatos[i];
            candidatos[i] = { filhaId: c.filhaId, bruto: { ...c.bruto, ...resto }, enviados: [...new Set([...c.enviados, ...Object.keys(resto)])] };
            return;
        }
        const [casado] = casarHabilidadesDaEdicao(ficha, poder, [b], avisos);
        if (casado) candidatos.push(casado);
    });
    const pares = [];
    const nomes = new Set();
    const filhasUsadas = new Set();
    candidatos.forEach(({ filhaId, bruto, enviados }) => {
        const [hab] = normalizarHabilidadesInternas([bruto], avisos);
        if (!hab) return;
        const chave = normalizar(hab.nome);
        if (nomes.has(chave)) { avisos.push(`Habilidade "${hab.nome}" repetida na edição: ficou só a primeira.`); return; }
        if (filhaId !== null && filhaId !== undefined && filhasUsadas.has(String(filhaId))) { avisos.push(`"${hab.nome}" apontava para uma habilidade que já está sendo ajustada nesta edição: ficou só o primeiro ajuste.`); return; }
        nomes.add(chave);
        if (filhaId !== null && filhaId !== undefined) filhasUsadas.add(String(filhaId));
        pares.push({ filhaId, hab, enviados });
    });
    const removerNomes = (Array.isArray(remover) ? remover : (remover ? [remover] : []))
        .map(n => String(n ?? '').trim().slice(0, 60)).filter(Boolean).slice(0, MAX_FILHAS_POR_EDICAO);
    const plano = planejarFilhas(ficha, poder, pares, removerNomes, avisos);
    return { habilidades: pares, removerHabilidades: removerNomes, filhas: plano };
}

async function executarEdicao(tipo, a, estado, registrarProposta, { alvo, fichaAlvo, nomesConhecidos }, { paresAnteriores = [], avisosAjuste = [], ajuste = false } = {}) {
    const campo = CAMPO_FICHA_POR_TIPO[tipo];
    if (!campo || !fichaAlvo) return { erro: 'Só dá para editar poderes, Técnicas, itens, Combos e Follow Ups de uma ficha.' };
    const existente = acharItemParaEditar(fichaAlvo, campo, a.editar);
    // 🧩 Habilidades de dentro do Poder (core/edicaoFilhas.js): saem do resto da edição e viram um plano à parte.
    const brutasFilhas = a.habilidades;
    const removerFilhas = a.removerHabilidades;
    if (a.habilidades !== undefined || a.removerHabilidades !== undefined) { a = { ...a }; delete a.habilidades; delete a.removerHabilidades; }
    if (!existente) return { erro: `Não achei "${a.editar}" (${ROTULO_TIPO[tipo]}) na ficha de ${alvo} nem nos cartões abertos desta conversa, ou há mais de um com esse nome. Use ver_item_da_ficha ou o nome exato (ou o id do cartão).` };
    // Habilidades antigas ainda dentro do Poder (antes da migração) não entram na comparação: cada normalização daria ids novos.
    const base = existente.habilidades !== undefined ? { ...existente, habilidades: undefined } : existente;
    const { dados, enviados } = dadosParaEditar(base, a);
    const opcoesNorm = { nomesConhecidos, contadores: ((fichaAlvo && fichaAlvo.contadores) || []).map(c => ({ id: c.id, nome: c.nome })) };
    const { objeto, avisos, valido } = normalizarProposta(tipo, dados, opcoesNorm);
    if (!valido) return { erro: 'A edição deixaria o item incompleto.', avisos };
    // O mesmo item normalizado sem o que ela mandou: o que difere entre os dois é o que ela mudou (core/edicaoSexta.js).
    const semEnvio = normalizarProposta(tipo, dadosParaEditar(base, {}).dados, opcoesNorm).objeto;
    const edicao = montarEdicao(existente, objeto, enviados, semEnvio);
    const partesFilhas = tipo === 'poder' ? prepararFilhasDaEdicao(fichaAlvo, existente, brutasFilhas, removerFilhas, avisos, paresAnteriores) : null;
    if (tipo !== 'poder' && (brutasFilhas !== undefined || removerFilhas !== undefined)) avisos.push('Habilidades de dentro só existem em Poderes; foram ignoradas.');
    avisosAjuste.forEach(x => avisos.push(x));
    if (edicao.chaves.length === 0 && !(partesFilhas && temMudancaNasFilhas(partesFilhas.filhas))) {
        // Ajuste que tiraria a última mudança do cartão: o cartão aberto continua com a versão anterior (aplicável).
        const erro = ajuste
            ? `Com esse ajuste a edição de "${existente.nome}" não mudaria mais nada, mas o cartão aberto ainda traz a versão anterior: diga para descartá-lo (botão Descartar) em vez de aplicar.`
            : `Nada mudaria em "${existente.nome}": mande só os campos que mudam, com os valores novos.`;
        return { erro, ...(avisos.length ? { avisos } : {}) };
    }
    // O custo que já está na ficha não muda numa edição que não mexe nele: o aviso do teto de 100% não vale aqui.
    if (!edicao.chaves.includes('custoValor')) {
        for (let i = avisos.length - 1; i >= 0; i--) if (/passa de 100%/.test(avisos[i])) avisos.splice(i, 1);
    }
    const supremo = !!(fichaAlvo && fichaAlvo.ehSupremo);
    if (supremo && partesFilhas && temMudancaNasFilhas(partesFilhas.filhas)) {
        return { erro: 'No Grimório Supremo as habilidades de dentro de um Poder não entram: edite só o próprio modelo (sem habilidades/removerHabilidades).' };
    }
    const avisosEquilibrio = supremo ? [] : avaliarEquilibrio(tipo, edicao.final, fichaAlvo);
    const registro = await registrarProposta({
        tipo, objeto: edicao.final, alvo, avisos: [...avisos, ...avisosEquilibrio], quantidade: 1,
        substitui: a.substitui ? String(a.substitui) : null,
        ...(supremo ? { destino: 'supremo' } : {}),
        edicao: {
            id: existente.id, campo, nome: existente.nome || '', chaves: edicao.chaves, antes: edicao.antes, depois: edicao.depois,
            ...(partesFilhas && temMudancaNasFilhas(partesFilhas.filhas) ? partesFilhas : {}),
        },
    });
    const id = typeof registro === 'object' && registro ? registro.id : registro;
    return {
        ok: true, proposta: id, tipo: ROTULO_TIPO[tipo], alvo, edicao: existente.nome, mudancas: linhasDaEdicao({ ...edicao, ...(partesFilhas || {}) }),
        ajustes: avisos, equilibrio: avisosEquilibrio,
        instrucao: estado.isMestre
            ? 'Diga em poucas palavras o que vai mudar: o cartão mostra o antes → depois, com o botão para aplicar. Nada foi gravado ainda.'
            : 'Diga em poucas palavras o que vai mudar: o cartão mostra o antes → depois e o jogador pode enviar para o Mestre aprovar. Nada foi gravado ainda.',
    };
}

// Cartões desta conversa (do mais antigo ao mais novo); sem a função, nenhum.
function lerCartoes(cartoesDaConversa) {
    try { return typeof cartoesDaConversa === 'function' ? (cartoesDaConversa() || []) : []; } catch (e) { return []; }
}

// ✏️ `editar` apontando para um cartão aberto (o rascunho que ela escreveu): só o que ela mandou muda, por cima da
// versão atual do cartão, e o resultado vira a versão seguinte do MESMO cartão (substitui = id dele).
async function executarAjusteDeCartao(tipo, a, estado, registrarProposta, contexto, cartao) {
    const { alvo, fichaAlvo, nomesConhecidos } = contexto;
    // Cartão que já é uma edição de algo da ficha: as mudanças dele + as novas, sempre contra o item REAL da ficha.
    if (cartao.edicao && cartao.edicao.id !== undefined) {
        const campo = CAMPO_FICHA_POR_TIPO[tipo];
        // Só pelo id: se o item sumiu, nunca cai num outro de nome parecido.
        const original = campo && fichaAlvo ? lista(fichaAlvo[campo]).find(i => i && typeof i === 'object' && String(i.id) === String(cartao.edicao.id)) : null;
        if (!original) return { erro: `O item que o cartão "${cartao.objeto?.nome || ''}" edita não está mais na ficha de ${alvo}.` };
        // dadosParaEditar ignora os argumentos de controle (alvo, editar, substitui) do que ela mandou.
        // 🧩 As habilidades de dentro que o cartão já mexia continuam (são a base do ajuste); o que ela pedir para tirar agora
        // sai do cartão: uma nova some; uma da ficha passa a ser tirada.
        const novas = Array.isArray(a.habilidades) ? a.habilidades.filter(h => h && typeof h === 'object') : [];
        const removerAgora = (Array.isArray(a.removerHabilidades) ? a.removerHabilidades : []).map(n => String(n ?? '').trim()).filter(Boolean);
        const tirar = new Set(removerAgora.map(normalizar));
        const filhasAtuais = filhasDoPoder(fichaAlvo, original.id);
        const nomeNaFicha = (id) => { const f = id !== null && id !== undefined ? filhasAtuais.find(x => String(x.id) === String(id)) : null; return f ? f.nome : ''; };
        const previos = (Array.isArray(cartao.edicao.habilidades) ? cartao.edicao.habilidades : []).filter(p => p && p.hab && p.hab.nome);
        const paresAnteriores = previos.filter(p => !tirar.has(normalizar(p.hab.nome))
            && !(p.filhaId !== null && p.filhaId !== undefined && (tirar.has(normalizar(nomeNaFicha(p.filhaId))) || removerAgora.includes(String(p.filhaId)))));
        // Para tirar uma da ficha vale o nome dela no cartão (se o cartão a renomeou) ou na ficha.
        const avisosAjuste = [];
        const removerDaFicha = removerAgora.map((n) => {
            const doCartao = previos.find(p => p.filhaId !== null && p.filhaId !== undefined && normalizar(p.hab.nome) === normalizar(n));
            return doCartao ? nomeNaFicha(doCartao.filhaId) || n : n;
        }).filter((n) => {
            if (filhasAtuais.some(f => normalizar(f.nome) === normalizar(n) || String(f.id) === n)) return true;
            // Uma nova que só existia no cartão já saiu acima; o resto não existe em lugar nenhum: avisa.
            if (tipo === 'poder' && !previos.some(p => normalizar(p.hab.nome) === normalizar(n))) avisosAjuste.push(`Não achei a habilidade "${n}" dentro de "${original.nome}" nem no cartão para tirar.`);
            return false;
        });
        // Uma que o cartão tirava e que ela manda de novo volta a valer.
        const removerAntes = (Array.isArray(cartao.edicao.removerHabilidades) ? cartao.edicao.removerHabilidades : [])
            .filter(n => !novas.some(h => normalizar(h.nome) === normalizar(n) || normalizar(h.nomeAtual) === normalizar(n)));
        const removerTudo = [...new Set([...removerAntes, ...removerDaFicha])];
        return executarEdicao(tipo, {
            ...escolherChaves(cartao.objeto, cartao.edicao.chaves), ...a,
            ...(novas.length || a.habilidades !== undefined ? { habilidades: novas } : {}),
            ...(tipo === 'poder' ? { removerHabilidades: removerTudo } : {}),
            editar: String(original.id), substitui: cartao.id,
        }, estado, registrarProposta, contexto, { paresAnteriores, avisosAjuste, ajuste: true });
    }
    const opcoesNorm = { nomesConhecidos, contadores: ((fichaAlvo && fichaAlvo.contadores) || []).map(c => ({ id: c.id, nome: c.nome })) };
    const base = cartao.objeto || {};
    const { dados, enviados } = dadosParaEditar(base, a);
    const { objeto, avisos, valido } = normalizarProposta(tipo, dados, opcoesNorm);
    if (!valido) return { erro: 'O ajuste deixaria o cartão incompleto.', avisos };
    const semEnvio = normalizarProposta(tipo, dadosParaEditar(base, {}).dados, opcoesNorm).objeto;
    const ajuste = montarEdicao(base, objeto, enviados, semEnvio);
    if (ajuste.chaves.length === 0) return { erro: `Nada mudaria no cartão "${base.nome || ''}": mande só os campos que mudam, com os valores novos.` };
    // 🗂️ O elemento mudou num poder que estava na pasta automática: a pasta acompanha o elemento novo.
    if (tipo === 'poder' && ajuste.final && !enviados.includes('pasta') && base.pasta === pastaDoElemento(base)) {
        ajuste.final = { ...ajuste.final, pasta: pastaDoElemento(ajuste.final) };
    }
    const supremo = !!(fichaAlvo && fichaAlvo.ehSupremo);
    const avisosEquilibrio = supremo ? [] : avaliarEquilibrio(tipo, ajuste.final, fichaAlvo);
    const registro = await registrarProposta({
        tipo, objeto: ajuste.final, alvo, avisos: [...avisos, ...avisosEquilibrio], quantidade: cartao.quantidade || 1, substitui: cartao.id,
        ...(supremo ? { destino: 'supremo' } : {}),
    });
    const id = typeof registro === 'object' && registro ? registro.id : registro;
    const versao = typeof registro === 'object' && registro ? registro.versao : undefined;
    return {
        ok: true, proposta: id, tipo: ROTULO_TIPO[tipo], alvo, resumo: resumirProposta(tipo, ajuste.final),
        ...(versao ? { versao } : {}), mudou: linhasDaEdicao(ajuste),
        ajustes: avisos, equilibrio: avisosEquilibrio,
        instrucao: 'Diga em uma frase o que mudou: o MESMO cartão virou a versão seguinte (o rascunho na ficha se reescreve). Nada foi gravado ainda.',
    };
}

function verItemDaFicha(a, estado, cartoesDaConversa) {
    const campo = CAMPO_POR_TIPO_VER[a.tipo];
    if (!campo) return { erro: 'Tipo inválido: habilidade, magia, item, combo ou follow_up.' };
    const achado = resolverPersonagem(estado, a.nome);
    if (!achado) return { erro: `Não encontrei o personagem "${a.nome || 'de quem pergunta'}".` };
    if (!podeVerDetalhes(estado, achado.nome)) return { erro: 'Jogadores só veem os itens da própria ficha.' };
    // O rascunho que ela escreveu nesta conversa vem antes da ficha: é dele que estão falando.
    const doCartao = acharCartaoParaEditar(lerCartoes(cartoesDaConversa), { tipo: TIPO_PROPOSTA_POR_TIPO_VER[a.tipo], alvo: achado.nome, referencia: a.item });
    if (doCartao) {
        const c = doCartao.cartao || doCartao.enviado;
        return {
            personagem: achado.nome, cartao: c.id,
            situacao: doCartao.cartao
                ? 'Cartão aberto nesta conversa (ainda não está na ficha). Para mudar, use a propor_* com editar = este nome ou o id do cartão, mandando só o que muda: vira a versão seguinte do mesmo cartão.'
                : 'Cartão já enviado ao Mestre, esperando aprovação: ainda não dá para editar.',
            item: clonar(itemParaVer(c.objeto)),
        };
    }
    const item = acharItemParaEditar(achado.ficha, campo, a.item);
    if (!item) {
        const nomes = lista(achado.ficha[campo]).map(i => i && i.nome).filter(Boolean).slice(0, 40);
        return { erro: `Não achei "${a.item}" (ou há mais de um com esse nome).`, existentes: nomes };
    }
    // 🧩 Poder: as habilidades de dentro dele (itens próprios que nascem dele), para ela editar pelo nome.
    const filhas = campo === 'poderes' ? filhasDoPoder(achado.ficha, item.id) : [];
    return {
        personagem: achado.nome, item: clonar(itemParaVer(item)),
        ...(filhas.length ? { habilidadesDeDentro: filhas.map(f => clonar(habilidadeDaFilha(f, item.id))) } : {}),
    };
}

// Jogadores de verdade (fichas de NPC criadas pela Árvore ficam de fora).
function poderDoGrupo(estado) {
    if (!estado.isMestre) return { erro: 'Só o Mestre pode consultar o grupo inteiro.' };
    try {
        const fichas = [];
        if (estado.minhaFicha && estado.meuNome) fichas.push([estado.meuNome, estado.minhaFicha]);
        Object.entries(estado.personagens || {}).forEach(([n, f]) => {
            if (f && typeof f === 'object' && normalizar(n) !== normalizar(estado.meuNome)) fichas.push([n, f]);
        });
        const jogadores = fichas
            .filter(([, f]) => !f.isNPC && normalizar(f.bio?.mesa) !== 'npc')
            .map(([nome, f]) => {
                const vida = resumoVital(f, 'vida');
                return { nome, poderCalculado: poderDe(f, estado), vidaMaxima: vida ? vida.maximo : 0, vidaPorcentagem: vida ? vida.porcentagem : null, fadigaPorcentagem: arred(calcularFadigaAtual(f)) };
            });
        const media = (campo) => (jogadores.length ? Math.round(jogadores.reduce((s, j) => s + (Number(j[campo]) || 0), 0) / jogadores.length) : 0);
        return {
            jogadores,
            medias: { poderCalculado: media('poderCalculado'), vidaMaxima: media('vidaMaxima') },
            dica: 'Um inimigo equilibrado costuma ter Vida parecida com a média do grupo; chefes, 2 a 4 vezes.',
        };
    } catch (err) {
        return { erro: `Falha ao consultar o grupo (${err?.message || 'erro desconhecido'}).` };
    }
}

// ---------- execução ----------
// `estado`: { meuNome, isMestre, minhaFicha, personagens, resumoTurnoMapa, cenario,
//             feedCombate, divisorPoderMesa, capitulosPresente, capitulosFuturo, podeVerFuturo }
// (podeVerFuturo: Mestre, ou jogador com Registros só dele, não compartilhados pela mesa)
// `carregarArvore`: função async opcional que devolve a Árvore da mesa ({ familia: [membros] }).
// `carregarTranscricoes(desdeMs)`: async, devolve [{ timestamp, autor, texto, tipo }].
// `memorizar({ texto, soMestre })`: async, grava um fato na memória da mesa (só chamada pro Mestre).
// `registrarProposta({ tipo, objeto, alvo, avisos, quantidade })`: guarda uma proposta de criação
//   (vira cartão de confirmação no chat) e devolve o id dela. Nada é gravado na ficha aqui.
export async function executarFerramenta(nomeFerramenta, args, estado, { carregarArvore, carregarTranscricoes, memorizar, registrarProposta, cartoesDaConversa, carregarFichaReferencia, registrarMecanica, mandarRecado, carregarRegistro } = {}) {
    const a = args || {};
    // 📚 Grimório Supremo como alvo (core/supremoSexta.js): só o Mestre; os modelos são lidos na hora (carregarRegistro).
    const ehCriacaoOuVer = !!(TIPO_POR_FERRAMENTA[nomeFerramenta] || FERRAMENTA_DO_LOTE[nomeFerramenta] || nomeFerramenta === 'ver_item_da_ficha');
    // Em ver_item_da_ficha o personagem vem em `nome`; nas propor_* `nome` é o nome da criação (um poder pode se chamar "Supremo").
    const pedeSupremo = ehCriacaoOuVer && (ehAlvoSupremo(a.alvo) || (nomeFerramenta === 'ver_item_da_ficha' && ehAlvoSupremo(a.nome))
        || (Array.isArray(a.itens) && a.itens.some(i => i && ehAlvoSupremo(i.alvo))));
    if (pedeSupremo) {
        if (!estado.isMestre) return { erro: ERRO_SO_MESTRE_SUPREMO };
        if (typeof carregarRegistro !== 'function') return { erro: 'O Grimório Supremo não está disponível nesta conversa.' };
        try {
            const registro = await carregarRegistro();
            estado = { ...estado, supremoFicha: fichaDoSupremo(registro && registro.modelos) };
        } catch (err) {
            return { erro: 'Não consegui ler o Grimório Supremo agora (sem conexão?).' };
        }
    }
    if (TIPO_POR_FERRAMENTA[nomeFerramenta]) return executarProposta(TIPO_POR_FERRAMENTA[nomeFerramenta], a, estado, registrarProposta, cartoesDaConversa);
    if (FERRAMENTA_DO_LOTE[nomeFerramenta]) return executarLote(TIPO_POR_FERRAMENTA[FERRAMENTA_DO_LOTE[nomeFerramenta]], a, estado, registrarProposta, cartoesDaConversa);
    if (nomeFerramenta === 'poder_do_grupo') return poderDoGrupo(estado);
    if (nomeFerramenta === 'ver_item_da_ficha') { try { return verItemDaFicha(a, estado, cartoesDaConversa); } catch (err) { return { erro: `Falha ao ler o item (${err?.message || 'erro desconhecido'}).` }; } }
    try {
        switch (nomeFerramenta) {
            case 'listar_personagens': {
                const jogadores = [];
                if (estado.minhaFicha && estado.meuNome) jogadores.push(estado.meuNome);
                Object.keys(estado.personagens || {}).forEach((n) => { if (normalizar(n) !== normalizar(estado.meuNome)) jogadores.push(n); });
                return { voceE: estado.meuNome, papel: estado.isMestre ? 'Mestre' : 'Jogador', jogadores };
            }
            case 'consultar_ficha': {
                const achado = resolverPersonagem(estado, a.nome);
                if (!achado) {
                    return { erro: `Não encontrei o personagem "${a.nome || 'de quem pergunta'}". Use listar_personagens para ver os nomes.` };
                }
                return podeVerDetalhes(estado, achado.nome)
                    ? resumoFichaDetalhado(achado.nome, achado.ficha, estado)
                    : resumoFichaPublico(achado.nome, achado.ficha, estado);
            }
            case 'estado_combate': {
                const ordem = lista(estado.resumoTurnoMapa?.ordem);
                const cenario = estado.cenario || {};
                const cena = cenario.lista?.[cenario.ativa]?.nome || cenario.ativa || 'desconhecida';
                if (ordem.length === 0) return { cena, emCombate: false, mensagem: 'Nenhum combate em andamento na cena exibida do Mapa.' };
                const idx = ((Math.floor(num(estado.resumoTurnoMapa?.turnoAtualIndex)) % ordem.length) + ordem.length) % ordem.length;
                return {
                    cena, emCombate: true,
                    vezDe: ordem[idx]?.nome,
                    proximo: ordem[(idx + 1) % ordem.length]?.nome,
                    ordemDeTurno: ordem.map((e, i) => ({ posicao: i + 1, nome: e.nome, iniciativa: e.iniciativa })),
                };
            }
            case 'feed_recente': {
                const qtd = Math.min(LIMITE_FEED, Math.max(1, Math.floor(num(a.quantidade)) || 15));
                const eventos = lista(estado.feedCombate).slice(-qtd).map(ev => resumirEventoFeed(ev, !!estado.isMestre)).filter(Boolean);
                return { eventos, total: eventos.length };
            }
            case 'buscar_lore': {
                const termo = String(a.termo || '').trim();
                if (!termo) return { erro: 'Informe um termo para buscar.' };
                let trechos = trechosComTermo(estado.capitulosPresente, termo, 'Presente');
                if (estado.podeVerFuturo) trechos = trechos.concat(trechosComTermo(estado.capitulosFuturo, termo, 'Futuro'));
                let texto = '';
                const usados = [];
                for (const t of trechos) {
                    if (texto.length + t.length > LIMITE_TEXTO_LORE) break;
                    texto += `${t}\n`; usados.push(t);
                }
                return usados.length ? { termo, trechos: usados, totalEncontrado: trechos.length } : { termo, trechos: [], mensagem: 'Nada encontrado nos Registros.' };
            }
            case 'ler_ficha_referencia': {
                if (typeof carregarFichaReferencia !== 'function') return { erro: 'Ficha de referência indisponível.' };
                const achado = resolverPersonagem(estado, a.alvo);
                const pedido = String(a.alvo || '').trim();
                const nome = achado ? achado.nome : (!pedido || normalizar(pedido) === normalizar(estado.meuNome) ? estado.meuNome : pedido);
                if (!podeVerDetalhes(estado, nome)) return { erro: 'Jogadores só podem ler a própria ficha de referência.' };
                const registro = await carregarFichaReferencia(nome);
                if (!registro || !registro.texto) return { erro: `${nome} não tem ficha de referência guardada. Ela é guardada em ⚙️ Config → 📄 Ficha de referência, ou pelo botão 📄 de um anexo no chat.` };
                return { alvo: nome, ...lerReferencia(registro.texto, a.secao, a.pagina, { abas: registro.abas }) };
            }
            case 'buscar_arvore': {
                if (typeof carregarArvore !== 'function') return { erro: 'Árvore Genealógica indisponível.' };
                const arvore = (await carregarArvore()) || {};
                const familias = Object.keys(arvore);
                const termo = normalizar(a.termo);
                if (!termo) return { familias };
                const membros = [];
                familias.forEach((fam) => lista(arvore[fam]).forEach((m) => {
                    const campos = [m.nome, m.papel, m.classe, m.elemento, m.afiliacao, m.parceiros, fam].map(normalizar).join(' ');
                    if (campos.includes(termo)) {
                        membros.push({ familia: fam, nome: m.nome, papel: m.papel, classe: m.classe, elemento: m.elemento, status: m.status, parceiros: m.parceiros, afiliacao: m.afiliacao, lore: String(m.lore || '').substring(0, 500) });
                    }
                }));
                return membros.length ? { termo: a.termo, encontrados: membros.slice(0, 20) } : { termo: a.termo, encontrados: [], familias };
            }
            case 'transcricoes_recentes': {
                if (typeof carregarTranscricoes !== 'function') return { erro: 'Transcrições indisponíveis.' };
                const horas = Math.min(48, Math.max(0.5, num(a.horas) || 6));
                const desde = Date.now() - horas * 3600000;
                const termo = normalizar(a.termo);
                const falas = lista(await carregarTranscricoes(desde))
                    .filter(t => t && t.texto && num(t.timestamp) >= desde)
                    .filter(t => !termo || normalizar(`${t.autor} ${t.texto}`).includes(termo))
                    .sort((x, y) => num(x.timestamp) - num(y.timestamp))
                    .slice(-80)
                    .map(t => `${t.autor || '?'}${t.tipo === 'npc' ? ' (NPC)' : ''}: "${String(t.texto).trim().substring(0, 300)}"`);
                return falas.length ? { horas, falas } : { horas, falas: [], mensagem: 'Nenhuma fala transcrita nesse período.' };
            }
            case 'registrar_mecanica_faltando': {
                if (typeof registrarMecanica !== 'function') return { erro: 'Mecânicas pedidas indisponíveis.' };
                const pedido = normalizarPedidoMecanica({ ...a, autor: estado.meuNome });
                if (!pedido) return { erro: 'Mande pelo menos titulo e comoFunciona.' };
                const r = await registrarMecanica(pedido);
                if (!r || r.erro) return { erro: (r && r.erro) || 'Não consegui registrar o pedido.' };
                return {
                    ok: true, titulo: pedido.titulo, ...(r.jaExistia ? { jaExistia: true } : {}),
                    instrucao: r.jaExistia
                        ? 'Esse pedido já estava na lista: diga que a mecânica já foi pedida antes.'
                        : 'Diga em uma frase que a mecânica ainda não existe no app e foi registrada em ⚙️ Config → 📝 Mecânicas pedidas, com um prompt pronto para os programadores. No cartão da técnica, deixe o efeito em notasIA (ou na descrição) até a mecânica existir.',
                };
            }
            case 'memorizar_fato': {
                if (!estado.isMestre) return { erro: 'Só o Mestre pode gravar fatos na memória da mesa.' };
                if (typeof memorizar !== 'function') return { erro: 'Memória indisponível.' };
                const inteiro = String(a.texto || '').trim();
                const texto = inteiro.substring(0, MAX_FATO_MEMORIA);
                if (!texto) return { erro: 'Nada para memorizar.' };
                const gravou = await memorizar({ texto, soMestre: !!a.soMestre });
                if (gravou === false) return { erro: 'O Mestre não confirmou: nada foi memorizado.' };
                return {
                    ok: true, memorizado: texto, soMestre: !!a.soMestre,
                    ...(inteiro.length > MAX_FATO_MEMORIA ? { aviso: `Só os primeiros ${MAX_FATO_MEMORIA} caracteres foram guardados (a memória é para fatos curtos). Diga isso; uma ficha inteira vai em ⚙️ Config → 📄 Ficha de referência.` } : {}),
                };
            }
            case 'mandar_recado': {
                if (typeof mandarRecado !== 'function') return { erro: 'Recados indisponíveis.' };
                const corpo = String(a.texto || '').trim();
                if (!corpo) return { erro: 'Recado sem texto.' };
                const achado = resolverPersonagem(estado, a.para);
                if (!achado || !String(a.para || '').trim()) return { erro: `Não encontrei "${a.para || ''}" na mesa. Use listar_personagens para ver os nomes.` };
                if (normalizar(achado.nome) === normalizar(estado.meuNome)) return { erro: 'O recado é para outra pessoa, não para quem pediu.' };
                if (achado.ficha && (ehNpc(achado.ficha) || achado.ficha.invocacao)) return { erro: `${achado.nome} é um NPC: recado só vai para jogadores.` };
                const r = await mandarRecado({ para: achado.nome, texto: corpo });
                if (!r || r.erro) return { erro: (r && r.erro) || 'Não consegui entregar o recado.' };
                return {
                    ok: true, para: achado.nome, ...(corpo.length > LIMITE_RECADO ? { aviso: `Só os primeiros ${LIMITE_RECADO} caracteres foram entregues.` } : {}),
                    instrucao: 'Confirme em uma frase que o recado foi entregue (aparece no chat da pessoa e como notificação, se ela tiver ligado).',
                };
            }
            case 'consultar_regras':
                return consultarRegrasDaMesa(a.tema);
            case 'simular_prestigio': {
                const cat = normalizar(a.categoria);
                if (!VITAIS.includes(cat)) return { erro: 'A simulação funciona para vida, mana, aura, chakra ou corpo. Status usa o pool de pontos da Ficha.' };
                const pontos = Math.floor(num(a.pontos));
                if (pontos === 0) return { erro: 'Informe quantos pontos simular.' };
                const achado = resolverPersonagem(estado, a.nome);
                if (!achado) return { erro: `Não encontrei o personagem "${a.nome || 'de quem pergunta'}".` };
                if (!podeVerDetalhes(estado, achado.nome)) return { erro: 'Jogadores só podem simular o próprio personagem.' };
                const copia = clonar(achado.ficha);
                const antes = prestigioDaCategoria(copia, cat);
                const depois = Math.max(0, antes + pontos);
                if (!copia[cat]) copia[cat] = {};
                copia[cat].base = calcularBaseDoPrestigio(cat, depois, copia.divisores?.[cat]);
                const poderAntes = poderDe(achado.ficha, estado);
                const poderDepois = poderDe(copia, estado);
                const avisos = [];
                if (depois > PRESTIGIO_PARA_ASCENDER) avisos.push(`Jogadores não passam de ${PRESTIGIO_PARA_ASCENDER} por categoria; acima disso, só o Mestre.`);
                if (pontos > getPontosPrestigioDisponiveis(achado.ficha)) avisos.push(`O personagem só tem ${getPontosPrestigioDisponiveis(achado.ficha)} ponto(s) disponível(is) agora.`);
                return { nome: achado.nome, categoria: cat, prestigioAntes: antes, prestigioDepois: depois, poderAntes, poderDepois, ganhoDePoder: poderDepois - poderAntes, avisos };
            }
            case 'projetar_fadiga': {
                const achado = resolverPersonagem(estado, a.nome);
                if (!achado) return { erro: `Não encontrei o personagem "${a.nome || 'de quem pergunta'}".` };
                if (!podeVerDetalhes(estado, achado.nome)) return { erro: 'Jogadores só podem projetar a Fadiga do próprio personagem.' };
                const copia = clonar(achado.ficha);
                if (a.supressao !== undefined && a.supressao !== null && a.supressao !== '') copia.supressaoPoder = Math.min(100, Math.max(1, num(a.supressao)));
                if (!copia.combate) copia.combate = {};
                const turnos = Math.min(LIMITE_TURNOS_PROJECAO, Math.max(1, Math.floor(num(a.turnos)) || 10));
                const alvo = a.fadigaAlvo !== undefined && a.fadigaAlvo !== null && a.fadigaAlvo !== '' ? num(a.fadigaAlvo) : null;
                const porTurno = [];
                let turnosAteAlvo = alvo !== null && calcularFadigaAtual(copia) >= alvo ? 0 : null;
                const limite = alvo !== null ? LIMITE_TURNOS_PROJECAO : turnos;
                for (let t = 1; t <= limite; t++) {
                    const ganho = calcularGanhoFadigaDinamico(copia, { incluirEsforcoPoder: true });
                    copia.combate.fadigaExtra = Math.min(100, Math.max(0, num(copia.combate.fadigaExtra) + ganho));
                    const f = calcularFadigaAtual(copia);
                    if (t <= turnos) porTurno.push({ turno: t, ganho: arred(ganho, 2), fadiga: arred(f, 2) });
                    if (alvo !== null && turnosAteAlvo === null && f >= alvo) turnosAteAlvo = t;
                    if (t >= turnos && (alvo === null || turnosAteAlvo !== null)) break;
                }
                return {
                    nome: achado.nome,
                    supressao: arred(num(copia.supressaoPoder === undefined ? 100 : copia.supressaoPoder)),
                    fadigaInicial: arred(calcularFadigaAtual(achado.ficha), 2),
                    porTurno,
                    poderAposProjecao: poderDe(copia, estado),
                    ...(alvo !== null ? { fadigaAlvo: alvo, turnosAteAlvo: turnosAteAlvo === null ? `mais de ${LIMITE_TURNOS_PROJECAO}` : turnosAteAlvo } : {}),
                    observacao: 'Supõe Vida/Energias e Formas como estão agora. Não conta a Regeneração de turno (que reduz a Fadiga de quem regenera) nem danos futuros, então o valor real tende a ser igual ou menor.',
                };
            }
            default:
                return { erro: `Ferramenta desconhecida: ${nomeFerramenta}` };
        }
    } catch (err) {
        return { erro: `Falha ao consultar os dados (${err?.message || 'erro desconhecido'}).` };
    }
}

// Contexto inicial (vai na instrução de sistema): quem fala, papel, e a ficha dele já calculada.
export function montarContextoInicial(estado) {
    const papel = estado.isMestre ? 'Mestre (vê tudo da mesa)' : 'Jogador (vê a própria ficha completa e só o público dos outros)';
    const linhas = [`Quem fala: ${estado.meuNome || 'Desconhecido'}`, `Papel: ${papel}`];
    if (estado.minhaFicha) {
        linhas.push(`Ficha de quem fala (calculada pelo motor): ${JSON.stringify(resumoFichaDetalhado(estado.meuNome, estado.minhaFicha, estado))}`);
    }
    return linhas.join('\n');
}
