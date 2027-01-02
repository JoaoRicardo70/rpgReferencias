// ==========================================
// SEXTA-FEIRA — CRIAÇÃO COM CONFIRMAÇÃO (lógica pura).
//
// A Sexta-Feira nunca grava nada sozinha: ela chama uma ferramenta propor_* e o app monta aqui um
// objeto no MESMO formato que as telas do app criam (Grimório de Poderes, Técnicas Elementais,
// Arsenal, Mapa), com valores inválidos corrigidos e avisos de equilíbrio. A proposta vira um cartão
// no chat: o Mestre aplica; o jogador manda pra aprovação do Mestre.
//
// Formatos espelhados de:
//   poder/habilidade/forma -> components/poderes/PoderesFormContext.jsx (salvarNovoPoder)
//   magia                  -> components/arsenal/ElementosFormContext.jsx (salvarNovoElem)
//   item                   -> components/arsenal/ArsenalFormContext.jsx (salvarNovoItem)
// ==========================================
import { normalizarEscopoDoCusto } from './reducaoCustoEscopo.js';
import { ATRIBUTOS_AMPLIFICAR, normalizarEscopoAmplificar } from './amplificar.js';
import { normalizarMarcas, IDS_MARCAS } from './marcas.js';
import { ATRIBUTOS_ANULAVEIS } from './anulacao.js';
import { IMUNIDADES_INVOCACAO, MAX_INVOCACOES, descreverInvocacao } from './invocacao.js';
import { comSubstitui } from './revisaoProposta.js';
import { comEditar } from './edicaoSexta.js';
import { IDS_AMEACAS_NPC, AMEACA_PADRAO, ATRIBUTOS_NPC, VITAIS_NPC, MAX_LISTA_NPC, MAX_NOME_NPC, FATOR_VITAIS_NPC, numerosDoNpc, resumirNpc } from './npcSexta.js';
import { dadosLimitadosDaTecnica, getNivelLimiteDados, textoLimitesDados } from './limiteDados.js';
import { custoPadraoDaTecnica, faixaCustoDoElemento, textoFaixa, textoFaixasCusto, maxComMargem } from './custoPadrao.js';
import { ATRIBUTOS_AGRUPADOS, PROPRIEDADE_OPTIONS, GRUPO_AMPLIFICAR, GRUPO_REACOES, GRUPO_IDENTIFICACAO, GRUPO_DOMINIO_ELEMENTAL, GRUPO_ELEMENTO_NO_CORPO, PROPRIEDADES_REACAO, GRUPO_PODER_DIRETO } from './efeitos-constants.js';
import { converterEfeitoDeCura } from './curaPercentual.js';
import { normalizarPasta } from './pastas.js';
import { normalizarTipoAcao } from './acoesTecnica.js';
import { normalizarUsos } from './usosPoder.js';
import { normalizarAoAcertar, LIMITE_AO_ACERTAR } from './aoAcertar.js';
import { lerCustosPorTurno, custoPorTurnoParaSalvar } from './custoPorTurno.js';
import { normalizarEscudoAoLigar } from './escudos.js';
import { normalizarRecargaConfig, recargaDigitadaInvalida, LIMITE_RECARGA } from './recargaPoder.js';
import { normalizarReutilizacao, descreverReutilizacao, LIMITE_REUSOS } from './reutilizacao.js';
import { normalizarAoDesligar } from './aoDesligar.js';
import { normalizarBloqueioDepois } from './bloqueioDepois.js';
import { normalizarTesteAtivar } from './testeAtivar.js';
import { normalizarGrupoExclusivo } from './grupoExclusivo.js';
import { normalizarTipoInstinto } from './nervos.js';
import { USOS_HABILIDADE, normalizarUsoHabilidade, rotuloUsoHabilidade } from './usoHabilidade.js';
import { normalizarDireto } from './usoDireto.js';
import { TIPOS_ARMA as LISTA_TIPOS_ARMA, descreverNasceDe, descreverRequisito, referenciasParaCopia } from './requisitosHabilidade.js';
import { CATEGORIA_EXPANSAO, AREA_BASE_MAX, TIPOS_EXPANSAO, ehExpansao, normalizarExpansao } from './expansaoDominio.js';
import { EMPURRAO_MAXIMO, normalizarEmpurrao, normalizarTecnica } from './empurrao.js';
import { MARCAS_SEM_DEFESA, aplicarSemDefesa, textoSemDefesa } from './semDefesa.js';
import { RAIO_DOMINIO_SIMPLES_MAX, normalizarDominioSimples } from './dominioSimples.js';
import { ALVOS_AURA, ENERGIAS_AURA, RAIO_AURA_MAX, normalizarAura } from './auraTurno.js';
import { lerGatilhosDaIA } from './gatilhosImportacao.js';
import { EFEITOS_SE_BLOQUEADO, normalizarSeBloqueado } from './bloqueioParcial.js';
import { ACOES_QUE_PERDE, FALHA_CRITICA, EVENTOS_GATILHO, ACOES_GATILHO, PERIODOS_GATILHO, NIVEIS_ACERTO, OPS_CONTADOR_ACAO, OPS_CONTADOR_EVENTO, LIMITE_GATILHOS_POR_FONTE, LIMITE_ACOES_POR_GATILHO, LIMITE_LINHAS_TABELA, LIMITE_OPCOES_ESCOLHA, descreverGatilho } from './gatilhos.js';
import { fatoresComApelidos } from './formulaDano.js';
import { ATRIBUTO_DANO_DADOS, LIMITES_DANO_DADOS, normalizarValorDanoDados, dadoDoEfeito, lerDadoDeDano, normalizarDadoPorCusto, normalizarDadosExtra, normalizarStatusFatores, resumirFormulaDeDano } from './danoDados.js';
import { normalizarQuando, normalizarQuandoMultiplicador, ehPropriedadeMultiplicador, normalizarEscopo, ATRIBUTOS_COM_QUANDO, ATRIBUTOS_COM_ESCOPO, ATRIBUTOS_COM_ESCOPO_ESTADO, ATRIBUTOS_COM_ESCOPO_DANO } from './efeitosCondicionais.js';
import { efeitoPodeValerParaAliados } from './efeitosDeAliados.js';
import { efeitoPodeValerParaInimigos } from './efeitosDeInimigos.js';
import { efeitoAceitaEscalaMovimento, normalizarEscalaMovimento, LIMITE_MAX_ESCALA_MOVIMENTO } from './movimentoNoTurno.js';
import { normalizarFiltroAliado, filtroAliadoParaTexto } from './aliadosEmCampo.js';
import { FATOR_EXIBICAO_VITAIS } from './vitals.js';
import { descreverDuracaoSpec } from './duracaoEstados.js';
import { normalizarAplicaEstados, ROTULO_ATRIBUTO, LIMITES_ESTADOS } from './estadosGolpe.js';
import { IDS_DE_TESTE, rotuloDoTeste } from './listaDeTestes.js';
import { ESTADOS, nomeDoEstado, iconeDoEstado, MAX_STACKS } from './condicoes.js';
import { normalizarReflexo, MODOS_REFLEXO, ENERGIAS_REFLEXO } from './reflexo.js';
import { normalizarSuporte, MODOS_ALVO_SUPORTE, ACOES_SUPORTE, LIMITES_SUPORTE, ENERGIAS_REGENERAVEIS_SUPORTE } from './suporte.js';
import { IDS_CATEGORIA_PODER, CATEGORIAS_PODER as CATEGORIAS_PODER_INFO, categoriaLiberadaNaFicha } from './categoriasPoder.js';
import { normalizarHabilidade, TIPOS_HABILIDADE, rotuloTipoHabilidade, ALVOS_HABILIDADE, LIMITE_HABILIDADES, LIMITE_ALVOS_HABILIDADE, LIMITE_DESCRICAO_HABILIDADE, LIMITE_EFEITO_MESA } from './habilidadesPoder.js';
import { SENTIDOS, RANK_MIN as RANK_GENJUTSU_MIN, RANK_MAX as RANK_GENJUTSU_MAX, rotuloSentido } from './ilusoes.js';
import { TIPOS_DANO } from './tiposDano.js';
import { normalizarCombo, normalizarFollowUp, resumirCombo, TIPOS_GOLPE, ACOES_GOLPE, QUANDO_FOLLOW_UP, LIMITES as LIMITES_COMBO } from './combos.js';
import { IDS_VERTENTE } from './vertentes.js';
import { aplicarRegraDeEnergia } from './energiaTecnica.js';
import { dadoPadrao, resumoDosPadroes, chaveDaRaridade } from './danoRaridade.js';
// Inclui as Reações (efeito reacao_<gatilho> + propriedade do efeito): a Sexta-Feira não pode rebaixá-las a efeito numérico comum.
export const ATRIBUTOS_EFEITO = [...ATRIBUTOS_AGRUPADOS.flatMap(g => g.options), ...GRUPO_AMPLIFICAR.options, ...GRUPO_REACOES.options, ...GRUPO_IDENTIFICACAO.options, ...GRUPO_DOMINIO_ELEMENTAL.options, ...GRUPO_ELEMENTO_NO_CORPO.options];
// ⚡ Poder Direto (multiplica o Poder Calculado do Scouter, core/poder.js > getPoderDiretoMultiplier) só vale nos efeitos de
// Poderes e Itens: nos buffs de Combo/Suporte ele não faria nada, por isso fica numa lista à parte.
export const ATRIBUTO_PODER_DIRETO = GRUPO_PODER_DIRETO.options[0];
export const ATRIBUTOS_EFEITO_PODER = [...ATRIBUTOS_EFEITO, ...GRUPO_PODER_DIRETO.options];
export const PROPRIEDADES_EFEITO = [...PROPRIEDADE_OPTIONS, ...PROPRIEDADES_REACAO];
// Ids das categorias de poder (lista única em core/categoriasPoder.js; aqui só os ids, usados nos enums e validações).
export const CATEGORIAS_PODER = IDS_CATEGORIA_PODER;
// A lista única das Vertentes (core/vertentes.js), mais o '' (Padrão).
export const VERTENTES_PODER = ['', ...IDS_VERTENTE];
export const TIPOS_MECANICA_MAGIA = ['ataque', 'saving', 'infusao', 'suporte'];
export const ATRIBUTOS_SAVING = ['forca', 'destreza', 'constituicao', 'sabedoria', 'inteligencia', 'stamina', 'carisma', 'energiaEsp'];
export const BONUS_MAGIA = ['nenhum', 'mult_dano', 'dano_bruto', 'letalidade'];
export const ENERGIAS_COMBUSTAO = ['flexivel', 'mana', 'aura', 'chakra', 'corpo', 'pontosVitais', 'pontosMortais', 'livre'];
export const ALVOS_MAGIA = ['todos', 'inimigos', 'aliados'];
export const TIPOS_ITEM = ['arma', 'armadura', 'artefato'];
export const TIPOS_ARMA = LISTA_TIPOS_ARMA.map(t => t.id); // a mesma lista do Arsenal
export const RARIDADES_ITEM = ['comum', 'rara', 'avançada', 'lendaria', 'lendaria (Longuinus)', 'espiritual', 'fantasma nobre'];
export const BONUS_ITEM = ['mult_dano', 'dano_bruto', 'letalidade', 'bonus_acerto', 'bonus_evasiva', 'bonus_resistencia', 'mult_escudo'];
export const DEFESAS_NPC = ['evasiva', 'resistencia'];

// Elementos das abas das Técnicas Elementais (components/arsenal/ElementosFormContext.jsx >
// ABAS_GRIMORIO_STATIC). Um nome fora daqui ainda é aceito, mas cai em "Pergaminhos Perdidos".
export const ELEMENTOS_CONHECIDOS = [
    'Fogo', 'Raio', 'Vento', 'Agua', 'Terra', 'Neutro',
    'Fogo Verdadeiro', 'Raio Verdadeiro', 'Agua Verdadeira', 'Vento Verdadeiro', 'Terra Verdadeira',
    'Solar', 'Energia', 'Gelo', 'Vacuo', 'Natureza',
    'Solar Verdadeiro', 'Energia Verdadeira', 'Gelo Verdadeiro', 'Vacuo Verdadeiro', 'Natureza Verdadeira',
    'Luz', 'Trevas', 'Ether', 'Celestial', 'Infernal', 'Caos', 'Criacao', 'Destruicao', 'Cosmos', 'Vida', 'Morte', 'Vazio',
    'Aura Pura', 'Projeção de Aura', 'Artes Marciais', 'Reforço Físico', 'Fusões Básicas', 'Fusões Avançadas',
    'Ki', 'Domínio Simples', 'Nen', 'Respiração', 'Técnicas de Espada', 'Zona', 'Portões Internos', 'Kaio-Ken',
];
export const VISIBILIDADES_HP = ['todos', 'mestre'];

// Ranks da Tier List (mesma ordem/ids de TODOS_RANKS em components/ia/AIFormContext.jsx).
export const IDS_RANKS = [
    'EX', 'Z+', 'Z', 'Z-', 'S+', 'S', 'S-', 'A+', 'A', 'A-', 'B+', 'B', 'B-', 'C+', 'C', 'C-', 'D+', 'D', 'D-',
    ...['E', 'F', 'G', 'H', 'I', 'J', 'K', 'L', 'M', 'N', 'O', 'P', 'Q', 'R'].flatMap(l => [`${l}+`, l, `${l}-`]),
];

// Onde cada tipo entra na ficha.
export const CAMPO_FICHA_POR_TIPO = { poder: 'poderes', magia: 'ataquesElementais', item: 'inventario', combo: 'combos', followup: 'followUps' };
export const ROTULO_TIPO = { poder: 'Habilidade/Poder/Forma', magia: 'Técnica Elemental', item: 'Item do Arsenal', tierlist: 'Tier List', combo: 'Combo', followup: 'Follow Up', npc: 'Ficha de NPC' };
// O que um jogador pode pedir pra própria ficha (o resto é só do Mestre).
export const TIPOS_PEDIDO_JOGADOR = ['poder', 'magia', 'item', 'combo', 'followup'];

// 🔔 Onde um pedido vai parar na ficha, pra notificação do Mestre e pro Grimório abrir no lugar certo.
//   secao  — bloco do Grimório do Mestre: 'poderes' | 'magias' | 'inventario'
//   pagina — aba da ficha (mesmos nomes do menu lateral)
//   local  — onde dentro da aba (sub-aba, pasta, elemento)
//   tipo   — o que é, em uma linha
//   oQue / botaoVer — textos da notificação ("pediu uma Habilidade", "Ver a Habilidade")
const CATEGORIA_PODER_TEXTO = Object.fromEntries(CATEGORIAS_PODER_INFO.map(c => [c.id, c.singular]));
const ARTIGOS_PODER = Object.fromEntries(CATEGORIAS_PODER_INFO.map(c => [c.id, c.artigo]));
const SUBABA_PODER_TEXTO = Object.fromEntries(CATEGORIAS_PODER_INFO.map(c => [c.id, c.nome]));
const TIPO_ITEM_TEXTO = { arma: 'Arma', armadura: 'Armadura', artefato: 'Artefato' };
const MECANICA_MAGIA_TEXTO = { ataque: 'Ataque', saving: 'Teste de resistência', infusao: 'Infusão', suporte: 'Suporte' };

export function descreverDestinoPedido(tipo, objeto) {
    const o = objeto || {};
    if (tipo === 'poder') {
        const categoria = IDS_CATEGORIA_PODER.includes(o.categoria) ? o.categoria : 'habilidade';
        const pasta = String(o.pasta || '').trim();
        const vertente = String(o.vertente || '').trim();
        return {
            secao: 'poderes',
            pagina: 'Poderes Clássicos',
            local: `${SUBABA_PODER_TEXTO[categoria]}${pasta ? ` › pasta "${pasta}"` : ''}`,
            tipo: [CATEGORIA_PODER_TEXTO[categoria], vertente && `${vertente}${o.elemento ? ` (${o.elemento})` : ''}`].filter(Boolean).join(' · '),
            oQue: `${ARTIGOS_PODER[categoria][0]} ${CATEGORIA_PODER_TEXTO[categoria]}`,
            botaoVer: `Ver ${ARTIGOS_PODER[categoria][1]} ${CATEGORIA_PODER_TEXTO[categoria]}`,
        };
    }
    if (tipo === 'magia') {
        const elemento = String(o.elemento || '').trim() || 'Neutro';
        return {
            secao: 'magias',
            pagina: 'Elementos',
            local: `Pergaminhos de ${elemento}`,
            tipo: `Técnica Elemental · ${MECANICA_MAGIA_TEXTO[o.tipoMecanica] || o.tipoMecanica || 'Ataque'}`,
            oQue: 'uma Técnica Elemental',
            botaoVer: 'Ver a Técnica',
        };
    }
    if (tipo === 'item') {
        return {
            secao: 'inventario',
            pagina: 'Inventário',
            local: 'Mochila (não equipado)',
            tipo: [TIPO_ITEM_TEXTO[o.tipo] || 'Item', o.armaTipo, o.raridade].filter(Boolean).join(' · '),
            oQue: 'um Item',
            botaoVer: 'Ver o Item',
        };
    }
    if (tipo === 'combo' || tipo === 'followup') {
        const combo = tipo === 'combo';
        return { secao: 'combos', pagina: 'Ficha Definitiva', local: `Combate › Combos › ${combo ? 'Meus Combos' : 'Follow Ups'}`, tipo: combo ? 'Combo' : 'Follow Up', oQue: combo ? 'um Combo' : 'um Follow Up', botaoVer: combo ? 'Ver o Combo' : 'Ver o Follow Up' };
    }
    return { secao: '', pagina: '', local: '', tipo: ROTULO_TIPO[tipo] || String(tipo || ''), oQue: 'uma criação', botaoVer: 'Ver o pedido' };
}

// Pedidos da fila prontos pra MOSTRAR, do mais novo pro mais antigo: [id, pedido][]. Qualquer um da
// mesa consegue escrever na fila, então cada pedido sai normalizado (mesmo formato das telas, textos
// como texto, avisos como lista): um pedido malformado nunca quebra a tela do Mestre. Gravar continua
// passando pela validação própria (hooks/usePedidosCriacao.js), que relê o pedido do banco.
export function ordenarPedidosPendentes(pendentes) {
    if (!pendentes || typeof pendentes !== 'object') return [];
    const lista = [];
    Object.entries(pendentes).forEach(([id, p]) => {
        if (!p || typeof p !== 'object' || !p.objeto || typeof p.objeto !== 'object' || !TIPOS_PEDIDO_JOGADOR.includes(p.tipo)) return;
        const { objeto, valido } = normalizarProposta(p.tipo, p.objeto);
        if (!valido) return;
        lista.push([id, {
            tipo: p.tipo,
            objeto,
            alvo: texto(p.alvo, 60),
            solicitante: texto(p.solicitante, 60),
            avisos: (Array.isArray(p.avisos) ? p.avisos : []).map(a => texto(a, 300)).filter(Boolean),
            em: Number(p.em) || 0,
            // ✏️ Pedido de edição: a marca segue junto (só como dica; o que vale sai de core/pedidoEdicao.js, da ficha de verdade).
            ...(p.edicao && typeof p.edicao === 'object' ? { edicao: { id: p.edicao.id, chaves: Array.isArray(p.edicao.chaves) ? p.edicao.chaves : [] } } : {}),
        }]);
    });
    return lista.sort(([, a], [, b]) => b.em - a.em);
}

// "agora mesmo", "há 5 min", "há 2 h", "há 3 dias" (pra notificações).
export function tempoDesde(em, agora = Date.now()) {
    const ms = Number(agora) - Number(em);
    if (!Number.isFinite(ms) || ms < 60000) return 'agora mesmo';
    const min = Math.floor(ms / 60000);
    if (min < 60) return `há ${min} min`;
    const h = Math.floor(min / 60);
    if (h < 24) return `há ${h} h`;
    const dias = Math.floor(h / 24);
    return `há ${dias} ${dias === 1 ? 'dia' : 'dias'}`;
}

const texto = (v, max = 2000) => String(v ?? '').trim().substring(0, max);
const numero = (v, padrao, min = -Infinity, max = Infinity) => {
    const n = parseFloat(v);
    return Number.isFinite(n) ? Math.min(max, Math.max(min, n)) : padrao;
};
const inteiro = (v, padrao, min, max) => Math.round(numero(v, padrao, min, max));
// Alcance: as telas usam parseFloat(x) || 1, então 0 (ou vazio) vira 1.
const alcance = (v) => { const n = numero(v, 1, 0, 10000); return n > 0 ? n : 1; };
const semAcento = (s) => String(s || '').normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase().trim();

// Escolhe um valor da lista (aceita maiúsculas/acentos diferentes); fora da lista -> padrão + aviso.
function escolher(valor, lista, padrao, rotulo, avisos) {
    if (valor === undefined || valor === null || valor === '') return padrao;
    const achado = lista.find(op => semAcento(op) === semAcento(valor));
    if (achado !== undefined) return achado;
    avisos.push(`${rotulo} "${valor}" não existe no sistema; usei "${padrao || 'Padrão'}".`);
    return padrao;
}

// 🔋 Custo máximo e "+NdM a cada N% de energia acima do mínimo" (core/danoDados.js); inválido sai com aviso.
function anexarCustoEscalavel(objeto, d, avisos, campoCusto) {
    const campoMax = `${campoCusto}Max`;
    const max = numero(d[campoMax], 0, 0, 100);
    if (max > (Number(objeto[campoCusto]) || 0)) objeto[campoMax] = max;
    if (d.dadoPorCusto === undefined || d.dadoPorCusto === null || d.dadoPorCusto === '') return;
    const dado = normalizarDadoPorCusto(d.dadoPorCusto);
    if (!dado) { avisos.push('Dado por energia inválido (use {"dado":"1d10","cada":1}); foi ignorado.'); return; }
    objeto.dadoPorCusto = dado;
    if (!objeto[campoMax]) avisos.push('O dado por energia só vale com um Custo máximo maior que o Custo.');
}

// 🎯 "+NdM por alvo atingido além do primeiro" (core/danoDados.js); inválido sai com aviso.
function anexarDadoPorAlvo(objeto, d, avisos) {
    if (d.dadoPorAlvo === undefined || d.dadoPorAlvo === null || d.dadoPorAlvo === '') return;
    const dado = lerDadoDeDano(d.dadoPorAlvo);
    if (dado) objeto.dadoPorAlvo = dado; else avisos.push('Dado por alvo inválido (use NdM, ex.: 2d6); foi ignorado.');
}

// 🎯 Indesviável/Imbloqueável (core/semDefesa.js). A IA pode mandar "true" como texto.
const anexarSemDefesa = (objeto, d) => aplicarSemDefesa(objeto, Object.fromEntries(MARCAS_SEM_DEFESA.map(m => [m.campo, d[m.campo] === true || d[m.campo] === 'true'])));
const SEM_DEFESA_SCHEMA = {
    indesviavel: { type: 'BOOLEAN', description: 'true = o golpe não pode ser esquivado (acerta quem escolher Esquiva).' },
    imbloqueavel: { type: 'BOOLEAN', description: 'true = o golpe não pode ser bloqueado (acerta quem escolher Bloqueio). As duas = sempre acerta.' },
};

// 🛡️ Parte do golpe que atinge quem o bloqueou (core/bloqueioParcial.js); inválido sai com aviso.
function anexarSeBloqueado(objeto, d, avisos) {
    if (!d.seBloqueado) return;
    const limpo = normalizarSeBloqueado(d.seBloqueado);
    if (limpo) objeto.seBloqueado = limpo; else avisos.push('"Se bloqueado" inválido (use {"dano":50}); foi ignorado.');
}

// `contadores`: [{ id, nome }] da ficha de quem recebe; `escalaContador.contadorId` pode vir como id OU como NOME do contador.
function normalizarEfeitos(lista, padraoAtributo, avisos, rotulo, contadores = [], { poderDireto = false } = {}) {
    const itens = Array.isArray(lista) ? lista : [];
    if (itens.length > 12) avisos.push(`${rotulo}: só os 12 primeiros efeitos foram mantidos (${itens.length - 12} ficaram de fora).`);
    return itens.slice(0, 12).map((original, i) => {
        const e = converterEfeitoDeCura(original); // 💚 "efetividade_cura" (fração) vira cura_percentual (%): a mesma cura
        const avisosEfeito = [];
        const efeito = {
            nome: texto(e?.nome, 80) || `Efeito ${i + 1}`,
            atributo: escolher(e?.atributo, poderDireto ? ATRIBUTOS_EFEITO_PODER : ATRIBUTOS_EFEITO, padraoAtributo, 'Atributo', avisosEfeito),
            propriedade: escolher(e?.propriedade, PROPRIEDADES_EFEITO, 'base', 'Propriedade', avisosEfeito),
            // O app guarda o valor como texto digitado.
            valor: String(numero(e?.valor, 0)),
        };
        // 🎲 Dado de dano (core/danoDados.js): o valor é "NdM" (campo `dado` ou `valor`), sempre na propriedade base; inválido descarta o efeito.
        if (efeito.atributo === ATRIBUTO_DANO_DADOS) {
            const dado = normalizarValorDanoDados(dadoDoEfeito(e));
            if (!dado) {
                avisos.push(`${rotulo} ${i + 1}: o dado de dano "${dadoDoEfeito(e) ?? ''}" é inválido (use NdM, ex.: 20d6, de 1 a ${LIMITES_DANO_DADOS.qtdMax} dados e faces); o efeito foi descartado.`);
                return null;
            }
            efeito.valor = dado;
            efeito.propriedade = 'base';
        }
        // ⚡ Poder Direto só existe como multiplicador (getPoderDiretoMultiplier ignora a soma fixa).
        if (efeito.atributo === ATRIBUTO_PODER_DIRETO && !ehPropriedadeMultiplicador(efeito.propriedade)) {
            avisos.push(`${rotulo} ${i + 1}: Poder Direto só funciona com multiplicador (mbase, mgeral, mformas, mabs ou munico), não "${efeito.propriedade}"; o efeito foi descartado.`);
            return null;
        }
        // Condição ("quando") e escopo (a que rolagem vale) são opcionais (core/efeitosCondicionais.js). Um que o sistema não reconhece
        // DESCARTA o efeito: deixá-lo valer sempre (ou em outra rolagem) daria a vantagem/bônus onde ele nunca deveria valer.
        const ehMult = ehPropriedadeMultiplicador(efeito.propriedade);
        const quando = ehMult ? normalizarQuandoMultiplicador(e?.quando) : normalizarQuando(e?.quando);
        // 💸 Redução de Custo: o escopo é o elemento/categoria/polaridade das técnicas que ela barateia (core/reducaoCustoEscopo.js).
        const ehReducaoCusto = String(efeito.propriedade || '').toLowerCase() === 'reducaocusto';
        // 🔆 Amplificar: o escopo é pasta:/poder:/nome: (core/amplificar.js); sem ele o efeito não atinge nada e é descartado.
        const ehAmplificar = ATRIBUTOS_AMPLIFICAR.includes(efeito.atributo);
        const escopo = ehAmplificar ? normalizarEscopoAmplificar(e?.escopo) : ehReducaoCusto ? normalizarEscopoDoCusto(e?.escopo) : normalizarEscopo(e?.escopo, efeito.atributo);
        if (quando === null || escopo === null) {
            avisosEfeito.push(quando === null ? (ehMult ? `Multiplicador só aceita a condição em_combate ou empunhando_arma (recebeu "${e.quando}"); o efeito foi descartado.` : `Condição "${e.quando}" não existe no sistema; o efeito foi descartado.`) : (ATRIBUTOS_COM_ESCOPO_ESTADO.includes(efeito.atributo) ? `O atributo "${efeito.atributo}" precisa do escopo com o id de um estado (ou "todos"); recebi "${e.escopo ?? ''}"; o efeito foi descartado.` : `Escopo "${e.escopo}" não existe no sistema; o efeito foi descartado.`));
            avisosEfeito.forEach(a => avisos.push(`${rotulo} ${i + 1}: ${a}`));
            return null;
        }
        // Condição só vale nos atributos que a leem (ATRIBUTOS_COM_QUANDO); nos outros o efeito seria incondicional: descarta.
        if (quando && !ehMult && !ATRIBUTOS_COM_QUANDO.includes(efeito.atributo)) {
            avisosEfeito.push(`O atributo "${efeito.atributo}" ainda não aceita condição ("${quando}"); o efeito foi descartado.`);
            avisosEfeito.forEach(a => avisos.push(`${rotulo} ${i + 1}: ${a}`));
            return null;
        }
        if (quando) efeito.quando = quando;
        if (escopo) {
            if (ehAmplificar || ehReducaoCusto || ATRIBUTOS_COM_ESCOPO.includes(efeito.atributo) || ATRIBUTOS_COM_ESCOPO_ESTADO.includes(efeito.atributo) || ATRIBUTOS_COM_ESCOPO_DANO.includes(efeito.atributo)) efeito.escopo = escopo;
            else avisosEfeito.push(`O atributo "${efeito.atributo}" não usa escopo; ele foi ignorado.`);
        }
        // 🔢 Escala por contador (core/efeitos-resolver.js): { contadorId, fator }; fator finito, diferente de 0 e até 1.000.000. Contador inexistente = sem escala.
        const esc2 = e && e.escalaContador;
        if (esc2 && typeof esc2 === 'object' && efeito.atributo !== ATRIBUTO_DANO_DADOS) {
            const fator = Number(esc2.fator);
            const ref = String(esc2.contadorId ?? '').trim();
            const lista = Array.isArray(contadores) ? contadores : [];
            const ct = ref ? (lista.find(c => c && String(c.id) === ref) || lista.find(c => c && semAcento(c.nome) === semAcento(ref))) : null;
            if (!Number.isFinite(fator) || fator === 0 || Math.abs(fator) > 1e6) avisosEfeito.push('Escala por contador inválida (fator numérico diferente de 0); foi ignorada.');
            else if (!ct) avisosEfeito.push(`Escala por contador ignorada: não achei o contador "${ref}" na ficha (use o nome ou o id de um contador existente).`);
            else efeito.escalaContador = { contadorId: String(ct.id), fator };
        }
        // 🔢 Por aliado em campo (cena ativa): { fator, filtro? } com filtro "afiliacao|raca|classe=texto"; filtro escrito mas inválido ignora só a escala.
        const ali = e && e.escalaAliados;
        if (ali && typeof ali === 'object' && efeito.atributo !== ATRIBUTO_DANO_DADOS) {
            const fator = Number(ali.fator);
            const filtro = ali.filtro ? normalizarFiltroAliado(ali.filtro) : null;
            if (Number.isFinite(fator) && fator !== 0 && Math.abs(fator) <= 1e6 && (!ali.filtro || filtro)) efeito.escalaAliados = { fator, ...(filtro ? { filtro: filtroAliadoParaTexto(filtro) } : {}) };
            else avisosEfeito.push('Escala por aliado inválida (fator numérico diferente de 0 e filtro tipo=texto); foi ignorada.');
        }
        // 🤝 Vale também para aliados na cena ativa (core/efeitosDeAliados.js): só em atributos de ataque.
        if (e && e.valeParaAliados === true) {
            if (efeitoPodeValerParaAliados(efeito.atributo)) efeito.valeParaAliados = true;
            else avisosEfeito.push(`O atributo "${efeito.atributo}" não vale para aliados; a marca foi ignorada.`);
        }
        // 👣 Escala por movimento (core/movimentoNoTurno.js): { fator, max } com TETO `max` obrigatório (1 a 100); sem teto válido a escala é ignorada.
        const mov = e && e.escalaMovimento;
        if (mov && typeof mov === 'object') {
            const escMov = normalizarEscalaMovimento({ fator: Number(mov.fator), max: Number(mov.max) });
            if (!efeitoAceitaEscalaMovimento(efeito.atributo)) avisosEfeito.push(`O atributo "${efeito.atributo}" não escala por movimento; a escala foi ignorada.`);
            else if (!escMov || (efeito.atributo === ATRIBUTO_DANO_DADOS && escMov.fator < 0)) avisosEfeito.push(`Escala por movimento inválida (fator diferente de 0 e teto de quadrados de 1 a ${LIMITE_MAX_ESCALA_MOVIMENTO}, obrigatório); foi ignorada.`);
            else efeito.escalaMovimento = escMov;
        }
        // ☠️ Penalidade para os INIMIGOS em campo (core/efeitosDeInimigos.js): só ca/evasiva/resistencia/acerto, valor negativo.
        if (e && e.valeParaInimigos === true) {
            if (!efeitoPodeValerParaInimigos(efeito.atributo)) avisosEfeito.push(`O atributo "${efeito.atributo}" não vale para inimigos; a marca foi ignorada.`);
            else if (efeito.propriedade !== 'base') avisosEfeito.push('Penalidade para inimigos só vale com a propriedade base; a marca foi ignorada.');
            else if (!(parseFloat(efeito.valor) < 0)) avisosEfeito.push('Penalidade para inimigos precisa de valor NEGATIVO; a marca foi ignorada.');
            else efeito.valeParaInimigos = true;
        }
        avisosEfeito.forEach(a => avisos.push(`${rotulo} ${i + 1}: ${a}`));
        return efeito;
    }).filter(Boolean);
}

// ---------- 🩸 Estados, ↩️ Reflexo e ✨ Suporte (campos opcionais das criações) ----------
// 💚 Ao acertar (core/aoAcertar.js), em Poderes, Técnicas e armas: o golpe lê das três fontes.
function anexarAoAcertar(objeto, d, avisos) {
    const pedidos = Array.isArray(d.aoAcertar) ? d.aoAcertar : [];
    const validos = normalizarAoAcertar(pedidos);
    if (validos.length) objeto.aoAcertar = validos;
    if (validos.length < pedidos.length) avisos.push(`${pedidos.length - validos.length} efeito(s) "ao acertar" inválido(s) ou acima de ${LIMITE_AO_ACERTAR} ficaram de fora.`);
}
function descreverAoAcertar(e) {
    const nomeEnergia = { mana: 'Mana', aura: 'Aura', chakra: 'Chakra', corpo: 'Corpo' }[e.energia] || e.energia;
    const quanto = e.modo === 'percMax' ? `${e.valor}%` : e.modo === 'percAtual' ? `${e.valor}% do atual` : String(e.valor);
    const texto = {
        curarAtacante: `cura ${quanto} da Vida de quem acertou`, energiaAtacante: `devolve ${quanto} de ${nomeEnergia}`, drenarEnergiaAlvo: `${e.roubar ? 'rouba' : 'drena'} ${quanto} de ${nomeEnergia} do alvo`,
        debuffAlvo: `o alvo perde ${e.valor} de ${{ evasiva: 'Evasiva', resistencia: 'Resistência', acerto: 'Acerto', cd: 'CD' }[e.atributo] || e.atributo} por ${e.duracao} turno(s)${e.empilha ? ', acumula' : ''}`,
        reduzirCuraAlvo: `a cura do alvo cai para ${Math.round(e.fator * 100)}% por ${e.duracao} turno(s)`, estenderDebuffAlvo: `prolonga os debuffs do alvo em ${e.valor} turno(s)`,
        repetirDanoAlvo: `${e.valor}% do dano volta no próximo turno do alvo`, executarAlvo: `executa o alvo que sobrar com até ${e.valor}% da Vida`,
    }[e.tipo];
    return texto ? `${texto}${e.apenasCritico ? ' (só em crítico)' : ''}` : '';
}
// O campo só entra no objeto se o normalizado não for vazio/nulo; o que for descartado vira aviso.
function anexarEstadosReflexoSuporte(objeto, d, avisos, { reflexo = true } = {}) {
    if (Array.isArray(d.aplicaEstados) && d.aplicaEstados.length) {
        const estados = normalizarAplicaEstados(d.aplicaEstados);
        if (estados.length < d.aplicaEstados.length) avisos.push(`${d.aplicaEstados.length - estados.length} estado(s) inválido(s) ou acima do limite foram descartados.`);
        if (estados.length) objeto.aplicaEstados = estados;
    }
    if (d.reflexo !== undefined && d.reflexo !== null) {
        if (!reflexo) avisos.push('Só Poderes e Técnicas têm Reflexo; o Reflexo foi ignorado.');
        else {
            const r = normalizarReflexo(d.reflexo);
            if (r) objeto.reflexo = r;
            else avisos.push('Reflexo inválido (use o modo devolver, compartilhar ou contra); foi ignorado.');
        }
    }
    if (d.suporte !== undefined && d.suporte !== null) {
        const su = normalizarSuporte(d.suporte && typeof d.suporte === 'object' ? { ...d.suporte, buffs: buffsComQuandoCanonico(d.suporte.buffs) } : d.suporte);
        const buffsBrutos = Array.isArray(d.suporte?.buffs) ? d.suporte.buffs.length : 0;
        if (!su) avisos.push('Suporte vazio ou inválido (sem cura, energia, escudo e buffs válidos); foi ignorado.');
        else {
            if (su.buffs.length < buffsBrutos) avisos.push(`${buffsBrutos - su.buffs.length} buff(s) de Suporte com atributo/propriedade inválido ou acima do limite foram descartados.`);
            objeto.suporte = su;
        }
    }
}

const ROTULO_ACAO_SUPORTE = { nenhuma: 'sem custo de Ação', padrao: 'Ação', bonus: 'Ação Bônus', reacao: 'Reação' };
const ROTULO_ALVOS_SUPORTE = { aliados: 'aliados', ambos: 'si e aliados' };

// Linhas curtas do que a criação aplica/devolve/cura/bufa (resumo e cartão de confirmação).
export function descreverExtrasProposta(objeto) {
    const linhas = [];
    if (!objeto) return linhas;
    if (textoSemDefesa(objeto)) linhas.push(`🎯 ${textoSemDefesa(objeto)}`);
    (objeto.aplicaEstados || []).forEach((e) => {
        const teste = descreverTesteDoEstado(e.teste);
        const extra = [teste, e.apenasCritico ? 'só em crítico' : '', e.duracao ? `por ${descreverDuracaoSpec(e.duracao)}` : ''].filter(Boolean).join(', ');
        linhas.push(`${iconeDoEstado(e.id)} Aplica ${nomeDoEstado(e.id)} x${e.stacks}${extra ? ` (${extra})` : ''}`);
    });
    (objeto.aoAcertar || []).forEach((e) => { const txt = descreverAoAcertar(e); if (txt) linhas.push(`💥 Ao acertar: ${txt}`); });
    if (objeto.empurrao) linhas.push(`💨 ${objeto.arremesso?.puxa ? 'Puxa' : 'Empurra'} ${objeto.empurrao} casa(s)`);
    if (objeto.reflexo) {
        const modo = { devolver: 'Devolver', compartilhar: 'Compartilhar', contra: 'Contra-golpe' }[objeto.reflexo.modo] || objeto.reflexo.modo;
        linhas.push(`↩️ Reflexo: ${modo} ${objeto.reflexo.mult}%${objeto.reflexo.automatico ? ' · automático' : ''}${objeto.reflexo.gastaReacao ? ' · gasta Reação' : ''}`);
    }
    (objeto.gatilhos || []).forEach((g) => { linhas.push(`🔔 ${g.nome}: ${descreverGatilho(g)}`); });
    linhas.push(...linhasDeUsoEOrigem(objeto));
    if (objeto.reutilizacao) linhas.push(`🔁 ${descreverReutilizacao(objeto.reutilizacao)}`);
    const su = objeto.suporte;
    if (su) {
        const partes = [];
        if (su.cura) {
            const c = su.cura;
            const cv = [c.dadosQtd ? `${c.dadosQtd}d${c.dadosFaces}` : '', c.fixo ? String(c.fixo) : '', c.percVida ? `${c.percVida}% da Vida` : ''].filter(Boolean).join('+');
            if (cv) partes.push(`Cura ${cv}`);
            if (c.energias) partes.push(`Regenera ${Object.keys(c.energias).map(k => `${c.energias[k]}% ${k}`).join(', ')} por turno`);
        }
        if (su.restaura) {
            const e = su.restaura;
            partes.push(`Recupera ${[e.dadosQtd ? `${e.dadosQtd}d${e.dadosFaces}` : '', e.fixo ? String(e.fixo) : '', e.perc ? `${e.perc}%` : ''].filter(Boolean).join('+')} de ${e.energias.join(', ')}`);
        }
        if (su.escudo) partes.push(`${su.escudo.tipo === 'vidaTemporaria' ? 'Vida temporária' : 'Escudo'} ${[su.escudo.valor ? String(su.escudo.valor) : '', su.escudo.percVida ? `${su.escudo.percVida}% da Vida máx. do alvo` : ''].filter(Boolean).join('+')}`);
        if (su.buffs.length) {
            const prazo = su.duracao > 0 ? `por ${su.duracao} turno${su.duracao === 1 ? '' : 's'}` : 'sem prazo';
            partes.push(`Buffs: ${su.buffs.map(b => `${b.atributo} ${b.propriedade} ${b.valor > 0 ? '+' : ''}${b.valor}`).join(', ')} ${prazo}`);
        }
        const alvos = su.alvos === 'si' ? 'só em si' : `${ROTULO_ALVOS_SUPORTE[su.alvos]} (até ${su.maxAlvos})`;
        linhas.push(`✨ ${partes.join(' · ')} · ${alvos} · ${ROTULO_ACAO_SUPORTE[su.acao]}${su.custoPercentual ? ` · custo ${su.custoPercentual}% de ${su.energia}` : ''}`);
    }
    return linhas;
}

const ESTADOS_SCHEMA = {
    type: 'ARRAY',
    description: `Estados negativos que a criação aplica em quem for atingido (máx. ${LIMITES_ESTADOS.porFonte}). Use só quando ela deve debilitar o alvo (sangramento, queimadura, lentidão...). stacks 1-${MAX_STACKS}; "teste" deixa o alvo resistir (d20 + atributo contra a CD); apenasCritico = só em golpe crítico; duracao = turnos que o estado dura ("imobilizado por 1 turno" = "1"; aceita dado "1d12+1"; omita se não houver prazo, aí fica até remover). Ids: ${ESTADOS.map(e => e.id).join(', ')}. Ex.: [{"id":"sangrando","stacks":2,"teste":{"atributo":"constituicao","cd":15},"apenasCritico":true,"duracao":"2"}]`,
    items: {
        type: 'OBJECT',
        properties: {
            id: { type: 'STRING', enum: ESTADOS.map(e => e.id) },
            stacks: { type: 'INTEGER', description: `1 a ${MAX_STACKS}.` },
            teste: { type: 'OBJECT', description: 'Opcional: o alvo pode resistir, contra uma CD fixa (cd) OU contra o teste de quem golpeia (contra).', properties: { atributo: { type: 'STRING', enum: IDS_DE_TESTE, description: 'Atributo ou perícia que o ALVO rola.' }, contra: { type: 'STRING', enum: IDS_DE_TESTE, description: 'Teste resistido (um contra o outro): atributo ou perícia que QUEM GOLPEIA rola. Use no lugar de cd.' }, cd: { type: 'INTEGER', description: `Dificuldade (1 a ${LIMITES_ESTADOS.cdMax}).` } } },
            apenasCritico: { type: 'BOOLEAN' },
            duracao: { type: 'STRING', description: 'Opcional: turnos que o estado dura (1 a 99, ex.: \"2\") ou dado (ex.: \"1d12+1\"). Sem prazo, omita.' },
        },
        required: ['id'],
    },
};

const REFLEXO_SCHEMA = {
    type: 'OBJECT',
    description: 'RARO: só para criações que devolvem/espelham o ataque recebido (barreira refletora, contra-golpe). devolver = defensor não sofre e o atacante recebe o dano; compartilhar = ambos sofrem; contra = contra-golpe com o dano original x mult. Vale só com o Poder Ativo / a Técnica Equipada. Ex.: {"modo":"devolver","mult":100,"gastaReacao":true}',
    properties: {
        modo: { type: 'STRING', enum: MODOS_REFLEXO.map(m => m.id) },
        mult: { type: 'INTEGER', description: '% do dano devolvido (10 a 1000; padrão 100, contra 150).' },
        automatico: { type: 'BOOLEAN', description: 'Dispara sozinho ao receber dano direto.' },
        gastaReacao: { type: 'BOOLEAN' },
        custoModo: { type: 'STRING', enum: ['fixo', 'igual'], description: 'fixo = custoPercentual da energia; igual = igual ao custo do ataque devolvido.' },
        comoPoder: { type: 'BOOLEAN' },
        custoPercentual: { type: 'NUMBER' },
        energia: { type: 'STRING', enum: ENERGIAS_REFLEXO },
        descricao: { type: 'STRING' },
    },
    required: ['modo'],
};

const SUPORTE_SCHEMA = {
    type: 'OBJECT',
    description: 'Cura e/ou buffs dados a quem usa e/ou a aliados (criação de apoio). Use quando a criação cura ou fortalece, não para dano. Ex.: {"cura":{"dadosQtd":3,"dadosFaces":8,"fixo":10},"buffs":[{"atributo":"forca","propriedade":"base","valor":5}],"duracao":3,"alvos":"aliados","maxAlvos":3,"acao":"padrao"}',
    properties: {
        cura: { type: 'OBJECT', description: 'Cura = dados + valor fixo + % da Vida máxima do alvo. No modo passivo, energias = % do máximo de cada energia recuperado por turno (0-100).', properties: { dadosQtd: { type: 'INTEGER' }, dadosFaces: { type: 'INTEGER' }, fixo: { type: 'NUMBER' }, percVida: { type: 'NUMBER' }, energias: { type: 'OBJECT', properties: { mana: { type: 'NUMBER' }, aura: { type: 'NUMBER' }, chakra: { type: 'NUMBER' }, corpo: { type: 'NUMBER' } } } } },
        escudo: { type: 'OBJECT', description: 'Escudo ou Vida temporária dado a cada destinatário (só no modo uso): valor fixo + % da Vida máxima DO ALVO. Ex.: Parede de 150 = {"valor":150,"tipo":"escudo"}; Heroísmo = {"percVida":20,"tipo":"vidaTemporaria"}.', properties: { valor: { type: 'NUMBER' }, percVida: { type: 'NUMBER', description: '% da Vida máxima do alvo (0-1000).' }, tipo: { type: 'STRING', enum: ['escudo', 'vidaTemporaria'] } } },
        restaura: { type: 'OBJECT', description: 'Energia devolvida a cada destinatário ao usar (só no modo uso): dados + fixo (pontos) + perc (% do máximo), para CADA energia da lista. Ex.: "1d12+4 de Aura" = {"dadosQtd":1,"dadosFaces":12,"fixo":4,"energias":["aura"]}.', properties: { dadosQtd: { type: 'INTEGER' }, dadosFaces: { type: 'INTEGER' }, fixo: { type: 'NUMBER' }, perc: { type: 'NUMBER' }, energias: { type: 'ARRAY', items: { type: 'STRING', enum: ENERGIAS_REGENERAVEIS_SUPORTE } } }, required: ['energias'] },
        buffs: { type: 'ARRAY', description: 'Buffs temporários no mesmo formato dos efeitos.', items: { type: 'OBJECT', properties: { atributo: { type: 'STRING', enum: ATRIBUTOS_EFEITO }, propriedade: { type: 'STRING', enum: PROPRIEDADES_EFEITO }, valor: { type: 'NUMBER' }, dado: { type: 'STRING', description: 'Só dano_dados: o dado NdM (ex.: "20d6"); use valor 0.' }, quando: { type: 'STRING', description: 'Só dano_dados: condição (em_combate, alvo_com_debuff, combos_finalizados:<N>, primeiro_ataque_do_turno, ataque_com_vantagem, sneak_attack, alvo_nao_agiu, golpe_energia:<energia>, golpe_corpo_a_corpo...).' } }, required: ['atributo', 'propriedade', 'valor'] } },
        modo: { type: 'STRING', enum: ['uso', 'passivo'], description: 'uso = ativo; passivo = sempre ligado enquanto o Poder/Item estiver em uso (só em quem usa).' },
        duracao: { type: 'INTEGER', description: `Turnos dos buffs (0 = sem prazo, máx. ${LIMITES_SUPORTE.duracaoMax}).` },
        alvos: { type: 'STRING', enum: MODOS_ALVO_SUPORTE.map(m => m.id), description: 'si = só quem usa; aliados; ambos.' },
        maxAlvos: { type: 'INTEGER', description: `Aliados atingidos (1 a ${LIMITES_SUPORTE.maxAlvos}).` },
        custoPercentual: { type: 'NUMBER', description: '% de energia gasta.' },
        energia: { type: 'STRING', enum: ENERGIAS_REFLEXO },
        acao: { type: 'STRING', enum: ACOES_SUPORTE.map(a => a.id), description: 'Ação gasta ao usar.' },
    },
};

// 🗂️ Pasta do Grimório de um poder criado pela Sexta-Feira: a do elemento dele ("Fogo", "Luz"…) ou "Neutro" quando não
// tem elemento. Uma "/" no nome do elemento não vira subpasta (core/pastas.js).
export const PASTA_SEM_ELEMENTO = 'Neutro';
export function pastaDoElemento(objeto) {
    const bruto = String((objeto && objeto.elemento) || '').replace(/\//g, '-').replace(/\s+/g, ' ').trim();
    // "fogo", "Água" e "Agua" caem na mesma pasta do elemento conhecido (mesma grafia das Técnicas Elementais).
    const conhecido = bruto ? ELEMENTOS_CONHECIDOS.find(e => semAcento(e) === semAcento(bruto)) : null;
    return normalizarPasta(conhecido || bruto || PASTA_SEM_ELEMENTO);
}

// Poder novo sem pasta escolhida vai para a pasta do elemento (cópia; o original não muda).
export function comPastaDoElemento(objeto) {
    if (!objeto || typeof objeto !== 'object' || normalizarPasta(objeto.pasta)) return objeto;
    return { ...objeto, pasta: pastaDoElemento(objeto) };
}

export function normalizarPoder(dados, opcoesCriacao = {}) {
    const d = dados || {};
    const contadoresFicha = Array.isArray(opcoesCriacao && opcoesCriacao.contadores) ? opcoesCriacao.contadores : [];
    const avisos = [];
    const categoria = escolher(d.categoria, IDS_CATEGORIA_PODER, 'habilidade', 'Categoria', avisos);
    const vertente = escolher(d.vertente, VERTENTES_PODER, '', 'Vertente', avisos);
    const objeto = {
        nome: texto(d.nome, 120),
        descricao: texto(d.descricao),
        vertente,
        elemento: /elemental/i.test(vertente) ? texto(d.elemento, 60) : '',
        elementosAfetados: texto(d.elementosAfetados, 200),
        categoria,
        ativa: false,
        efeitos: normalizarEfeitos(d.efeitos, 'forca', avisos, 'Efeito ativo', contadoresFicha, { poderDireto: true }),
        efeitosPassivos: normalizarEfeitos(d.efeitosPassivos, 'evasiva', avisos, 'Efeito passivo', contadoresFicha, { poderDireto: true }),
        imagemUrl: '',
        dadosQtd: inteiro(d.dadosQtd, 0, 0, 1000),
        dadosFaces: inteiro(d.dadosFaces, 20, 1, 1000),
        custoPercentual: numero(d.custoPercentual, 0, 0, 100),
        alcance: alcance(d.alcance),
        area: numero(d.area, 0, 0, 10000),
        armaVinculada: '',
        pasta: normalizarPasta(texto(d.pasta, 120)),
        tipoAcao: normalizarTipoAcao(d.tipoAcao),
        notasIA: texto(d.notasIA, 4000),
    };
    // 🧮 Dados extras (outros tipos de dado rolados junto) e fatores N x atributo (SÓ no dano): validação rígida, o inválido sai com aviso (core/danoDados.js).
    const extras = normalizarDadosExtra(d.dadosExtra);
    const brutosExtras = Array.isArray(d.dadosExtra) ? d.dadosExtra.length : 0;
    if (brutosExtras > extras.lista.length) avisos.push(`${brutosExtras - extras.lista.length} dado(s) extra(s) inválido(s) (use qtd e faces inteiros, de 1 a ${LIMITES_DANO_DADOS.qtdMax}) ou acima do limite de ${LIMITES_DANO_DADOS.gruposExtra} tipos foram descartados.`);
    if (d.dadosExtra !== undefined && d.dadosExtra !== null && !Array.isArray(d.dadosExtra)) avisos.push('dadosExtra precisa ser uma lista de { qtd, faces }; foi ignorado.');
    let listaExtras = extras.lista;
    if (objeto.dadosQtd === 0 && listaExtras.length > 0) { objeto.dadosQtd = listaExtras[0].qtd; objeto.dadosFaces = listaExtras[0].faces; listaExtras = listaExtras.slice(1); }
    if (listaExtras.length > 0) objeto.dadosExtra = listaExtras;
    anexarDadoPorAlvo(objeto, d, avisos);
    anexarSeBloqueado(objeto, d, avisos);
    anexarSemDefesa(objeto, d);
    anexarCustoEscalavel(objeto, d, avisos, 'custoPercentual');
    if (d.statusFatores !== undefined && d.statusFatores !== null) {
        const fat = normalizarStatusFatores(fatoresComApelidos(d.statusFatores));
        if (fat.descartados > 0) avisos.push(`${fat.descartados} fator(es) de atributo inválido(s) (atributo desconhecido, N <= 0 ou acima de ${LIMITES_DANO_DADOS.fatorMax}) foram descartados.`);
        if (Object.keys(fat.fatores).length > 0) objeto.statusFatores = fat.fatores;
    }
    if (categoria === 'forma') {
        objeto.maestria = numero(d.maestria, 0, 0, 100);
        objeto.fadigaPorUso = numero(d.fadigaPorUso, 15, 0, 100);
    } else {
        objeto.maestria = numero(d.maestria, 0, 0, 100);
        objeto.maestriaRequerida = numero(d.maestriaRequerida, 0, 0, 100);
    }
    // 🧬 Habilidade de Raça: quem tem acesso (racasAcesso) NUNCA vem da IA nem do jogador: nasce vazia e só o Mestre define (core/racas.js).
    if (categoria === 'habilidadeRaca') objeto.racasAcesso = [];
    // 🔁 Usos limitados (core/usosPoder.js): só grava quando há limite (usosMax > 0).
    const usos = normalizarUsos(d.usosMax, d.usosPor);
    if (usos) { objeto.usosMax = usos.max; objeto.usosPor = usos.por; }
    // 🔋 Custo por turno enquanto ligado (core/custoPorTurno.js): inválido é ignorado com aviso; sem custo não grava nada.
    const custoTurno = lerCustosPorTurno(d.custoPorTurno);
    if (custoTurno.custos.length) objeto.custoPorTurno = custoPorTurnoParaSalvar(d.custoPorTurno);
    if (custoTurno.aviso) avisos.push(custoTurno.aviso);
    // 💥 Cobra o custo por turno também ao ligar (só faz sentido com custo por turno).
    if (custoTurno.custos.length && d.cobrarAoAtivar === true) objeto.cobrarAoAtivar = true;
    // ⏳ Recarga em turnos (core/recargaPoder.js): inteiro 1 a 99; 0/ausente não grava.
    const recarga = normalizarRecargaConfig(d.recargaTurnos);
    if (recarga) objeto.recargaTurnos = recarga;
    if (typeof d.recargaTurnos === 'string' && recargaDigitadaInvalida(d.recargaTurnos)) avisos.push('Recarga inválida: ficou sem recarga (use turnos ou um dado como 1d4+1).');
    if (Number(d.recargaTurnos) > LIMITE_RECARGA) avisos.push(`Recarga acima de ${LIMITE_RECARGA} turnos: reduzida para ${LIMITE_RECARGA}.`);
    // 🔁 Reutilização do golpe (core/reutilizacao.js): por nº de alvos OU por chance; inválido não grava nada (nunca "meio reuso") e avisa.
    if (d.reutilizacao !== undefined && d.reutilizacao !== null) {
        const reut = normalizarReutilizacao(d.reutilizacao);
        if (reut) objeto.reutilizacao = reut;
        else avisos.push(`Reutilização inválida (use {"porAlvos":{"1":N,"2":M}} com N até ${LIMITE_REUSOS}, ou {"chance":%,"max":N,"extra":"NdM"}); foi ignorada.`);
    }
    // 💀 Dano Verdadeiro (core/reducaoDano.js): só o boolean true (ou "true") marca o Poder; qualquer outra coisa não grava nada.
    if (d.danoVerdadeiro === true || d.danoVerdadeiro === 'true') objeto.danoVerdadeiro = true;
    // 🛡️ Escudo que o Poder cria ao ligar (core/escudos.js); inválido não grava nada.
    const escudoLigar = normalizarEscudoAoLigar(d.escudoAoLigar);
    if (escudoLigar) objeto.escudoAoLigar = escudoLigar;
    else if (d.escudoAoLigar) avisos.push('Escudo ao ligar ignorado: precisa de nome e valor maior que 0.');
    // ⛔ Bloqueio pós-uso (core/bloqueioDepois.js); inválido é ignorado com aviso.
    if (d.bloqueioDepois !== undefined && d.bloqueioDepois !== null && d.bloqueioDepois !== '') {
        const bloqueio = normalizarBloqueioDepois(d.bloqueioDepois);
        if (bloqueio) objeto.bloqueioDepois = bloqueio; else avisos.push('Bloqueio depois do uso ignorado: precisa de turnos e do que fica bloqueado (energias e/ou tecnicas).');
    }
    // 🌩️ Aura por turno (core/auraTurno.js): a IA manda dano e estados soltos; inválida é ignorada com aviso.
    if (d.auraTurno && typeof d.auraTurno === 'object') {
        const { dano, estados, ...resto } = d.auraTurno;
        const auraTurno = normalizarAura({ efeitos: { dano: typeof dano === 'string' ? { valor: dano } : dano, estados }, ...resto });
        if (auraTurno) objeto.auraTurno = auraTurno; else avisos.push('Aura por turno ignorada: precisa de dano, estados ou dreno.');
    }
    const tipoInstinto = normalizarTipoInstinto(d.tipoInstinto); // 🌌 core/nervos.js
    if (tipoInstinto) objeto.tipoInstinto = tipoInstinto;
    anexarUsoEOrigem(objeto, d, avisos);
    // 🔀 Só um por vez (core/grupoExclusivo.js).
    const grupoExclusivo = normalizarGrupoExclusivo(d.grupoExclusivo);
    if (grupoExclusivo) objeto.grupoExclusivo = grupoExclusivo;
    // 🎲 Teste para ligar (core/testeAtivar.js); inválido é ignorado com aviso.
    if (d.testeAtivar !== undefined && d.testeAtivar !== null && d.testeAtivar !== '') {
        const testeAtivar = normalizarTesteAtivar(d.testeAtivar);
        if (testeAtivar) objeto.testeAtivar = testeAtivar; else avisos.push('Teste para ligar ignorado: precisa do teste e do total mínimo (cd).');
    }
    // 💥 Efeito ao desligar à mão (core/aoDesligar.js): dados de dano em si; inválido é ignorado com aviso.
    if (d.aoDesligar !== undefined && d.aoDesligar !== null && d.aoDesligar !== '') {
        const aoDesligar = normalizarAoDesligar(d.aoDesligar);
        if (aoDesligar) objeto.aoDesligar = aoDesligar; else avisos.push('Efeito ao desligar ignorado: precisa de dadosQtd e dadosFaces maiores que zero.');
    }
    anexarAoAcertar(objeto, d, avisos);
    // 💨 Empurra/puxa quem for atingido (core/empurrao.js): vira um pedido de arremesso que o Mestre confirma no Mapa.
    const casasEmpurrao = normalizarEmpurrao(d.empurrao);
    if (casasEmpurrao) {
        objeto.empurrao = casasEmpurrao;
        const arremesso = normalizarTecnica(d.arremesso);
        if (arremesso) objeto.arremesso = arremesso;
    }
    // 🔔 Gatilhos (core/gatilhos.js): validados por normalizarGatilhos; a IA nunca decide o modo, então chegam OPCIONAIS e DESARMADOS
    // (o dono arma no Poder). O que for inválido ou passar dos limites vira aviso, nunca "meio gatilho".
    if (d.gatilhos !== undefined && d.gatilhos !== null && d.gatilhos !== '') {
        const lidos = lerGatilhosDaIA(d.gatilhos);
        if (lidos.gatilhos.length > 0) {
            objeto.gatilhos = lidos.gatilhos;
            avisos.push(`${lidos.gatilhos.length} gatilho(s) chegam OPCIONAIS e DESARMADOS: o dono arma no Poder (ou muda para automático) depois de conferir.`);
        }
        lidos.naoAplicado.forEach(a => avisos.push(a));
        lidos.avisos.forEach(a => avisos.push(a));
    }
    anexarEstadosReflexoSuporte(objeto, d, avisos);
    // 🧩 Habilidades de dentro do Poder (Sharingan, transformação, linhagem…): ao aplicar, cada uma vira um item próprio do
    // Grimório que precisa do Poder ligado (core/migrarHabilidadesDoPoder.js), como as criadas à mão.
    const internas = normalizarHabilidadesInternas(d.habilidades, avisos);
    if (internas.length) objeto.habilidades = internas;
    if (String(d.descricao ?? '').trim().length > LIMITE_DESCRICAO_PODER) avisos.push(`A descrição passou de ${LIMITE_DESCRICAO_PODER} caracteres e foi cortada: o que cada parte faz vai nas habilidades de dentro do Poder.`);
    if (!objeto.nome) avisos.push('Falta o nome.');
    return { objeto, avisos, valido: !!objeto.nome };
}

// 🌳 Como se usa, de onde nasce e o que exige (core/usoHabilidade.js, core/usoDireto.js, core/requisitosHabilidade.js), a Expansão de Domínio
// e o Domínio Simples. A IA só sabe NOMES: a origem e os requisitos são achados pelo nome na ficha. Liberar requisito é só do Mestre.
function anexarUsoEOrigem(objeto, d, avisos) {
    const refs = referenciasParaCopia({ nasceDe: d.nasceDe, requisitos: d.requisitos });
    if (refs.nasceDe) objeto.nasceDe = refs.nasceDe;
    else if (d.nasceDe && d.nasceDe.nome !== '') avisos.push('Origem ignorada: precisa do tipo e do nome do item de onde nasce.');
    if (refs.requisitos) objeto.requisitos = refs.requisitos;
    const pedidos = Array.isArray(d.requisitos) ? d.requisitos.length : 0;
    if (pedidos > (refs.requisitos || []).length) avisos.push(`${pedidos - (refs.requisitos || []).length} requisito(s) inválido(s) ou repetido(s) ficaram de fora.`);

    if (objeto.categoria === CATEGORIA_EXPANSAO) {
        objeto.expansao = normalizarExpansao(d.expansao);
        const efeitos = objeto.expansao.efeitosInimigos ? normalizarDireto(objeto.expansao.efeitosInimigos) : {};
        objeto.expansao.efeitosInimigos = Object.keys(efeitos).length > 0 ? efeitos : null;
    } else if (d.expansao) avisos.push('A configuração de Expansão só vale na categoria "expansao"; foi ignorada.');
    const simples = ehExpansao(objeto) ? null : normalizarDominioSimples(d.dominioSimples);
    if (simples) objeto.dominioSimples = simples;

    const uso = normalizarUsoHabilidade(d.uso);
    if (uso === 'ligar') return;
    if (objeto.categoria === 'forma' || ehExpansao(objeto) || simples) { avisos.push(`Forma, Expansão e Domínio Simples são de ligar e desligar: o uso "${rotuloUsoHabilidade(uso)}" foi ignorado.`); return; }
    objeto.uso = uso;
    if (uso === 'infusao') objeto.tipoAcao = 'bonus';
    if (uso !== 'direto') return;
    objeto.direto = normalizarDireto(d.direto);
    if (Object.keys(objeto.direto).length === 0) avisos.push('Uso direto sem efeito: preencha "direto" (dano, estados, suporte, empurrao...).');
}

const resumoDoUso = (bloco) => linhasDasHabilidadesInternas({ habilidades: [{ ...bloco, nome: '_', tipo: 'acao' }] })[0].partes.join(' · ');
// O cartão não recebe a ficha: sem ela não dá para dizer se o item existe.
const semFicha = (txt) => txt.replace(' (não está na ficha)', '');

// Linhas do cartão para o que acima foi preenchido.
function linhasDeUsoEOrigem(o) {
    const linhas = [];
    if (o.uso && o.uso !== 'ligar') linhas.push(`⚔️ Como se usa: ${rotuloUsoHabilidade(o.uso)}`);
    if (o.direto) {
        const resumo = resumoDoUso(o.direto);
        if (resumo) linhas.push(`🎯 Ao usar: ${resumo}`);
    }
    if (o.nasceDe) linhas.push(`🌳 Nasce de: ${o.nasceDe.nome || descreverNasceDe({}, o.nasceDe)}`);
    if ((o.requisitos || []).length > 0) linhas.push(`🔗 Precisa de: ${o.requisitos.map(r => semFicha(descreverRequisito({}, r))).join(' · ')}`);
    if (o.expansao) linhas.push(`🌀 Expansão ${(TIPOS_EXPANSAO.find(t => t.id === o.expansao.tipo) || {}).rotulo || o.expansao.tipo} · área base ${o.expansao.areaBase} casas`);
    if (o.expansao?.efeitosInimigos) linhas.push(`🌀 Quem entra: ${resumoDoUso(o.expansao.efeitosInimigos)}`);
    if (o.dominioSimples) linhas.push(`🛡️ Domínio Simples · raio ${o.dominioSimples.raio}${o.dominioSimples.absorve ? ' · absorve a energia gasta dentro dele' : ''}`);
    return linhas;
}

const LIMITE_DESCRICAO_PODER = 2000;
const ID_HABILIDADE_VALIDO = /^hb_[a-z0-9]{1,40}$/;
let contadorIdHabilidade = 0;
const novoIdHabilidade = () => `hb_${Date.now().toString(36)}${(contadorIdHabilidade++).toString(36)}${Math.floor(Math.random() * 1e6).toString(36)}`;

// Tipo de uso da habilidade de dentro: aceita o id (bonus) ou o rótulo ("Ação Bônus"); o resto vira Ação com aviso.
function tipoDaHabilidadeInterna(valor, nome, avisos) {
    if (valor === undefined || valor === null || valor === '') return 'acao';
    const achado = TIPOS_HABILIDADE.find(t => semAcento(t.id) === semAcento(valor) || semAcento(t.rotulo) === semAcento(valor));
    if (achado) return achado.id;
    avisos.push(`Habilidade "${nome}": tipo "${valor}" não existe; ficou Ação.`);
    return 'acao';
}

// 🧩 Lista de habilidades de dentro do Poder, no formato de core/habilidadesPoder.js (o mesmo das criadas à mão).
// Nada vira "meia habilidade": o que não passa na validação sai com aviso.
export function normalizarHabilidadesInternas(lista, avisos = []) {
    if (lista === undefined || lista === null || lista === '') return [];
    if (!Array.isArray(lista)) { avisos.push('habilidades precisa ser uma lista; foi ignorado.'); return []; }
    const saida = [];
    const nomes = new Set();
    const ids = new Set();
    let semNome = 0;
    lista.forEach((bruto) => {
        if (!bruto || typeof bruto !== 'object' || !String(bruto.nome ?? '').trim()) { semNome += 1; return; }
        const nomeBruto = String(bruto.nome).trim();
        if (saida.length >= LIMITE_HABILIDADES) return;
        const chaveNome = semAcento(nomeBruto);
        if (nomes.has(chaveNome)) { avisos.push(`Habilidade "${nomeBruto}" repetida: ficou só a primeira.`); return; }
        // O id só se mantém quando é um dos nossos (ajuste de um cartão já aberto); senão (ou repetido) nasce outro.
        let id = ID_HABILIDADE_VALIDO.test(String(bruto.id || '')) ? String(bruto.id) : '';
        if (!id || ids.has(id)) id = novoIdHabilidade();
        const tipo = tipoDaHabilidadeInterna(bruto.tipo, nomeBruto, avisos);
        const h = normalizarHabilidade({ ...bruto, id, tipo });
        if (!h) { semNome += 1; return; }
        const rotulo = `Habilidade "${h.nome}"`;
        if (String(bruto.descricao ?? '').trim().length > LIMITE_DESCRICAO_HABILIDADE) avisos.push(`${rotulo}: descrição cortada em ${LIMITE_DESCRICAO_HABILIDADE} caracteres.`);
        if (String(bruto.efeitoMesa ?? '').trim().length > LIMITE_EFEITO_MESA) avisos.push(`${rotulo}: o efeito que o Mestre resolve passou de ${LIMITE_EFEITO_MESA} caracteres e foi cortado (o resto fica na descrição).`);
        if (bruto.dados !== undefined && bruto.dados !== null && String(bruto.dados).trim() && !h.dados) avisos.push(`${rotulo}: dado "${bruto.dados}" inválido (use 1d20 ou 2d6+3); foi ignorado.`);
        if (bruto.custo !== undefined && bruto.custo !== null && bruto.custo !== '') {
            const lido = lerCustosPorTurno(bruto.custo);
            if (!h.custo) avisos.push(`${rotulo}: custo inválido (use {"modo":"percMax","valor":10,"energia":"chakra"}); ficou sem custo.`);
            else if (lido.aviso) avisos.push(`${rotulo}: ${lido.aviso}`);
        }
        const usosPedidos = Math.floor(Number(bruto.usosMax));
        if (bruto.usosMax !== undefined && bruto.usosMax !== null && bruto.usosMax !== '' && Number.isFinite(usosPedidos) && usosPedidos > 0 && h.usosMax !== usosPedidos) avisos.push(`${rotulo}: usos ${bruto.usosMax} fora do limite; ${h.usosMax ? `ficou ${h.usosMax}` : 'ficou ilimitada'}.`);
        if (typeof bruto.recargaTurnos === 'string' && Number.isNaN(Number(bruto.recargaTurnos)) && recargaDigitadaInvalida(bruto.recargaTurnos)) avisos.push(`${rotulo}: recarga inválida; ficou sem recarga.`);
        const recargaPedida = Math.floor(Number(bruto.recargaTurnos));
        if (Number.isFinite(recargaPedida) && recargaPedida > 0 && h.recargaTurnos !== recargaPedida) avisos.push(`${rotulo}: recarga ${bruto.recargaTurnos} fora do limite; ${h.recargaTurnos ? `ficou ${h.recargaTurnos} turnos` : 'ficou sem recarga'}.`);
        if (h.tipo === 'passiva') {
            if (bruto.dano || (Array.isArray(bruto.estados) && bruto.estados.length) || bruto.suporte) avisos.push(`${rotulo} é passiva: dano, estados e suporte dela foram ignorados (passiva não tem uso; bônus fixos vão nos efeitos do Poder).`);
        } else {
            if (bruto.dano && !h.dano) avisos.push(`${rotulo}: dano inválido (use um número ou dados como 4d10+20; atributo somado vai no efeito para o Mestre); foi ignorado.`);
            const estadosBrutos = Array.isArray(bruto.estados) ? bruto.estados.length : 0;
            const estadosOk = (h.estados || []).length;
            if (estadosBrutos > estadosOk) avisos.push(`${rotulo}: ${estadosBrutos - estadosOk} estado(s) inválido(s) ou acima do limite foram descartados.`);
            if (bruto.suporte && !h.suporte) avisos.push(`${rotulo}: suporte vazio ou inválido; foi ignorado.`);
        }
        nomes.add(chaveNome);
        ids.add(h.id);
        saida.push(h);
    });
    if (semNome) avisos.push(`${semNome} habilidade(s) sem nome foram ignoradas.`);
    const comNome = lista.filter(b => b && typeof b === 'object' && String(b.nome ?? '').trim()).length;
    if (comNome > LIMITE_HABILIDADES && saida.length >= LIMITE_HABILIDADES) avisos.push(`Só as ${LIMITE_HABILIDADES} primeiras habilidades de dentro do Poder entram; o resto ficou de fora.`);
    return saida;
}

// Teste que o alvo faz para resistir: contra a CD ou contra o teste de quem golpeia.
const nomeDoTeste = (id) => ROTULO_ATRIBUTO[id] || rotuloDoTeste(id);
const descreverTesteDoEstado = (t) => (!t ? '' : `teste de ${nomeDoTeste(t.atributo)} ${t.contra ? `contra ${nomeDoTeste(t.contra)} de quem golpeia` : `CD ${t.cd}`}`);

// Linha curta de um estado aplicado ("😵 Paralisado x1 (teste de Sabedoria CD 15, por 1d10 turnos)").
function linhaDoEstado(e) {
    const teste = descreverTesteDoEstado(e.teste);
    const extra = [teste, e.apenasCritico ? 'só em crítico' : '', e.duracao ? `por ${descreverDuracaoSpec(e.duracao)}` : ''].filter(Boolean).join(', ');
    return `${iconeDoEstado(e.id)} ${nomeDoEstado(e.id)} x${e.stacks}${extra ? ` (${extra})` : ''}`;
}

// 🧩 O que cada habilidade de dentro do Poder faz, para o cartão: { nome, tipo, partes[], descricao }.
export function linhasDasHabilidadesInternas(objeto) {
    const lista = Array.isArray(objeto && objeto.habilidades) ? objeto.habilidades : [];
    return lista.filter(h => h && h.nome).map((h) => {
        const partes = [];
        if (h.dano) {
            const tipos = (h.dano.tiposDano || []).map(t => (TIPOS_DANO.find(x => x.id === t) || {}).nome || t).join('/');
            partes.push(`💥 Dano ${h.dano.valor}${tipos ? ` ${tipos.toLowerCase()}` : ''}${h.dano.elemento ? ` de ${h.dano.elemento}` : ''}${h.dano.verdadeiro ? ' (verdadeiro)' : ''}${h.dano.proporcional ? ' (proporcional à Vida do alvo)' : ''}`);
        }
        (h.estados || []).forEach(e => partes.push(linhaDoEstado(e)));
        if (h.suporte) {
            const su = h.suporte;
            const s = [su.cura ? 'Cura' : '', su.escudo ? (su.escudo.tipo === 'vidaTemporaria' ? 'Vida temporária' : 'Escudo') : '', su.buffs && su.buffs.length ? `Buffs: ${su.buffs.map(b => `${b.atributo} ${b.valor > 0 ? '+' : ''}${b.valor}`).join(', ')}` : ''].filter(Boolean).join(' · ');
            if (s) partes.push(`✨ ${s}${h.suporteEmMim ? ' (em si)' : ''}`);
        }
        if (h.empurrao) partes.push(`💨 empurra ${h.empurrao} casa${h.empurrao === 1 ? '' : 's'}`);
        if (h.alvo === 'varios') partes.push(`🎯 até ${h.maxAlvos || LIMITE_ALVOS_HABILIDADE} alvos`);
        if (h.genjutsu) partes.push(`🌀 Genjutsu rank ${h.genjutsu.rank}${(h.genjutsu.sentidos || []).length ? ` (${h.genjutsu.sentidos.map(rotuloSentido).join(', ')})` : ''}`);
        if (h.dados) partes.push(`🎲 ${h.dados}`);
        if (h.anula) partes.push(`🚫 anula ${[h.anula.habilidade ? 'uma habilidade' : '', h.anula.atributo ? 'um atributo' : ''].filter(Boolean).join(' e ')} do alvo até o próximo turno dele`);
        if (h.invoca) partes.push(descreverInvocacao(h.invoca, h.invoca.quantidade, 'o alvo'));
        const custos = h.custo ? (Array.isArray(h.custo) ? h.custo : [h.custo]) : [];
        if (custos.length) partes.push(`🔋 ${custos.map(c => `${c.valor}${c.modo === 'percMax' ? '%' : ''} de ${c.energia}`).join(' + ')}`);
        if (h.usosMax) partes.push(`🔁 ${h.usosMax}x por ${h.usosPor === 'cena' ? 'cena' : 'descanso'}`);
        if (h.recargaTurnos) partes.push(`⏳ recarga ${h.recargaTurnos} turno${h.recargaTurnos === 1 ? '' : 's'}`);
        if (h.semPoderLigado) partes.push('sem precisar do Poder ligado');
        if (h.secreta) partes.push('🔒 em segredo');
        if (h.efeitoMesa) partes.push(`📜 Mestre resolve: ${h.efeitoMesa}`);
        return { nome: h.nome, tipo: rotuloTipoHabilidade(h.tipo), partes, descricao: h.descricao || '' };
    });
}

// Custo usado quando o mandado não faz sentido (acima de 100%: pontos em vez de porcentagem).
export const CUSTO_PADRAO_TECNICA = 20;
export function normalizarMagia(dados) {
    const d = dados || {};
    const avisos = [];
    const tipoMecanica = escolher(d.tipoMecanica, TIPOS_MECANICA_MAGIA, 'ataque', 'Mecânica', avisos);
    const objeto = {
        nome: texto(d.nome, 120),
        descricao: texto(d.descricao),
        elemento: texto(d.elemento, 60) || 'Neutro',
        elementosAfetados: texto(d.elementosAfetados, 200),
        bonusTipo: escolher(d.bonusTipo, BONUS_MAGIA, 'nenhum', 'Bônus', avisos),
        bonusValor: String(numero(d.bonusValor, 0)),
        custoValor: numero(d.custoValor, 0, 0, 1e15),
        dadosExtraQtd: inteiro(d.dadosExtraQtd, 0, 0, 1000),
        dadosExtraFaces: inteiro(d.dadosExtraFaces, 20, 1, 1000),
        energiaCombustao: escolher(d.energiaCombustao, ENERGIAS_COMBUSTAO, 'flexivel', 'Energia', avisos),
        tipoMecanica,
        savingAttr: escolher(d.savingAttr, ATRIBUTOS_SAVING, 'destreza', 'Atributo de resistência', avisos),
        alcanceQuad: alcance(d.alcanceQuad),
        areaQuad: numero(d.areaQuad, 0, 0, 10000),
        alvosAfetados: escolher(d.alvosAfetados, ALVOS_MAGIA, 'todos', 'Alvos', avisos),
        duracaoZona: inteiro(d.duracaoZona, 0, 0, 1000),
        equipado: false,
    };
    // Custo é % da energia: acima de 100% quase sempre é o custo em pontos copiado da ficha (ex.: 58320 de Mana).
    // Com custo padrão (core/custoPadrao.js, mais abaixo) o número mandado é trocado de qualquer jeito: sem esse aviso.
    // ⇄ Técnica de elemento é sempre Flexível; Kekkei tem energia fixa (core/energiaTecnica.js).
    aplicarRegraDeEnergia(objeto);
    const temFaixaCusto = !d.custoManual && objeto.energiaCombustao !== 'livre' && !!faixaCustoDoElemento(objeto.elemento);
    if (objeto.custoValor > 100 && !temFaixaCusto) {
        // Fica num custo comum (não 100%: aprovado sem ajuste, gastaria toda a energia).
        avisos.push(`Custo ${objeto.custoValor}% passa de 100%: o custo é porcentagem da energia, não pontos. Ficou ${CUSTO_PADRAO_TECNICA}% até ser ajustado.`);
        objeto.custoValor = CUSTO_PADRAO_TECNICA;
    }
    // Acerta maiúsculas/acentos de um elemento conhecido; desconhecido só gera aviso.
    const conhecido = ELEMENTOS_CONHECIDOS.find(e => semAcento(e) === semAcento(objeto.elemento));
    if (conhecido) objeto.elemento = conhecido;
    else if (!/^Elemento |Magia|Truque/i.test(objeto.elemento)) avisos.push(`Elemento "${objeto.elemento}" não tem aba própria nas Técnicas Elementais (vai para "Pergaminhos Perdidos").`);
    // 🎲 Limite de dados do nível do elemento (core/limiteDados.js): a Sexta-Feira não propõe dados acima dele.
    const dadosLimitados = dadosLimitadosDaTecnica(objeto, objeto.dadosExtraQtd, objeto.dadosExtraFaces);
    if (dadosLimitados.limitado) {
        // Um dado só já maior que o teto (1d100 com teto 50): vira 1 dado do tamanho do teto, em vez de zerar.
        const qtd = dadosLimitados.qtd > 0 ? dadosLimitados.qtd : 1;
        const faces = dadosLimitados.qtd > 0 ? dadosLimitados.faces : Math.max(1, Math.floor(dadosLimitados.limite));
        avisos.push(`Dados acima do limite do elemento (${dadosLimitados.limite} de dano): reduzidos de ${objeto.dadosExtraQtd}d${objeto.dadosExtraFaces} para ${qtd}d${faces}.`);
        objeto.dadosExtraQtd = qtd;
        objeto.dadosExtraFaces = faces;
    }
    // 💠 Custo padrão da categoria (core/custoPadrao.js): pelo dano dos dados (já no teto) ou pelo Ciclo, dentro da faixa.
    // Não mexe no custo manual do Mestre (custoManual). O Custo Máx. acompanha mantendo a margem mandada (dado por energia).
    const padraoCusto = temFaixaCusto ? custoPadraoDaTecnica(objeto) : null;
    if (d.custoManual && objeto.energiaCombustao !== 'livre' && faixaCustoDoElemento(objeto.elemento)) {
        objeto.custoManual = true; // custo manual do Mestre: fica marcado (e visível no cartão), fora do padrão
        avisos.push('Custo manual (fora do custo padrão da categoria): só o Mestre aprova assim.');
    }
    let dCusto = d;
    if (padraoCusto) {
        const mandado = numero(d.custoValor, 0, 0, 1e15);
        if (mandado !== padraoCusto.custo && d.custoValor !== undefined && d.custoValor !== null && d.custoValor !== '') avisos.push(`Custo ajustado ao padrão de ${padraoCusto.faixa.rotulo} (${textoFaixa(padraoCusto.faixa)}): ${padraoCusto.custo}%.`);
        objeto.custoValor = padraoCusto.custo;
        const maxMandado = numero(d.custoValorMax, 0, 0, 100);
        const max = mandado <= 100 ? maxComMargem(padraoCusto.custo, mandado, maxMandado) : 0;
        if (max) dCusto = { ...d, custoValorMax: max };
    }
    anexarDadoPorAlvo(objeto, d, avisos);
    anexarSeBloqueado(objeto, d, avisos);
    anexarSemDefesa(objeto, d);
    anexarCustoEscalavel(objeto, dCusto, avisos, 'custoValor');
    // Técnica de dano sem dados, num elemento com teto: avisa o teto para ela preencher (o cartão mostra "0 de 50").
    const nivelDados = getNivelLimiteDados(objeto.elemento);
    if (!objeto.dadosExtraQtd && dadosLimitados.limite && (tipoMecanica === 'ataque' || tipoMecanica === 'saving')) {
        const sugestao = Math.max(1, Math.floor(dadosLimitados.limite / 10));
        avisos.push(`Sem dados de dano: o teto de ${nivelDados ? nivelDados.rotulo : objeto.elemento} é ${dadosLimitados.limite} (até ${sugestao}d10).`);
    }
    anexarEstadosReflexoSuporte(objeto, d, avisos);
    anexarAoAcertar(objeto, d, avisos);
    if (!objeto.nome) avisos.push('Falta o nome.');
    return { objeto, avisos, valido: !!objeto.nome };
}

export function normalizarItem(dados) {
    const d = dados || {};
    const avisos = [];
    const tipo = escolher(d.tipo, TIPOS_ITEM, 'arma', 'Tipo', avisos);
    const arma = tipo === 'arma';
    const raridade = escolher(chaveDaRaridade(d.raridade) || d.raridade, RARIDADES_ITEM, 'comum', 'Raridade', avisos);
    const padrao = dadoPadrao(raridade); // 🎲 o que não veio sai do padrão da mesa pela raridade (core/danoRaridade.js)
    const objeto = {
        nome: texto(d.nome, 120),
        tipo,
        elemento: 'Neutro',
        bonusTipo: escolher(d.bonusTipo, BONUS_ITEM, 'mult_dano', 'Bônus', avisos),
        bonusValor: String(numero(d.bonusValor, 0)),
        armaTipo: arma ? escolher(d.armaTipo, TIPOS_ARMA, 'espada', 'Tipo de arma', avisos) : '',
        raridade,
        dadosQtd: arma ? inteiro(d.dadosQtd, padrao.qtd, 1, 1000) : 0,
        dadosFaces: arma ? inteiro(d.dadosFaces, padrao.faces, 1, 1000) : 0,
        alcance: arma ? alcance(d.alcance) : 0,
        // Qualquer tipo de item guarda efeitos: os ATIVOS só valem com o toggle ligado, os PASSIVOS sempre que equipado.
        efeitos: normalizarEfeitos(d.efeitos, 'forca', avisos, 'Efeito ativo', [], { poderDireto: true }),
        efeitosPassivos: normalizarEfeitos(d.efeitosPassivos, 'evasiva', avisos, 'Efeito passivo', [], { poderDireto: true }),
        equipado: false,
    };
    if (arma) { anexarSemDefesa(objeto, d); anexarAoAcertar(objeto, d, avisos); }
    anexarEstadosReflexoSuporte(objeto, d, avisos, { reflexo: false });
    if (!objeto.nome) avisos.push('Falta o nome.');
    return { objeto, avisos, valido: !!objeto.nome };
}

export function normalizarTierList(dados, nomesConhecidos = []) {
    const avisos = [];
    const itens = (Array.isArray(dados?.ranks) ? dados.ranks : []).slice(0, 60);
    const vistos = new Set();
    const ranks = [];
    itens.forEach((r) => {
        const nome = texto(r?.nome, 80);
        if (!nome || vistos.has(nome)) return;
        const rank = IDS_RANKS.find(id => id === String(r?.rank || '').trim().toUpperCase());
        if (!rank) { avisos.push(`Rank "${r?.rank}" de ${nome} não existe; ignorado.`); return; }
        vistos.add(nome);
        ranks.push({ nome, rank });
    });
    const desconhecidos = ranks.filter(r => nomesConhecidos.length && !nomesConhecidos.includes(r.nome)).map(r => r.nome);
    if (desconhecidos.length) avisos.push(`Sem ficha/avatar na mesa: ${desconhecidos.join(', ')} (entram como entidade manual).`);
    return { objeto: { ranks }, avisos, valido: ranks.length > 0 };
}


// ---------- 🥋 Combos e Follow Ups (core/combos.js) ----------
// Buff de dano_dados com "quando": a condição entra na forma canônica; inválida descarta o buff (falha fechada, conta no aviso de descartados). Os demais passam como vieram.
function buffsComQuandoCanonico(lista) {
    return (Array.isArray(lista) ? lista : []).map((b) => {
        if (!b || typeof b !== 'object' || b.atributo !== ATRIBUTO_DANO_DADOS || b.quando === undefined || b.quando === null || b.quando === '') return b;
        const q = normalizarQuando(b.quando);
        return q === null ? null : { ...b, quando: q };
    });
}
const golpeComQuandoCanonico = (g) => (g && typeof g === 'object' ? { ...g, buffs: buffsComQuandoCanonico(g.buffs) } : g);
function contarBuffs(golpes) { return golpes.reduce((s, g) => s + (Array.isArray(g?.buffs) ? g.buffs.length : 0), 0); }

export function normalizarComboProposta(dados) {
    const avisos = [];
    const entrada = dados && typeof dados === 'object' ? dados : {};
    const brutoGolpes = [entrada.iniciador, ...(Array.isArray(entrada.passos) ? entrada.passos : [])];
    const combo = normalizarCombo({ ...entrada, id: undefined, iniciador: golpeComQuandoCanonico(entrada.iniciador), passos: (Array.isArray(entrada.passos) ? entrada.passos : []).map(golpeComQuandoCanonico) });
    const antes = contarBuffs(brutoGolpes);
    const depois = contarBuffs([combo.iniciador, ...combo.passos]);
    if (depois < antes) avisos.push(`${antes - depois} buff(s) inválido(s) ou acima do limite foram descartados.`);
    if ((Array.isArray(entrada.passos) ? entrada.passos.length : 0) > combo.passos.length) avisos.push(`O Combo aceita até ${LIMITES_COMBO.passos} golpes depois do iniciador; o resto foi cortado.`);
    const { id, ...objeto } = combo;
    const valido = !!(objeto.nome && objeto.iniciador.nome && objeto.passos.length > 0 && objeto.passos.every(p => p.nome));
    if (!valido) avisos.push('Um Combo precisa de nome, de um iniciador com nome e de ao menos um golpe com nome depois dele.');
    return { objeto, avisos, valido };
}

export function normalizarFollowUpProposta(dados) {
    const avisos = [];
    const entrada = dados && typeof dados === 'object' ? dados : {};
    const fu = normalizarFollowUp({ ...entrada, id: undefined, combosIds: [], niveis: (Array.isArray(entrada.niveis) ? entrada.niveis : []).map(golpeComQuandoCanonico) });
    const antes = (Array.isArray(entrada.niveis) ? entrada.niveis : []).reduce((s, n) => s + (Array.isArray(n?.buffs) ? n.buffs.length : 0), 0);
    const depois = fu.niveis.reduce((s, n) => s + n.buffs.length, 0);
    if (depois < antes) avisos.push(`${antes - depois} buff(s) inválido(s) ou acima do limite foram descartados.`);
    const { id, ...objeto } = fu;
    return { objeto, avisos, valido: !!objeto.nome };
}

const SCHEMA_GOLPE = {
    nome: { type: 'STRING' },
    tipo: { type: 'STRING', enum: TIPOS_GOLPE.map(t => t.id), description: 'livre = golpe sem vínculo; arma; habilidade; tecnica (Técnica Elemental); magia.' },
    acao: { type: 'STRING', enum: ACOES_GOLPE.map(a => a.id), description: 'Ação gasta pelo golpe: padrao (Ação), bonus (Ação Bônus) ou reacao.' },
    descricao: { type: 'STRING' },
};

// 👹 Ficha de NPC (core/npcSexta.js): identidade + números calibrados pelo grupo + listas normalizadas como as outras
// criações. `extras.medias` = médias do grupo (mediasDoGrupo); `extras.padrao` = o modelo de ficha do app.
export function normalizarNpc(dados, extras = {}) {
    const d = dados || {};
    const avisos = [];
    const ameaca = escolher(d.ameaca, IDS_AMEACAS_NPC, AMEACA_PADRAO, 'Ameaça', avisos);
    const url = texto(d.avatarUrl, 500);
    const listaDe = (v, normalizador, rotulo) => {
        const brutos = Array.isArray(v) ? v : [];
        if (brutos.length > MAX_LISTA_NPC) avisos.push(`${rotulo}: só os ${MAX_LISTA_NPC} primeiros entram (o resto, crie depois com alvo = o NPC).`);
        return brutos.slice(0, MAX_LISTA_NPC).map((item) => {
            const r = normalizador(item && typeof item === 'object' ? item : {});
            r.avisos.forEach(a => avisos.push(`${rotulo} "${r.objeto?.nome || '?'}": ${a}`));
            return r.valido ? r.objeto : null;
        }).filter(Boolean);
    };
    const { valores, calculados } = numerosDoNpc({
        ameaca,
        // Vitais vêm como aparecem na ficha (a ficha guarda x1000); atributos vêm como a base.
        explicitos: {
            ...(d.atributos && typeof d.atributos === 'object' ? d.atributos : {}),
            ...Object.fromEntries(Object.entries(d.vitais && typeof d.vitais === 'object' ? d.vitais : {}).map(([k, v]) => [k, Number(v) * FATOR_VITAIS_NPC])),
        },
        medias: extras.medias || {},
        padrao: extras.padrao || {},
    });
    if (calculados.length && !Object.keys(extras.medias || {}).length) avisos.push('Sem fichas de jogadores para comparar: os números saíram do modelo padrão x ameaça.');
    const objeto = {
        nome: texto(d.nome, MAX_NOME_NPC),
        ameaca,
        bio: {
            raca: texto(d.raca, 80), classe: texto(d.classe, 80), afiliacao: texto(d.afiliacao, 120), apelido: texto(d.apelido, 80),
            idade: texto(d.idade, 40), fisico: texto(d.fisico, 200), alinhamento: texto(d.alinhamento, 60),
        },
        aparencia: texto(d.aparencia, 1500),
        historia: texto(d.historia, 3000),
        elemento: texto(d.elemento, 40),
        avatar: /^https?:\/\//i.test(url) ? url : '',
        numeros: valores,
        calculados,
        poderes: listaDe(d.poderes, p => normalizarPoder(p, {}), 'Poder'),
        magias: listaDe(d.magias, normalizarMagia, 'Técnica'),
        itens: listaDe(d.itens, normalizarItem, 'Item'),
    };
    if (url && !objeto.avatar) avisos.push('O link da imagem não é http(s): ficou sem retrato.');
    if (!objeto.nome) avisos.push('Falta o nome.');
    return { objeto, avisos, valido: !!objeto.nome };
}

// 🔏 Marcas do golpe (core/marcas.js), como Selo: valem para Poderes, Técnicas e itens.
function comMarcas(r, dados) {
    if (!r || !r.objeto || !dados || dados.marcas === undefined) return r;
    const marcas = normalizarMarcas(dados.marcas);
    if (marcas.length) r.objeto.marcas = marcas;
    else if (Array.isArray(dados.marcas) && dados.marcas.length) r.avisos.push(`Marca(s) "${dados.marcas.join(', ')}" não existe(m): só ${IDS_MARCAS.join(', ')}.`);
    return r;
}

export function normalizarProposta(tipo, dados, extras = {}) {
    switch (tipo) {
        case 'combo': return normalizarComboProposta(dados);
        case 'followup': return normalizarFollowUpProposta(dados);
        case 'poder': return comMarcas(normalizarPoder(dados, extras), dados);
        case 'magia': return comMarcas(normalizarMagia(dados), dados);
        case 'item': return comMarcas(normalizarItem(dados), dados);
        case 'tierlist': return normalizarTierList(dados, extras.nomesConhecidos);
        case 'npc': return normalizarNpc(dados, extras);
        default: return { objeto: null, avisos: [`Tipo desconhecido: ${tipo}`], valido: false };
    }
}

// ⚖️ Comparação com o que o personagem já tem: avisa se ficou muito acima (ou barato demais).
export function avaliarEquilibrio(tipo, objeto, fichaAlvo) {
    const avisos = [];
    if (!objeto || !fichaAlvo) return avisos;
    const lista = (v) => (Array.isArray(v) ? v : (v && typeof v === 'object' ? Object.values(v) : [])).filter(Boolean);
    const dadosMedios = (qtd, faces) => (Number(qtd) || 0) * ((Number(faces) || 0) + 1) / 2;
    if (tipo === 'poder' || tipo === 'item') {
        const existentes = lista(tipo === 'poder' ? fichaAlvo.poderes : fichaAlvo.inventario)
            .map(p => dadosMedios(p.dadosQtd, p.dadosFaces)).filter(v => v > 0);
        const novo = dadosMedios(objeto.dadosQtd, objeto.dadosFaces);
        if (novo > 0 && existentes.length) {
            const maior = Math.max(...existentes);
            if (novo > maior * 1.5) avisos.push(`Dano médio ${novo.toFixed(1)} vs. o maior atual ${maior.toFixed(1)}: bem mais forte que o que o personagem já tem.`);
        }
        const efeitosGrandes = [...(objeto.efeitos || []), ...(objeto.efeitosPassivos || [])]
            .filter(e => ['mgeral', 'mabs', 'munico', 'mbase', 'mformas'].includes(e.propriedade) && Number(e.valor) >= 2);
        if (efeitosGrandes.length) avisos.push('Tem multiplicador de 2x ou mais: impacto grande no Poder Calculado.');
    }
    // Categoria especial ainda não liberada na Hierarquia da Alma: grava mesmo assim (o Mestre pode liberar depois), mas avisa.
    if (tipo === 'poder' && objeto.categoria && !categoriaLiberadaNaFicha(objeto.categoria, fichaAlvo)) {
        avisos.push(`Categoria ${objeto.categoria} não liberada para este personagem (Ficha > pág. 4 dos Marcados): o poder será gravado mesmo assim; libere a categoria na Hierarquia da Alma.`);
    }
    if (tipo === 'poder' && objeto.categoria !== 'forma' && objeto.dadosQtd > 0 && !objeto.custoPercentual) {
        avisos.push('Causa dano sem custo de energia.');
    }
    if (tipo === 'magia') {
        const existentes = lista(fichaAlvo.ataquesElementais).map(m => dadosMedios(m.dadosExtraQtd, m.dadosExtraFaces)).filter(v => v > 0);
        const novo = dadosMedios(objeto.dadosExtraQtd, objeto.dadosExtraFaces);
        if (novo > 0 && existentes.length && novo > Math.max(...existentes) * 1.5) avisos.push('Dados extras bem acima das outras Técnicas do personagem.');
        if (!objeto.custoValor && objeto.tipoMecanica === 'ataque') avisos.push('Técnica de ataque sem custo.');
    }
    return avisos;
}

// Listas da ficha que podem ter vindo do banco como objeto ({0:..,1:..}): moram em core/listaFirebase.js (leve) e são
// reexportadas aqui para quem já importava daqui.
export { anexarNaLista, removerDaLista } from './listaFirebase.js';

// Resumo curto pra cartões e pra lista de pendências do Mestre.
export function resumirProposta(tipo, objeto, { extras: comExtras = true } = {}) {
    const base = resumirBase(tipo, objeto);
    if (!comExtras) return base;
    const extras = descreverExtrasProposta(objeto);
    return extras.length ? `${base} · ${extras.join(' · ')}` : base;
}

function resumirBase(tipo, objeto) {
    if (!objeto) return '';
    if (tipo === 'poder') {
        const internas = Array.isArray(objeto.habilidades) ? objeto.habilidades.length : 0;
        return `${objeto.categoria} · ${resumirFormulaDeDano(objeto) || 'sem dano'} · custo ${objeto.custoPercentual}% · ${(objeto.efeitos || []).length + (objeto.efeitosPassivos || []).length} efeito(s)${internas ? ` · ${internas} habilidade(s) dentro` : ''}`;
    }
    if (tipo === 'magia') return `${objeto.elemento} · ${objeto.tipoMecanica} · ${objeto.dadosExtraQtd ? `${objeto.dadosExtraQtd}d${objeto.dadosExtraFaces}` : 'sem dados extras'} · custo ${objeto.custoValor}`;
    if (tipo === 'item') return `${objeto.tipo}${objeto.armaTipo ? ` (${objeto.armaTipo})` : ''} · ${objeto.raridade}${objeto.dadosQtd ? ` · ${objeto.dadosQtd}d${objeto.dadosFaces}` : ''}`;

    if (tipo === 'tierlist') return `${(objeto.ranks || []).length} personagem(ns) classificados`;
    if (tipo === 'npc') return resumirNpc(objeto);
    if (tipo === 'combo') return `${resumirCombo(objeto)} · ${objeto.passos.length + 1} golpes`;
    if (tipo === 'followup') return `${objeto.niveis.length} nível(is) · ${objeto.acoesPermitidas.map(a => (ACOES_GOLPE.find(x => x.id === a) || {}).rotulo).join('/')} · ${objeto.quando === 'combo' ? 'durante um Combo' : 'a qualquer momento'}`;
    return '';
}

// ---------- Declarações das ferramentas de criação (formato do Gemini) ----------
const EFEITOS_SCHEMA = {
    type: 'ARRAY',
    description: 'Efeitos numéricos: atributo + propriedade + valor.',
    items: {
        type: 'OBJECT',
        properties: {
            nome: { type: 'STRING' },
            atributo: { type: 'STRING', enum: ATRIBUTOS_EFEITO },
            propriedade: { type: 'STRING', enum: PROPRIEDADES_EFEITO, description: 'base = soma fixa; mbase/mgeral/mformas/mabs/munico = multiplicadores; reducaocusto (% de custo a menos; com escopo pol:yin/pol:yang/<elemento>/<categoria> vale só nas técnicas daquele elemento); regeneracao; bonus_acerto; elemento_inato; furia_berserker; cura_percentual (no atributo vida: % somada direto na cura recebida; +50 = +50%, "cura x4" = 300, "cura x32" = 3100).' },
            valor: { type: 'NUMBER', description: 'Número do efeito. ca = soma N à Evasiva E à Resistência ("+2 de CA" = um efeito só, ca base 2). Para o atributo dano_dados use valor 0 e preencha "dado". evasao = % do dano que some para quem esquivou mal de um golpe em ÁREA (Evasão = 50). adaptacao_tipo = % de resistência que cada golpe recebido na luta dá contra os próximos do mesmo tipo; adaptacao_tipo_teto = até quantos % ela chega (sem ele, 50). poder_do_golpe = % a mais no Poder só do golpe (o dano cresce pela Disputa de Poder; "técnicas de Aura +50%" = 50 com quando golpe_energia:aura; dobro = 100). golpe_repetido = quem repete o mesmo golpe contra mim rola com N desvantagens. instinto_superior = quem me ataca rola com N desvantagens (não vale contra Poder muito superior). sistema_nervoso = 1 a 3 Nervos por inimigo (com o Instinto Superior). sistema_nervoso_livre, sem_nervos, nervos_sem_controle, engana_instinto, instinto_incapacitado, concentrar_bonus e concentrar_livre = 1. converter_elemento = 1, com escopo = elemento em que o golpe recebido vira. dominio_elemental = níveis (1 a 10) que o Domínio do elemento do escopo sobe enquanto ligado. elemento_no_corpo = 1 (2 = Verdadeiro): envolto no elemento do escopo. imbuir_arma = % dos dados da técnica elemental que fica na arma (imbuir_arma_turnos = por quantos turnos). expertise = 1 proficiente, 2 expertise (escopo teste:<perícia ou atributo>). dificil_de_detectar = N desvantagens para me perceber. esconder_<energia>, ver_energia_escondida e imune_sneak = 1. desviar_projetil = dificuldade do teste de Destreza. ajudar_bonus = Ajudar vira Ação Bônus; o valor é o alcance em quadrados de 1,5 m. reacao_sempre + propriedade redirecionar = joga o golpe em alguém ao lado (valor = alcance em quadrados). reacao_sempre + propriedade contra_cancelar = contra-ataca ANTES do golpe e, se acertar, o cancela (gasta a Reação; contra_cancelar_livre = não gasta; valor 0).' },
            dado: { type: 'STRING', description: 'SÓ para atributo dano_dados (bônus de DADO no dano rolado do golpe; propriedade base): o dado no formato NdM, ex.: "20d6". Multiplicadores x N continuam só no Poder: não use dano_dados para eles.' },
            quando: { type: 'STRING', description: 'Opcional: condição para o efeito valer. sempre (padrão), em_combate, empunhando_arma, empunhando_arma:<tipo, ex.: espada>, alvo_com_estado:<id do estado, ex.: surpreso>, alvo_vida_abaixo:<%>, alvo_com_debuff (alvo com algum estado negativo), combos_finalizados:<N> (o portador finalizou ao menos N Combos), primeiro_ataque_do_turno, ataque_com_vantagem (o golpe foi rolado com vantagem), sneak_attack (Sneak Attack/Ataque Furtivo: com vantagem, ou sempre na Classe Assassino), alvo_nao_agiu (o alvo ainda não teve turno neste combate), nao_me_movi (não andei neste turno), ataque_surpresa (só em desvantagem_atacante: sou atacado sem perceber), golpe_energia:<mana|aura|chakra|corpo> (golpe que gasta essa energia), golpe_corpo_a_corpo, golpe_a_distancia, aliados_em_campo:<N>[:afiliacao=texto|raca=texto|classe=texto] (ao menos N aliados na cena ativa).' },
            escopo: { type: 'STRING', description: 'Opcional, para vantagem/desvantagem/piso_d20: ataque, teste, teste:<perícia ou atributo, ex.: intuicao> ou tudo. Para reducao_dano (em %, 100 = imune) e reducao_dano_fixa (pontos negados por golpe): contra qual dano vale, vazio = todo dano; um elemento (ex.: fogo), uma categoria inteira (cat:elementos-basicos, cat:elementos-avancados, cat:elementos-primordiais...), dano:<tipo, ex.: cortante>, pol:yin|yang|neutro, ou categoria e polaridade juntas (cat:elementos-primordiais&pol:yin). Para reducaocusto: o elemento/categoria/polaridade das técnicas. Para amplificar/amplificar_status: pasta:<pasta>, poder:<nome> ou nome:<começo do nome>. Para vantagem_garantida: como a vantagem.' },
            escalaContador: { type: 'OBJECT', description: 'Opcional: o efeito ganha fator x o valor de um contador EXISTENTE da ficha (soma: valor + fator x contador).', properties: { contadorId: { type: 'STRING' }, fator: { type: 'NUMBER' } } },
            escalaAliados: { type: 'OBJECT', description: 'Opcional: o efeito ganha fator x o número de aliados na CENA ATIVA (soma). filtro opcional "afiliacao=texto", "raca=texto" ou "classe=texto".', properties: { fator: { type: 'NUMBER' }, filtro: { type: 'STRING' } } },
            escalaMovimento: { type: 'OBJECT', description: 'Opcional: o efeito ganha fator x quadrados percorridos no turno (só em combate), COM teto obrigatório de quadrados contados (1 a 100). Em dano_dados o dado do efeito vale POR quadrado. Atributos: dano_dados, acerto, ca, evasiva, resistencia, dano.', properties: { fator: { type: 'NUMBER' }, max: { type: 'NUMBER' } } },
            valeParaInimigos: { type: 'BOOLEAN', description: 'Opcional: true para o efeito ser PENALIDADE (valor negativo) dos inimigos do portador na cena ativa (só ca, evasiva, resistencia, acerto). Combine com quando estado_em_campo:<id do estado, ex.: presa>.' },
            valeParaAliados: { type: 'BOOLEAN', description: 'Opcional: true para o efeito valer também para os aliados na cena ativa (só atributos de ataque: acerto, vantagem, margem_critico, dano_dados...).' },
        },
        required: ['atributo', 'propriedade', 'valor'],
    },
};
// Os mesmos efeitos com o ⚡ Poder Direto (só Poderes e Itens; nos buffs de Combo ele não faria nada).
const EFEITOS_SCHEMA_PODER = {
    ...EFEITOS_SCHEMA,
    description: `${EFEITOS_SCHEMA.description} poder_direto = multiplica o Poder do Scouter (só com propriedade multiplicadora). O valor é o próprio N de xN ("x400 no Poder Direto pelo MP de Formas" = {"atributo":"poder_direto","propriedade":"mformas","valor":400}).`,
    items: { ...EFEITOS_SCHEMA.items, properties: { ...EFEITOS_SCHEMA.items.properties, atributo: { type: 'STRING', enum: ATRIBUTOS_EFEITO_PODER } } },
};
const SE_BLOQUEADO_SCHEMA = { type: 'OBJECT', description: 'Opcional: golpe que ainda machuca quem o BLOQUEIA; dano = % que passa (metade = 50).', properties: { dano: { type: 'NUMBER' }, efeitos: { type: 'STRING', enum: EFEITOS_SE_BLOQUEADO.map(e => e.id) } }, required: ['dano'] };
const ALVO_SCHEMA = { type: 'STRING', description: 'Personagem que recebe (vazio = quem está pedindo). Jogadores só podem pedir para si.' };

// Gatilhos (core/gatilhos.js): o schema espelha o vocabulário REAL; o que não fechar é descartado por normalizarGatilhos.
const PROPS_ACAO_GATILHO = {
    tipo: { type: 'STRING', enum: ACOES_GATILHO.map(a => a.id) },
    modo: { type: 'STRING', description: 'curar/danoEmSi: fixo | percMax | percAtual; curar no fimDeLuta: percDanoDaLuta. danoNoAtacante: percDanoRecebido | fixo. restaurarEnergia (energia, valor): fixo | percMax | percDanoRecebido. perderAcoes (acao, valor). estadoNoAtacante (estado, stacks, duracao) e debuffNoAtacante (atributo evasiva|resistencia|acerto|cd, valor, duracao em turnos dele) agem em quem me atacou (eventos atingido e inimigoErrou). buff: turnos | combate | permanente. ganhoPermanente: somar (linear) | multiplicar (composto: multiplica o Poder atual por 1+%/100); sempre junto de unidade:"percentual" (sem modo nem unidade o valor é bruto, formato antigo).' },
    valor: { type: 'NUMBER' }, percMax: { type: 'NUMBER', description: 'definirVida: % da Vida máxima (use valor OU percMax).' },
    nome: { type: 'STRING' }, tipoEscudo: { type: 'STRING', enum: ['escudo', 'vidaTemporaria'] },
    atributo: { type: 'STRING', description: 'buff: atributo do efeito.' }, duracao: { type: 'INTEGER', description: 'buff: turnos (1 a 20). aplicarEstado: turnos que o estado dura (1 a 99), omita se for até remover.' },
    duracaoTurnos: { type: 'INTEGER', description: 'imunidadeTotal: turnos (1 a 10).' }, texto: { type: 'STRING', description: 'mensagem.' },
    id: { type: 'STRING', description: 'contador: id do contador existente na ficha.' }, op: { type: 'STRING', enum: OPS_CONTADOR_ACAO }, sorteio: { type: 'STRING', description: 'contador: "NdM".' },
    estado: { type: 'STRING', description: `aplicarEstado/removerEstado. Ids: ${ESTADOS.map(e => e.id).join(', ')}.` }, stacks: { type: 'INTEGER' },
    poderId: { type: 'STRING', description: 'ligarPoder/desligarPoder.' }, energia: { type: 'STRING', enum: ['mana', 'aura', 'chakra', 'corpo', 'todas'], description: 'restaurarEnergia.' },
    acao: { type: 'STRING', enum: ACOES_QUE_PERDE, description: 'perderAcoes.' },
    followUpId: { type: 'STRING', description: 'oferecerFollowUp: id OU nome de um Follow Up que já existe na ficha (FUA oferecido: o jogador aceita ou recusa e rola o golpe; a ação nunca ataca sozinha).' },
    custoReducaoPct: { type: 'NUMBER', description: 'oferecerFollowUp: redução (%) do custo de energia do golpe oferecido (0 a 100; 100 = sem custo). Omita se não houver.' },
    semCusto: { type: 'BOOLEAN', description: 'oferecerFollowUp: true = o golpe não gasta energia (o mesmo que custoReducaoPct 100).' },
    naoGeraOutro: { type: 'BOOLEAN', description: 'oferecerFollowUp: true = o golpe oferecido não gera outro Follow Up.' },
    duracaoGanho: { type: 'STRING', enum: ['permanente', 'combate'], description: 'ganhoPermanente: "combate" quando o texto disser durante o combate / até o fim da luta / temporário (zera no fim da luta); senão "permanente" (ou omita).' },
    unidade: { type: 'STRING', enum: ['percentual', 'bruto'], description: 'ganhoPermanente: use "percentual" (valor = % de Poder, ex.: +2% = 2); "bruto" só para o formato antigo.' }, deContador: { type: 'OBJECT', description: 'ganhoPermanente a partir de um contador: ganho no Poder Calculado = valor atual do contador x fator, em % quando unidade percentual (use isto OU valor).', properties: { id: { type: 'STRING', description: 'nome do contador' }, fator: { type: 'NUMBER' }, zerar: { type: 'BOOLEAN', description: 'zerar o contador depois' } } },
};
const GATILHOS_SCHEMA = {
    type: 'ARRAY',
    description: `Regras "quando X, faça Y" (até ${LIMITE_GATILHOS_POR_FONTE}). Chegam OPCIONAIS e DESARMADOS (você NÃO decide modo nem armado). Eventos: ${EVENTOS_GATILHO.map(e => e.id).join(', ')}. anularDano só em danoQueZeraria. Limite por turno | cena | descanso ("1 vez por combate" = cena; "luta" não existe). Ex.: [{"nome":"Volta das cinzas","evento":{"tipo":"danoQueZeraria"},"limite":{"max":1,"por":"cena"},"acoes":[{"tipo":"definirVida","valor":1},{"tipo":"imunidadeTotal","duracaoTurnos":1}]}]`,
    items: {
        type: 'OBJECT',
        properties: {
            nome: { type: 'STRING' }, notas: { type: 'STRING' },
            evento: { type: 'OBJECT', properties: { tipo: { type: 'STRING', enum: EVENTOS_GATILHO.map(e => e.id) }, de: { type: 'NUMBER', description: 'vidaAbaixoDe: % maior da faixa.' }, ate: { type: 'NUMBER', description: 'vidaAbaixoDe: % menor da faixa.' }, nivel: { type: 'STRING', enum: [...NIVEIS_ACERTO, FALHA_CRITICA], description: 'acertou/atingido; errou/inimigoErrou só aceitam falha_critica (1 natural no d20).' }, poderId: { type: 'STRING', description: 'poderLigou/poderDesligou (vazio = este Poder; "qualquer").' }, contadorId: { type: 'STRING' }, op: { type: 'STRING', enum: OPS_CONTADOR_EVENTO }, valor: { type: 'NUMBER' }, armaTipo: { type: 'STRING', description: 'armaTrocada: tipo da arma equipada (ex.: espada, arco); vazio = qualquer arma.' } }, required: ['tipo'] },
            condicoes: { type: 'ARRAY', items: { type: 'STRING' }, description: 'vida_maior_que:N, vida_menor_que:N, golpe_recebido:<elemento ou dano:tipo> (só atingido/danoQueZeraria), em_combate, empunhando_arma[:tipo], alvo_com_estado:<id>, eu_com_estado:<id> (o próprio portador), alvo_vida_abaixo:<%>, alvo_com_debuff, combos_finalizados:<N>, primeiro_ataque_do_turno, aliados_em_campo:<N>[:afiliacao=texto|raca=texto|classe=texto].' },
            limite: { type: 'OBJECT', properties: { max: { type: 'INTEGER' }, por: { type: 'STRING', enum: PERIODOS_GATILHO.map(p => p.id) } } },
            acoes: {
                type: 'ARRAY', description: `Até ${LIMITE_ACOES_POR_GATILHO} ações. rolarTabela: {"tipo":"rolarTabela","dado":"1d6","resultados":[{"ate":3,"texto":"...","acoes":[...]}]} (até ${LIMITE_LINHAS_TABELA} faixas, "ate" crescente). pedirEscolha: {"tipo":"pedirEscolha","pergunta":"...","opcoes":[{"texto":"...","acoes":[...]}]} (2 a ${LIMITE_OPCOES_ESCOLHA} opções).`,
                items: { type: 'OBJECT', properties: { ...PROPS_ACAO_GATILHO, dado: { type: 'STRING', description: 'rolarTabela: "NdM".' }, resultados: { type: 'ARRAY', items: { type: 'OBJECT', properties: { ate: { type: 'INTEGER' }, texto: { type: 'STRING' }, acoes: { type: 'ARRAY', items: { type: 'OBJECT', properties: PROPS_ACAO_GATILHO, required: ['tipo'] } } } } }, pergunta: { type: 'STRING', description: 'pedirEscolha: a pergunta.' }, opcoes: { type: 'ARRAY', items: { type: 'OBJECT', properties: { texto: { type: 'STRING' }, acoes: { type: 'ARRAY', items: { type: 'OBJECT', properties: PROPS_ACAO_GATILHO, required: ['tipo'] } } } } } }, required: ['tipo'] },
            },
        },
        required: ['nome', 'evento', 'acoes'],
    },
};

// 🧩 Habilidades de dentro de um Poder (core/habilidadesPoder.js): o Sharingan e as habilidades dele, uma transformação e as
// técnicas que ela libera… Ao aplicar, cada uma vira um item do Grimório que exige o Poder ligado.
const HABILIDADES_INTERNAS_SCHEMA = {
    type: 'ARRAY',
    description: `Habilidades DE DENTRO deste Poder (até ${LIMITE_HABILIDADES}), uma por item, com o NOME ORIGINAL: o que o Poder libera para usar `
        + '(ex.: Sharingan → Genjutsu, Ver Fraquezas, Cópia Perfeita). Bônus que valem enquanto o Poder está ligado NÃO entram aqui: vão em '
        + 'efeitos/efeitosPassivos do Poder. Ao aplicar, cada habilidade vira um item do Grimório que precisa do Poder ligado. '
        + 'EDITANDO um Poder da ficha (editar): mande só as habilidades que entram ou mudam, pelo nome (só os campos que mudam; o resto fica); '
        + 'para tirar, removerHabilidades.',
    items: {
        type: 'OBJECT',
        properties: {
            nome: { type: 'STRING' },
            nomeAtual: { type: 'STRING', description: 'Só ao EDITAR um Poder da ficha, para RENOMEAR: o nome que a habilidade tem agora (nome = o novo).' },
            descricao: { type: 'STRING', description: `O texto da habilidade, completo (até ${LIMITE_DESCRICAO_HABILIDADE} caracteres).` },
            tipo: { type: 'STRING', enum: TIPOS_HABILIDADE.map(t => t.id), description: 'Ação gasta ao usar; passiva = sempre vale, sem botão de usar.' },
            efeitoMesa: { type: 'STRING', description: `O que o app não calcula, em uma frase (até ${LIMITE_EFEITO_MESA} caracteres): sai no aviso de uso para o Mestre resolver. Ex.: "Mostra ao usuário a faixa de vida do alvo (Saudável a Muito mal)".` },
            dano: { type: 'OBJECT', description: 'Dano ao usar nos alvos. valor = número ou dados ("2d10", "4d10+20"); atributo somado (+ Sab) não cabe: diga no efeitoMesa.', properties: { valor: { type: 'STRING' }, elemento: { type: 'STRING' }, tiposDano: { type: 'ARRAY', items: { type: 'STRING', enum: TIPOS_DANO.map(t => t.id) }, description: 'psiquico = Genjutsu.' }, verdadeiro: { type: 'BOOLEAN' }, proporcional: { type: 'BOOLEAN', description: 'Só com poucos dados: cada ponto rolado tira uma fração (0,5%) da Vida do alvo. Sem isso, o dano é o número rolado.' } }, required: ['valor'] },
            estados: ESTADOS_SCHEMA,
            suporte: SUPORTE_SCHEMA,
            suporteEmMim: { type: 'BOOLEAN', description: 'Só com suporte: vale em quem usa, não nos alvos.' },
            alvo: { type: 'STRING', enum: ALVOS_HABILIDADE.map(a => a.id), description: 'Só com dano, estados ou suporte: si, um ou varios.' },
            maxAlvos: { type: 'INTEGER', description: `Só com alvo varios (1 a ${LIMITE_ALVOS_HABILIDADE}).` },
            genjutsu: { type: 'OBJECT', description: 'Só se a habilidade é uma ilusão (Genjutsu): cria a ilusão no app.', properties: { rank: { type: 'INTEGER', description: `${RANK_GENJUTSU_MIN} a ${RANK_GENJUTSU_MAX}.` }, sentidos: { type: 'ARRAY', items: { type: 'STRING', enum: SENTIDOS.map(x => x.id) } }, concentracao: { type: 'BOOLEAN', description: 'true = sutil: só percebe quem se concentrar.' } } },
            dados: { type: 'STRING', description: 'Dado rolado ao usar, sem efeito automático (ex.: "1d20").' },
            custo: { type: 'OBJECT', description: 'Energia gasta ao usar.', properties: { modo: { type: 'STRING', enum: ['fixo', 'percMax'] }, valor: { type: 'NUMBER' }, energia: { type: 'STRING', enum: ['mana', 'aura', 'chakra', 'corpo'] } } },
            usosMax: { type: 'INTEGER', description: 'Usos (1 a 99). Omita se ilimitada.' },
            usosPor: { type: 'STRING', enum: ['cena', 'descanso'] },
            recargaTurnos: { type: 'STRING', description: 'Turnos de espera entre usos (1 a 99) ou dado ("1d4+1").' },
            semPoderLigado: { type: 'BOOLEAN', description: 'true se dá para usar com o Poder desligado.' },
            secreta: { type: 'BOOLEAN', description: 'true para não anunciar o uso no feed (só o Mestre vê).' },
            anula: { type: 'OBJECT', description: `Anula no ALVO, até o próximo turno dele: habilidade = uma habilidade/Técnica dele (não liga nem conta); atributo = um atributo (${ATRIBUTOS_ANULAVEIS.map(a => a.rotulo).join(', ')}) fica só com a base, sem bônus nem multiplicadores. Quem usa escolhe qual na hora.`, properties: { habilidade: { type: 'BOOLEAN' }, atributo: { type: 'BOOLEAN' } } },
            invoca: { type: 'OBJECT', description: `Cria cópias de quem usa no Mapa (clones, sombras), ao lado dele; o alvo escolhido é o alvo delas. quantidade = dado ou número (até ${MAX_INVOCACOES}).`, properties: { quantidade: { type: 'STRING', description: '"1d4" ou "3".' }, nome: { type: 'STRING', description: 'Ex.: Sombra.' }, invisivel: { type: 'BOOLEAN' }, imunidade: { type: 'STRING', enum: IMUNIDADES_INVOCACAO.map(i => i.id), description: 'exceto_selo = imunes a qualquer golpe, menos os com marca Selo.' } } },
        },
        required: ['nome'],
    },
};

// O que o uso direto e a entrada numa Expansão aplicam: versão curta dos campos das habilidades de dentro de um Poder (o esquema vai
// em toda mensagem da Sexta; teste para resistir a um estado se ajusta depois no formulário).
const ESTADOS_CURTO_SCHEMA = { type: 'ARRAY', description: 'Estados que os alvos recebem.', items: { type: 'OBJECT', properties: { id: { type: 'STRING', enum: ESTADOS.map(e => e.id) }, stacks: { type: 'INTEGER', description: `1 a ${MAX_STACKS}.` }, duracao: { type: 'STRING', description: 'Turnos ou dado; omita se não tiver prazo.' } }, required: ['id'] } };
const camposDoUso = (nomes) => ({ ...Object.fromEntries(nomes.map(k => [k, HABILIDADES_INTERNAS_SCHEMA.items.properties[k]])), estados: ESTADOS_CURTO_SCHEMA });
const DIRETO_SCHEMA = { type: 'OBJECT', description: 'Só com uso direto: o que acontece com os alvos ao usar. Editando, mande só o que muda (null tira).', properties: { ...camposDoUso(['dano', 'suporte', 'suporteEmMim', 'alvo', 'maxAlvos', 'efeitoMesa', 'secreta', 'invoca']), empurrao: { type: 'INTEGER', description: `Casas que empurra o alvo (1 a ${EMPURRAO_MAXIMO}).` } } };
const ENTRADA_EXPANSAO_SCHEMA = { type: 'OBJECT', description: 'O que cada inimigo sofre, uma vez, ao entrar.', properties: camposDoUso(['dano', 'efeitoMesa']) };

// O mesmo `aoAcertar` de propor_habilidade (explicado lá), para Técnicas e armas sem repetir o texto inteiro.
const AO_ACERTAR_CURTO_SCHEMA = { type: 'ARRAY', description: 'O que acontece quando o golpe acerta: mesmo formato do aoAcertar de propor_habilidade. Ex.: roubo de vida = [{"tipo":"curarAtacante","modo":"percMax","valor":5}]. Em item, só arma.', items: { type: 'OBJECT', properties: { tipo: { type: 'STRING' }, modo: { type: 'STRING' }, valor: { type: 'NUMBER' }, energia: { type: 'STRING' }, atributo: { type: 'STRING' }, duracao: { type: 'INTEGER' }, roubar: { type: 'BOOLEAN' }, fator: { type: 'NUMBER' }, empilha: { type: 'BOOLEAN' }, apenasCritico: { type: 'BOOLEAN' } }, required: ['tipo'] } };
export const DECLARACOES_CRIACAO = [
    {
        name: 'propor_habilidade',
        description: 'Prepara uma Habilidade, Poder ou Forma no formato do Grimório. NÃO grava: vira um cartão para o Mestre aplicar (ou o jogador mandar para aprovação). '
            + 'Poder com várias partes (um olho como o Sharingan, uma transformação, uma linhagem): UM cartão do Poder, com os bônus de quando está ligado nos efeitos e cada parte que se usa em `habilidades`.',
        parameters: {
            type: 'OBJECT',
            properties: {
                alvo: ALVO_SCHEMA,
                categoria: { type: 'STRING', enum: IDS_CATEGORIA_PODER, description: 'habilidade, forma ou poder; ocular = Poderes Oculares (olhos/dojutsu: Sharingan, Rinnegan, Byakugan); infinity = manipulação conceitual absoluta; singularidade = anomalia máxima irrepetível (impossível de copiar); expansao = Expansão de Domínio; habilidadeRaca = Habilidade de Raça (depende da Raça do personagem; só o Mestre concede). Só use ocular/infinity/singularidade/habilidadeRaca se o pedido deixar claro.' },
                nome: { type: 'STRING' },
                marcas: { type: 'ARRAY', items: { type: 'STRING', enum: IDS_MARCAS }, description: 'selo = técnica de Selo (Fuuinjutsu): o golpe dela atinge quem só cai com selos.' },
                descricao: { type: 'STRING' },
                vertente: { type: 'STRING', enum: VERTENTES_PODER.filter(Boolean), description: 'Vazio = Padrão. Use Elemental para ter elemento.' },
                elemento: { type: 'STRING', description: 'Só com vertente Elemental. Ex.: Fogo, Raio, Gelo, Luz, Trevas.' },
                elementosAfetados: { type: 'STRING' },
                dadosQtd: { type: 'INTEGER' }, dadosFaces: { type: 'INTEGER' },
                dadosExtra: { type: 'ARRAY', description: 'Outros tipos de dado rolados JUNTO com dadosQtd/dadosFaces (ex.: "100d4+25d10" = dadosQtd 100, dadosFaces 4, dadosExtra [{"qtd":25,"faces":10}]). Omita se houver só um tipo de dado.', items: { type: 'OBJECT', properties: { qtd: { type: 'INTEGER' }, faces: { type: 'INTEGER' } }, required: ['qtd', 'faces'] } },
                seBloqueado: SE_BLOQUEADO_SCHEMA,
                ...SEM_DEFESA_SCHEMA,
                dadoPorAlvo: { type: 'STRING', description: 'Opcional: dado somado por alvo atingido ALÉM do primeiro num ataque de Área ("o dano aumenta em 2d6 por inimigo afetado" = "2d6").' },
                statusFatores: { type: 'OBJECT', description: 'N x o valor EXIBIDO do atributo, SÓ no dano ("3*dex+3*PM" = {"destreza":3,"inteligencia":3}). Chaves: forca, destreza, inteligencia, sabedoria, energiaEsp, carisma, stamina, constituicao. Termos que você não sabe mapear (ex.: "att"): NÃO invente, deixe em notasIA.' },
                custoPercentual: { type: 'NUMBER', description: '% de energia gasta ao usar.' },
                custoPercentualMax: { type: 'NUMBER', description: 'Opcional: custo máximo em %, quando a habilidade tem uma faixa ("10% ~ 30%" = 10 e 30).' },
                dadoPorCusto: { type: 'OBJECT', description: 'Opcional: dado somado a cada N% de energia gastos ACIMA do custo mínimo ("a cada 1% de energia gasta a mais, +1d10" = {"dado":"1d10","cada":1}); exige custo máximo.', properties: { dado: { type: 'STRING' }, cada: { type: 'NUMBER' } }, required: ['dado'] },
                alcance: { type: 'NUMBER' }, area: { type: 'NUMBER' },
                tipoAcao: { type: 'STRING', enum: ['acao', 'bonus', 'reacao', 'movimento', 'livre'], description: 'Ação gasta ao usar (vazio = automático).' },
                notasIA: { type: 'STRING', description: 'Regras que não cabem nos campos (condições, usos, gatilhos), em frases curtas.' },
                aoAcertar: { type: 'ARRAY', description: 'O que acontece quando o golpe atinge e causa Dano (até 6): em QUEM ACERTOU (curarAtacante, energiaAtacante) ou no ALVO personagem (drenarEnergiaAlvo; debuffAlvo = reduz Evasiva/Resistência/Acerto do alvo por alguns turnos dele; estenderDebuffAlvo = os debuffs que ele já tem duram mais `valor` turnos; repetirDanoAlvo = `valor`% do dano volta no próximo turno dele; executarAlvo = cai a 0 se sobrar com `valor`% da Vida máxima ou menos). Ex.: [{"tipo":"curarAtacante","modo":"percMax","valor":5},{"tipo":"debuffAlvo","atributo":"evasiva","valor":3,"duracao":2,"empilha":true}].', items: { type: 'OBJECT', properties: { tipo: { type: 'STRING', enum: ['curarAtacante', 'energiaAtacante', 'drenarEnergiaAlvo', 'debuffAlvo', 'reduzirCuraAlvo', 'estenderDebuffAlvo', 'repetirDanoAlvo', 'executarAlvo'] }, fator: { type: 'NUMBER', description: 'Só reduzirCuraAlvo: fator da cura do alvo (0.01 a 1; 0.5 = metade). Use duracao (turnos do alvo). valor pode ficar fora.' }, atributo: { type: 'STRING', enum: ['evasiva', 'resistencia', 'acerto', 'cd'], description: 'Só debuffAlvo: o que o alvo perde (resistencia = save; cd = CD das habilidades dele). valor = pontos perdidos.' }, duracao: { type: 'INTEGER', description: 'Só debuffAlvo: turnos do alvo (1 a 20).' }, empilha: { type: 'BOOLEAN', description: 'Só debuffAlvo: cada golpe soma um debuff novo.' }, maximo: { type: 'NUMBER', description: 'Só debuffAlvo com empilha: teto do acúmulo em pontos (ex.: valor 5 e maximo 15 = para em -15).' }, roubar: { type: 'BOOLEAN', description: 'Só drenarEnergiaAlvo: quem acertou recebe exatamente o que saiu do alvo.' }, modo: { type: 'STRING', enum: ['fixo', 'percAtual', 'percMax'], description: 'fixo = valor na escala exibida (como o Dano); percAtual = % do valor atual; percMax = % do máximo.' }, valor: { type: 'NUMBER' }, energia: { type: 'STRING', enum: ['mana', 'aura', 'chakra', 'corpo'], description: 'Só com energiaAtacante e drenarEnergiaAlvo.' }, apenasCritico: { type: 'BOOLEAN' } }, required: ['tipo'] } },
                empurrao: { type: 'INTEGER', description: `Casas que o golpe empurra quem for atingido (1 a ${EMPURRAO_MAXIMO}); o Mestre confirma no Mapa. Omita se não empurra.` },
                arremesso: { type: 'OBJECT', description: 'Só com empurrao: {"puxa":true} para PUXAR em vez de empurrar.', properties: { puxa: { type: 'BOOLEAN' } } },
                usosMax: { type: 'INTEGER', description: 'Quantas vezes pode ser ligada (1 a 99). Omita se for ilimitada.' },
                custoPorTurno: { type: 'ARRAY', description: 'Energia cobrada no início de cada turno enquanto o Poder está ligado; um item por energia (ex.: 10% de corpo e 10% de aura = 2 itens). Omita se não houver.', items: { type: 'OBJECT', properties: { modo: { type: 'STRING', enum: ['fixo', 'percMax'] }, valor: { type: 'NUMBER' }, energia: { type: 'STRING', enum: ['mana', 'aura', 'chakra', 'corpo'] } } } },
                cobrarAoAtivar: { type: 'BOOLEAN', description: 'true se o custo por turno também é cobrado UMA vez ao ligar/ativar (ex.: Portões, Instinto). Só com custoPorTurno. Omita se não.' },
                danoVerdadeiro: { type: 'BOOLEAN', description: 'true se o dano deste Poder é Dano Verdadeiro (ignora resistências e imunidades). Omita se não for.' },
                escudoAoLigar: { type: 'OBJECT', description: 'Barreira/escudo/vida temporária que o Poder cria ao ser ligado e some ao desligar (ex.: Domo Gélido com 1600). Omita se não houver.', properties: { nome: { type: 'STRING' }, valor: { type: 'NUMBER', description: 'Pontos de vida da barreira (escala do dano).' }, tipo: { type: 'STRING', enum: ['escudo', 'vidaTemporaria'] } }, required: ['nome', 'valor'] },
                recargaTurnos: { type: 'STRING', description: 'Turnos do dono a esperar para usar de novo: 1 a 99 ou dado ("1d4+1"). Omita se não houver.' },
                reutilizacao: { type: 'OBJECT', description: `O golpe é reusado SEM pagar o custo de novo. Por nº de alvos atingidos: {"porAlvos":{"1":5,"2":3,"3":2}} (5 reusos se acertar 1 alvo, 3 se 2, 2 se 3 ou mais). Por chance: {"chance":50,"max":3,"extra":"50d4"} (cada reuso só ocorre com 50% de chance, até 3, somando o dado extra ao dano de cada reuso; \"extra\" opcional). Máx. ${LIMITE_REUSOS} reusos. Use só um dos dois modos; omita se não houver reuso.`, properties: { porAlvos: { type: 'OBJECT', description: 'Chave = nº de alvos atingidos ("1","2","3"...), valor = quantos reusos.' }, chance: { type: 'NUMBER', description: '% de chance de cada reuso (1 a 100).' }, max: { type: 'INTEGER', description: `Máximo de reusos (1 a ${LIMITE_REUSOS}).` }, extra: { type: 'STRING', description: 'Dado somado ao dano de cada reuso, formato NdM (opcional).' } } },
                gatilhos: GATILHOS_SCHEMA,
                auraTurno: { type: 'OBJECT', description: 'Opcional: enquanto ligada, cria uma área que acompanha o personagem e age, sem teste de acerto, em quem COMEÇA O TURNO dentro ("aura de 3 casas: 7d10 por turno", "o inimigo dentro perde 10% de mana por turno para o usuário"). Precisa de dano, estados ou dreno (a fixa pode só marcar o lugar).', properties: { raio: { type: 'INTEGER', description: `Casas (1 a ${RAIO_AURA_MAX}).` }, alvos: { type: 'STRING', enum: ALVOS_AURA.map(a => a.id) }, dano: { type: 'OBJECT', properties: { valor: { type: 'STRING', description: 'Ex.: 7d10+20 ou 300.' }, elemento: { type: 'STRING' }, proporcional: { type: 'BOOLEAN', description: 'Só com poucos dados: cada ponto tira uma fração da Vida do alvo.' } }, required: ['valor'] }, estados: ESTADOS_SCHEMA, dreno: { type: 'OBJECT', properties: { energia: { type: 'STRING', enum: ENERGIAS_AURA }, pct: { type: 'NUMBER', description: '% do máximo do alvo.' }, roubar: { type: 'BOOLEAN', description: 'true = a energia vai para o usuário.' } }, required: ['energia', 'pct'] }, fixa: { type: 'BOOLEAN', description: 'true = fica parada onde abriu (bolha, rastro, objeto no chão).' }, onde: { type: 'STRING', enum: ['eu', 'alvo'] }, turnos: { type: 'STRING', description: 'Rodadas que dura: 3 ou 1d4+1. Só fixa.' }, aoAbrir: { type: 'BOOLEAN' }, age: { type: 'STRING', enum: ['turno', 'detonar'] }, acaoDetonar: { type: 'STRING', enum: ['bonus', 'padrao'] } }, required: ['raio'] },
                tipoInstinto: { type: 'STRING', description: 'Opcional: "superior" ou "bestial", só se a habilidade É esse Instinto.' },
                uso: { type: 'STRING', enum: USOS_HABILIDADE.map(u => u.id), description: 'Como se usa: ligar (padrão; vale enquanto ligada), ataque (entra só no próximo golpe), infusao (Ação Bônus que soma o dano ao próximo golpe), direto (botão Usar que escolhe os alvos e aplica o que está em "direto" na hora). Forma é sempre ligar.' },
                direto: DIRETO_SCHEMA,
                nasceDe: { type: 'OBJECT', description: 'Opcional: de onde nasce, só se for dito ("variação do Chidori", "técnica do Mangekyo"). Só organiza a árvore. Editando, nome vazio tira.', properties: { tipo: { type: 'STRING', enum: ['poder', 'tecnica', 'arma', 'armaEspiritual', 'pacto'], description: 'poder = outra Habilidade, Forma ou Poder; tecnica = Técnica Elemental.' }, nome: { type: 'STRING', description: 'Nome exato do item na ficha.' } }, required: ['tipo'] },
                requisitos: { type: 'ARRAY', description: `Opcional (lista completa; [] tira): o que PRECISA valer para usar, só se for dito; sem isso a habilidade fica bloqueada. ligado = Habilidade/Forma ligada (ref tipo poder) ou Técnica equipada (ref tipo tecnica); armaTipo = um destes tipos de arma (${TIPOS_ARMA.join(', ')}); desarmado; arma ou pacto pelo nome; contador com minimo.`, items: { type: 'OBJECT', properties: { tipo: { type: 'STRING', enum: ['ligado', 'armaTipo', 'desarmado', 'arma', 'pacto', 'contador'] }, ref: { type: 'OBJECT', properties: { tipo: { type: 'STRING', enum: ['poder', 'tecnica'] }, nome: { type: 'STRING' } } }, valores: { type: 'ARRAY', items: { type: 'STRING' } }, nome: { type: 'STRING' }, minimo: { type: 'INTEGER' } }, required: ['tipo'] } },
                expansao: { type: 'OBJECT', description: `Só com categoria expansao (Expansão de Domínio). tipo: ${TIPOS_EXPANSAO.map(t => t.id).join(', ')}. Bônus do usuário vão em efeitos; penalidades dos inimigos em efeitos com valeParaInimigos; o que acontece uma vez com cada inimigo que entra, em efeitosInimigos. Acerto Garantido já vem com ela. Pense num custo alto (custoPorTurno com cobrarAoAtivar).`, properties: { tipo: { type: 'STRING', enum: TIPOS_EXPANSAO.map(t => t.id) }, areaBase: { type: 'INTEGER', description: `Casas (até ${AREA_BASE_MAX}).` }, continuaAposDerrota: { type: 'BOOLEAN' }, levarAliados: { type: 'BOOLEAN', description: 'Só especial.' }, levarNeutros: { type: 'BOOLEAN', description: 'Só especial.' }, efeitosInimigos: ENTRADA_EXPANSAO_SCHEMA } },
                dominioSimples: { type: 'OBJECT', description: 'Opcional: esta Habilidade é um Domínio Simples (área pequena em volta de quem usa, defesa contra Expansões). Custo por turno alto.', properties: { ativo: { type: 'BOOLEAN', description: 'false = editando, deixa de ser Domínio Simples.' }, raio: { type: 'INTEGER', description: `Casas (1 a ${RAIO_DOMINIO_SIMPLES_MAX}).` }, absorve: { type: 'BOOLEAN', description: 'true = recebe a energia que outros gastam em golpes feitos dentro dele.' } } },
                grupoExclusivo: { type: 'STRING', description: 'Opcional: grupo em que só um fica ligado por vez ("Espíritos"); mesmo nome em todos.' },
                testeAtivar: { type: 'OBJECT', description: 'Opcional: rolagem exigida para LIGAR a habilidade; se falhar, não liga ("role um d20 puro e tire mais de 5" = {"teste":"puro","cd":6}). cd = total mínimo.', properties: { teste: { type: 'STRING', enum: ['puro', ...IDS_DE_TESTE] }, cd: { type: 'INTEGER' } }, required: ['teste', 'cd'] },
                bloqueioDepois: { type: 'OBJECT', description: 'Opcional: o que fica bloqueado DEPOIS que a habilidade desliga ("após o fim, não pode usar chakra por 4 turnos" = {"turnos":4,"energias":["chakra"]}; "só habilidades corporais por 2 turnos" = {"turnos":2,"energias":["mana","aura","chakra"],"tecnicas":true}).', properties: { turnos: { type: 'INTEGER' }, energias: { type: 'ARRAY', items: { type: 'STRING', enum: ['mana', 'aura', 'chakra', 'corpo'] } }, tecnicas: { type: 'BOOLEAN' } }, required: ['turnos'] },
                aoDesligar: { type: 'OBJECT', description: 'Dano em si quando desligado à mão. Omita se não houver.', properties: { dadosQtd: { type: 'INTEGER' }, dadosFaces: { type: 'INTEGER' }, texto: { type: 'STRING' } } },
                usosPor: { type: 'STRING', enum: ['cena', 'descanso'], description: 'Quando os usos renovam: cena (ao trocar de cena ou descansar) ou descanso. Só com usosMax.' },
                maestria: { type: 'NUMBER' }, maestriaRequerida: { type: 'NUMBER' }, fadigaPorUso: { type: 'NUMBER', description: 'Só Formas.' },
                efeitos: EFEITOS_SCHEMA_PODER, efeitosPassivos: EFEITOS_SCHEMA_PODER,
                aplicaEstados: ESTADOS_SCHEMA, reflexo: REFLEXO_SCHEMA, suporte: SUPORTE_SCHEMA,
                habilidades: HABILIDADES_INTERNAS_SCHEMA,
                removerHabilidades: { type: 'ARRAY', items: { type: 'STRING' }, description: 'Só ao EDITAR um Poder da ficha: nomes das habilidades de dentro dele que saem.' },
            },
            required: ['nome', 'categoria'],
        },
    },
    {
        name: 'propor_combo',
        description: 'Prepara um COMBO (estilo de luta em sequência): um golpe INICIADOR e uma fila fixa de golpes seguintes. Cada golpe dá buffs (mesmos efeitos de uma Habilidade) que SOMAM aos dos golpes anteriores enquanto o Combo avança e ficam no máximo ao concluir. Serve para transcrever um Combo que o jogador descreveu em texto. NÃO grava: vira um cartão de confirmação. Ações gastas: padrao, bonus ou reacao.',
        parameters: {
            type: 'OBJECT',
            properties: {
                alvo: ALVO_SCHEMA,
                nome: { type: 'STRING' },
                descricao: { type: 'STRING' },
                iniciador: { type: 'OBJECT', description: 'O golpe que, ao acertar, inicia o Combo.', properties: { ...SCHEMA_GOLPE, buffs: EFEITOS_SCHEMA }, required: ['nome'] },
                passos: { type: 'ARRAY', description: 'Os golpes seguintes, em ordem (golpe 2, 3...).', items: { type: 'OBJECT', properties: { ...SCHEMA_GOLPE, buffs: EFEITOS_SCHEMA }, required: ['nome'] } },
            },
            required: ['nome', 'iniciador', 'passos'],
        },
    },
    {
        name: 'propor_follow_up',
        description: 'Prepara um FOLLOW UP: golpe usável dentro de Combos (ou a qualquer momento) e fora do turno, pagando Reação, Ação Bônus ou Ação segurada, com NÍVEIS de buff que sobem conforme o número de Combos finalizados no combate. NÃO grava: vira um cartão de confirmação.',
        parameters: {
            type: 'OBJECT',
            properties: {
                alvo: ALVO_SCHEMA,
                ...{ nome: { type: 'STRING' }, tipo: SCHEMA_GOLPE.tipo, acao: SCHEMA_GOLPE.acao, descricao: SCHEMA_GOLPE.descricao },
                quando: { type: 'STRING', enum: QUANDO_FOLLOW_UP.map(q => q.id), description: 'combo = só durante um Combo; qualquer = a qualquer momento do combate.' },
                acoesPermitidas: { type: 'ARRAY', description: 'Ações que podem pagar o Follow Up.', items: { type: 'STRING', enum: ACOES_GOLPE.map(a => a.id) } },
                niveis: {
                    type: 'ARRAY',
                    description: 'Níveis de buff em ordem crescente. "combos" = quantos Combos finalizados no combate são necessários (o primeiro nível costuma ser 0).',
                    items: { type: 'OBJECT', properties: { combos: { type: 'INTEGER' }, descricao: { type: 'STRING' }, buffs: EFEITOS_SCHEMA }, required: ['combos'] },
                },
            },
            required: ['nome'],
        },
    },
    {
        name: 'propor_magia',
        description: `Prepara uma Técnica Elemental (magia): vai para a aba do elemento dela nas Técnicas Elementais. Toda técnica de elemento (Fogo, Água, Raio, Gelo, Luz…), inclusive as de uma parte da ficha como "Elementos Básicos", é Técnica Elemental, nunca habilidade/poder. NÃO grava: vira um cartão de confirmação. DADOS: o dano dos dados (dadosExtraQtd × dadosExtraFaces) tem teto pelo nível do elemento; use até esse teto conforme a força da técnica (ex.: Fogo 50 → até 5d10; Fogo Verdadeiro 150 → até 15d10). Tetos: ${textoLimitesDados()}. Outros elementos: sem teto. CUSTO: nas categorias com faixa o app calcula sozinho pelo dano dos dados dentro da faixa (faixa de dano do nível = do teto do nível anterior ao próprio teto: no piso = custo mínimo, no teto = máximo; Magias de Ciclo/Arcanas pelo Ciclo) e ignora o custoValor mandado; Astrais gastam Pontos Vitais ou Pontos Mortais (energiaCombustao pontosVitais/pontosMortais). Faixas: ${textoFaixasCusto()}.`,
        parameters: {
            type: 'OBJECT',
            properties: {
                alvo: ALVO_SCHEMA,
                nome: { type: 'STRING' }, descricao: { type: 'STRING' },
                marcas: { type: 'ARRAY', items: { type: 'STRING', enum: IDS_MARCAS }, description: 'selo = técnica de Selo (Fuuinjutsu): o golpe dela atinge quem só cai com selos.' },
                elemento: { type: 'STRING', description: 'O elemento da técnica (a aba onde ela fica). Ex.: Fogo, Raio, Vento, Agua, Terra, Neutro, Gelo, Luz, Trevas, Solar... Parte "Verdadeiros" da ficha → "Fogo Verdadeiro", "Agua Verdadeira"...' },
                elementosAfetados: { type: 'STRING' },
                tipoMecanica: { type: 'STRING', enum: TIPOS_MECANICA_MAGIA },
                savingAttr: { type: 'STRING', enum: ATRIBUTOS_SAVING },
                bonusTipo: { type: 'STRING', enum: BONUS_MAGIA }, bonusValor: { type: 'NUMBER' },
                custoValor: { type: 'NUMBER', description: 'Custo em PORCENTAGEM (%) da energia escolhida em energiaCombustao, não em pontos. Nas categorias com faixa (Básicos, Avançados, Primordiais, Astrais, Kekkei, Ciclos, Ancestrais, Ki, Nen, Respiração…) o app troca pelo custo padrão; nas outras: comum 5–30% (as mais fortes até ~50%; 100% = toda a energia). Se a ficha der o custo em pontos (ex.: "58.320 de Mana"), converta para % pela força da técnica; nunca mande o número em pontos.' },
                custoValorMax: { type: 'NUMBER', description: 'Opcional: custo máximo em %, quando a técnica tem uma faixa.' },
                dadoPorCusto: { type: 'OBJECT', description: 'Opcional: dado somado a cada N% de energia gastos ACIMA do custo mínimo ("a cada 1% de energia gasta a mais, +1d10" = {"dado":"1d10","cada":1}); exige custo máximo.', properties: { dado: { type: 'STRING' }, cada: { type: 'NUMBER' } }, required: ['dado'] },
                energiaCombustao: { type: 'STRING', enum: ENERGIAS_COMBUSTAO, description: 'Técnica de elemento (Básicos a Absolutos, inclusive Verdadeiros): sempre "flexivel" (quem conjura escolhe Mana, Aura ou Chakra na hora). Kekkei Genkai/Touta: fixa, "chakra" (ou mana/aura se o texto disser). Astrais: pontosVitais ou pontosMortais. Truque: livre.' },
                dadosExtraQtd: { type: 'INTEGER', description: 'Quantidade de dados de dano. qtd × faces fica até o teto do elemento.' },
                dadosExtraFaces: { type: 'INTEGER', description: 'Faces do dado (ex.: 10 em 5d10).' },
                seBloqueado: SE_BLOQUEADO_SCHEMA,
                ...SEM_DEFESA_SCHEMA,
                dadoPorAlvo: { type: 'STRING', description: 'Opcional: dado somado por alvo atingido ALÉM do primeiro num ataque de Área ("o dano aumenta em 2d6 por inimigo afetado" = "2d6").' },
                alcanceQuad: { type: 'NUMBER' }, areaQuad: { type: 'NUMBER' },
                alvosAfetados: { type: 'STRING', enum: ALVOS_MAGIA }, duracaoZona: { type: 'INTEGER' },
                aoAcertar: AO_ACERTAR_CURTO_SCHEMA,
                aplicaEstados: ESTADOS_SCHEMA, reflexo: REFLEXO_SCHEMA, suporte: SUPORTE_SCHEMA,
            },
            required: ['nome', 'elemento'],
        },
    },
    {
        name: 'propor_item',
        description: `Prepara um item do Arsenal (arma, armadura ou artefato). Dano padrão da mesa por raridade: ${resumoDosPadroes()}; sem um pedido diferente, omita dadosQtd/dadosFaces e o app usa esse padrão. NÃO grava: vira um cartão de confirmação.`,
        parameters: {
            type: 'OBJECT',
            properties: {
                alvo: ALVO_SCHEMA,
                nome: { type: 'STRING' },
                marcas: { type: 'ARRAY', items: { type: 'STRING', enum: IDS_MARCAS }, description: 'selo = técnica de Selo (Fuuinjutsu): o golpe dela atinge quem só cai com selos.' },
                tipo: { type: 'STRING', enum: TIPOS_ITEM },
                armaTipo: { type: 'STRING', enum: TIPOS_ARMA },
                ...SEM_DEFESA_SCHEMA,
                raridade: { type: 'STRING', enum: RARIDADES_ITEM },
                bonusTipo: { type: 'STRING', enum: BONUS_ITEM }, bonusValor: { type: 'NUMBER' },
                dadosQtd: { type: 'INTEGER' }, dadosFaces: { type: 'INTEGER' }, alcance: { type: 'NUMBER' },
                efeitos: EFEITOS_SCHEMA_PODER, efeitosPassivos: EFEITOS_SCHEMA_PODER,
                aplicaEstados: ESTADOS_SCHEMA, suporte: SUPORTE_SCHEMA, aoAcertar: AO_ACERTAR_CURTO_SCHEMA,
            },
            required: ['nome', 'tipo'],
        },
    },
    {
        name: 'propor_npc',
        description: 'SÓ MESTRE: prepara a FICHA COMPLETA de um NPC (identidade, aparência, história, atributos, vitais e os poderes/Técnicas/itens dele). Os números saem calibrados pelo GRUPO conforme a ameaça; só mande atributos/vitais se o Mestre der números. NÃO grava: vira um cartão que cria o NPC na mesa. Para poderes mais elaborados, crie o NPC e depois use propor_habilidade com alvo = nome do NPC.',
        parameters: {
            type: 'OBJECT',
            properties: {
                nome: { type: 'STRING', description: `Até ${MAX_NOME_NPC} caracteres.` },
                ameaca: { type: 'STRING', enum: IDS_AMEACAS_NPC, description: 'lacaio (bucha), comum, forte (do nível do grupo), elite, chefe (enfrenta o grupo todo), calamidade (evento de campanha).' },
                raca: { type: 'STRING' }, classe: { type: 'STRING' }, afiliacao: { type: 'STRING', description: 'Clã, facção ou panteão.' },
                apelido: { type: 'STRING' }, idade: { type: 'STRING' }, fisico: { type: 'STRING' }, alinhamento: { type: 'STRING' },
                aparencia: { type: 'STRING', description: 'Como ele é (para o Mestre descrever e para o retrato).' },
                historia: { type: 'STRING', description: 'Origem, motivação, ganchos de história.' },
                elemento: { type: 'STRING', description: 'Elemento principal, se tiver (Fogo, Raio, Trevas...).' },
                avatarUrl: { type: 'STRING', description: 'Só se o Mestre deu um link de imagem.' },
                atributos: { type: 'OBJECT', description: 'Só números que o Mestre deu (base). O resto é calculado pela ameaça.', properties: Object.fromEntries(ATRIBUTOS_NPC.map(k => [k, { type: 'NUMBER' }])) },
                vitais: { type: 'OBJECT', description: 'Só números que o Mestre deu, como APARECEM na ficha (ex.: Vida 5000). O resto é calculado pela ameaça.', properties: Object.fromEntries(VITAIS_NPC.map(k => [k, { type: 'NUMBER' }])) },
                poderes: {
                    type: 'ARRAY', description: `Até ${MAX_LISTA_NPC} habilidades/poderes/Formas.`,
                    items: { type: 'OBJECT', properties: { nome: { type: 'STRING' }, categoria: { type: 'STRING', enum: IDS_CATEGORIA_PODER }, descricao: { type: 'STRING' }, dadosQtd: { type: 'INTEGER' }, dadosFaces: { type: 'INTEGER' }, custoPercentual: { type: 'NUMBER' }, alcance: { type: 'NUMBER' }, area: { type: 'NUMBER' }, tipoAcao: { type: 'STRING', enum: ['acao', 'bonus', 'reacao', 'movimento', 'livre'] }, efeitos: EFEITOS_SCHEMA, efeitosPassivos: EFEITOS_SCHEMA, notasIA: { type: 'STRING' } }, required: ['nome'] },
                },
                magias: {
                    type: 'ARRAY', description: `Até ${MAX_LISTA_NPC} Técnicas Elementais.`,
                    items: { type: 'OBJECT', properties: { nome: { type: 'STRING' }, elemento: { type: 'STRING' }, descricao: { type: 'STRING' }, tipoMecanica: { type: 'STRING', enum: TIPOS_MECANICA_MAGIA }, dadosExtraQtd: { type: 'INTEGER' }, dadosExtraFaces: { type: 'INTEGER' }, dadoPorAlvo: { type: 'STRING' }, seBloqueado: SE_BLOQUEADO_SCHEMA, custoValor: { type: 'NUMBER', description: '% da energia, não pontos. Categorias com faixa: o app troca pelo custo padrão; sem faixa: 5–30% comum.' }, alcanceQuad: { type: 'NUMBER' }, areaQuad: { type: 'NUMBER' } }, required: ['nome', 'elemento'] },
                },
                itens: {
                    type: 'ARRAY', description: `Até ${MAX_LISTA_NPC} itens.`,
                    items: { type: 'OBJECT', properties: { nome: { type: 'STRING' }, tipo: { type: 'STRING', enum: TIPOS_ITEM }, armaTipo: { type: 'STRING', enum: TIPOS_ARMA }, raridade: { type: 'STRING', enum: RARIDADES_ITEM }, dadosQtd: { type: 'INTEGER' }, dadosFaces: { type: 'INTEGER' }, efeitos: EFEITOS_SCHEMA, efeitosPassivos: EFEITOS_SCHEMA }, required: ['nome', 'tipo'] },
                },
            },
            required: ['nome', 'ameaca'],
        },
    },
    {
        name: 'poder_do_grupo',
        description: 'SÓ MESTRE: Poder Calculado, Vida máxima e Fadiga dos personagens de jogadores, com médias — para equilibrar inimigos.',
        parameters: { type: 'OBJECT', properties: {} },
    },
    {
        name: 'propor_tier_list',
        description: 'SÓ MESTRE: sugere os ranks da Tier List do capítulo aberto. NÃO aplica: vira um cartão de confirmação.',
        parameters: {
            type: 'OBJECT',
            properties: {
                ranks: {
                    type: 'ARRAY',
                    items: { type: 'OBJECT', properties: { nome: { type: 'STRING' }, rank: { type: 'STRING', enum: IDS_RANKS } }, required: ['nome', 'rank'] },
                },
            },
            required: ['ranks'],
        },
    },
// ✏️ `substitui` em todas as propor_*: ajuste vira a versão seguinte do mesmo cartão (core/revisaoProposta.js).
].map(comSubstitui).map(comEditar);

// 📦 LOTE: várias criações do mesmo tipo numa chamada só (um cartão por item). Feito para passar uma lista da ficha
// para as mecânicas atuais de uma vez: cada item tem os mesmos campos da ferramenta individual (sem editar/substitui).
export const MAX_LOTE = 10;
const LIMITE_CAMPO_LOTE = 1000;
export const FERRAMENTA_DO_LOTE = {
    propor_varias_habilidades: 'propor_habilidade',
    propor_varias_magias: 'propor_magia',
    propor_varios_itens: 'propor_item',
};
const ROTULO_LOTE = { propor_varias_habilidades: 'habilidades/poderes', propor_varias_magias: 'Técnicas Elementais (magias)', propor_varios_itens: 'itens do Arsenal' };
function declaracaoDeLote(nomeLote, nomeBase) {
    const base = DECLARACOES_CRIACAO.find(d => d.name === nomeBase);
    const { substitui, editar, alvo, removerHabilidades, grupoExclusivo, tipoInstinto, uso, nasceDe, requisitos, dominioSimples, indesviavel, imbloqueavel, aoAcertar, empurrao, arremesso, ...todos } = base.parameters.properties;
    // Só os campos principais (os esquemas grandes de efeitos, gatilhos e suporte ficam de fora para não pesar cada
    // mensagem): efeito elaborado se ajusta depois no cartão, com a ferramenta individual (editar = id do cartão).
    const camposItem = Object.fromEntries(Object.entries(todos).filter(([, v]) => JSON.stringify(v).length <= LIMITE_CAMPO_LOTE));
    return {
        name: nomeLote,
        description: `Prepara VÁRIAS ${ROTULO_LOTE[nomeLote]} de uma vez (até ${MAX_LOTE}), um cartão por item. NÃO grava. `
            + 'Use para passar uma lista (ex.: as técnicas de uma ficha anexada) para as mecânicas atuais: mantenha o NOME ORIGINAL de cada item '
            + 'e adapte os números ao nível do alvo. Efeitos elaborados (estados, gatilhos, suporte) ficam para um ajuste depois, no cartão. '
            + 'Mais de ' + MAX_LOTE + ' itens: faça em mais de uma chamada.',
        parameters: {
            type: 'OBJECT',
            properties: {
                alvo: alvo || ALVO_SCHEMA,
                itens: { type: 'ARRAY', description: `Até ${MAX_LOTE} itens, cada um com os campos de ${nomeBase}.`, items: { type: 'OBJECT', properties: camposItem, required: base.parameters.required || ['nome'] } },
            },
            required: ['itens'],
        },
    };
}
DECLARACOES_CRIACAO.push(...Object.entries(FERRAMENTA_DO_LOTE).map(([lote, base]) => declaracaoDeLote(lote, base)));

export const TIPO_POR_FERRAMENTA = {
    propor_habilidade: 'poder', propor_magia: 'magia', propor_item: 'item', propor_tier_list: 'tierlist', propor_combo: 'combo', propor_follow_up: 'followup',
    propor_npc: 'npc',
};
export const TIPOS_SO_MESTRE = ['tierlist', 'npc'];
