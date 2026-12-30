// ==========================================
// 🛡️ ESCOLHA DE DEFESA (aplicação). O Acerto com alvo fica guardado NESTE aparelho (o do atacante) até os alvos escolherem
// (core/escolhaDefesa.js); só ele publica o resultado. Fica no localStorage para sobreviver a um recarregamento.
// Sem mesa (offline) não há como perguntar: o chamador publica na hora, com a maior das duas CAs, como antes.
// ==========================================
import useStore from '../stores/useStore';
import { enviarParaFeed, salvarCamposPersonagem, salvarFichaSilencioso, salvarCenarioCompleto } from './firebase-sync';
import { dispararResultadoDoAcerto } from './gatilhosEventos';
import { calcularCA, TEXTO_ACERTO_AUTOMATICO } from '../core/engine';
import { lerSemDefesa } from '../core/semDefesa';
import { limitePoderDoGolpe } from '../core/classesMecanicas';
import { temAcertoAutomatico } from '../core/efeitosCondicionais';
import { acertoGarantidoPorExpansao } from '../core/expansaoDominio';
import { montarAlvoPersonagem, motivoBloqueioAlvo, idAlvoPersonagem } from '../core/alvoCombate';
import { BASE_CA } from '../core/utils';
import { getPoderParaDisputa } from '../core/disputaPoder';
import { evasaoDaFicha } from '../core/evasao';
import { tentarDesviar } from '../core/desviarProjetil';
import { seBloqueadoDaFicha } from '../core/bloqueioParcial';
import { reacaoDeRedirecionar, redirecionarDisponivel, candidatosAoLado } from '../core/redirecionar';
import { contraAtaqueDisponivel, escolhaDoAlvo, escolheuContra, resultadoDoContra, situacaoDoContra } from '../core/contraAtaque';
import { getPosicaoEntidade, getAlcanceMaximo, verificarAlvoNoAlcance } from '../core/alcance';
import { alternarAcao } from '../core/acoes';
import { elementoAparente, elementosDeDefesa, temReacaoParaDefender } from '../core/defesaElemental';
import { lerConfigVantagens, rotuloElemento } from '../core/vantagemElemental';
import { fichaSemInstintoContra } from '../core/nervos';
import { ehNomeFantasma } from '../core/ilusoes';
import { acertoDeveFicarOculto, lerAcertoOculto } from '../core/dadosMestre';
import { lerPedidos, escolhasDoFeed, pedidoFechadoNoFeed, resolverPedido, textoDaRevelacao, desvioNervosoNoFeed, mesmoNome, DEFESAS, REDIRECIONAR, CONTRA_ATACAR } from '../core/escolhaDefesa';

const PREFIXO = 'rpgDefesasPendentes';
const ouvintes = new Set();
let memoria = {}; // reserva para quando o localStorage falha
const soNaMemoria = new Set(); // chaves cuja última gravação no localStorage falhou

const estado = () => useStore.getState?.() || {};
const chave = () => `${PREFIXO}_${estado().mesaId || ''}_${estado().meuNome || ''}`;

// A reserva em memória só vale se o localStorage falhar: lista vazia no armazenamento (outra aba publicou) é lista vazia.
export function lerPendentes() {
    if (soNaMemoria.has(chave())) return memoria[chave()] || [];
    try {
        const bruto = localStorage.getItem(chave());
        const lista = bruto ? JSON.parse(bruto) : [];
        return Array.isArray(lista) ? lista : [];
    } catch (e) { return memoria[chave()] || []; }
}

function gravarPendentes(lista) {
    memoria[chave()] = lista;
    try {
        if (lista.length) localStorage.setItem(chave(), JSON.stringify(lista)); else localStorage.removeItem(chave());
        soNaMemoria.delete(chave());
    } catch (e) { soNaMemoria.add(chave()); }
    ouvintes.forEach(f => f());
}

const esquecer = (id) => gravarPendentes(lerPendentes().filter(p => p.id !== id));

export function ouvirPendentes(fn) {
    ouvintes.add(fn);
    const deOutraAba = (e) => { if (!e || !e.key || e.key.startsWith(PREFIXO)) fn(); };
    if (typeof window !== 'undefined') window.addEventListener('storage', deOutraAba);
    return () => { ouvintes.delete(fn); if (typeof window !== 'undefined') window.removeEventListener('storage', deOutraAba); };
}

export const temDefesaPendente = (nomeAtacante) => lerPendentes().some(p => mesmoNome(p.feedBase && p.feedBase.nome, nomeAtacante));

function fichaDe(nome) {
    const s = estado();
    if (mesmoNome(nome, s.meuNome)) return s.minhaFicha || null;
    return (s.personagens || {})[nome] || null;
}

function caDe(ficha, tipo) {
    try { return Number(calcularCA(ficha, tipo)) || (ficha ? 0 : BASE_CA); } catch (e) { return BASE_CA; }
}

export const valoresDeDefesa = (nome) => {
    const ficha = fichaDe(nome);
    return Object.fromEntries(DEFESAS.map(d => [d.id, ficha ? caDe(ficha, d.id) : BASE_CA]));
};

// Um alvo do golpe guardado: quem escolhe a defesa e contra qual delas o golpe acerta sozinho.
function montarAlvoDoPedido({ nome, alvoId, nomeAtacante, fichaAtacante, principal, semDefesa }) {
    const s = estado();
    const ficha = fichaDe(nome);
    const proprio = mesmoNome(nome, nomeAtacante);
    const alvo = ficha ? montarAlvoPersonagem(nome, ficha, s.divisorPoderMesa) : null;
    const alvoDaCondicao = (d) => (principal && alvo ? { ...alvo, tipoDefesa: d } : { tipoDefesa: d });
    // 🌀 Dentro da Expansão de Domínio do atacante o acerto é garantido, seja qual for a defesa.
    const garantido = acertoGarantidoPorExpansao(fichaAtacante, ficha, s.cenario);
    const automatico = Object.fromEntries(DEFESAS.map(d => [d.id, garantido || temAcertoAutomatico(fichaAtacante, alvoDaCondicao(d.id), { semDefesa })]));
    return { nome, escolher: !proprio, ...(proprio ? { escolhaFixa: 'evasiva' } : {}), automatico, extras: alvoId ? { alvoId } : {} };
}

const golpeEmArea = (pendente) => Number(pendente && pendente.feedBase && pendente.feedBase.areaEf) > 0;
// O que vai no Feed ao pedir a defesa (sem nenhum valor da rolagem).
const pedidoParaFeed = (pendente, alvos) => ({
    id: pendente.id, alvos,
    ...(contraAtacando(pendente).length > 0 ? { contra: contraAtacando(pendente) } : {}),
    ...(pendente.feedBase.contraDe ? { contraDe: pendente.feedBase.contraDe } : {}),
    ...(golpeEmArea(pendente) ? { area: true } : {}), ...(pendente.semRedirecionar ? { semRedirecionar: true } : {}),
    ...(pendente.elemento && pendente.elemento !== 'fisico' ? { elemento: pendente.elemento } : {}),
});
// Quem escolheu contra-atacar (core/contraAtaque.js) e ainda não tem uma defesa definitiva.
function contraAtacando(pendente) { return Object.keys(pendente.escolhas || {}).filter(n => escolheuContra(pendente.escolhas[n])); }

// ⚔️ O golpe que este ataque de `nome` tenta cancelar: ele escolheu contra-atacar, ainda não rolou, e mirou em quem o atacou.
function golpeQueContraAtaca(feed, nome, itens) {
    const p = pedidosVisiveis(feed).find(x => (itens || []).some(i => i && mesmoNome(i.nome, x.atacante)) && situacaoDoContra(feed, x, nome) === 'esperando');
    return p ? p.id : null;
}

// Guarda o golpe e pede a escolha aos alvos. `itens` = alvosArea provisórios do chamador (só nome e extras são aproveitados).
// → true se o resultado ficou esperando; false se o chamador deve publicar na hora (sem mesa ou sem ninguém para escolher).
export function abrirPedidoDeDefesa({ feedData, itens, fichaAtacante, poderAtacante, atacanteSouEu = true, alvoPrincipal = null, semDefesa = null }) {
    const s = estado();
    if (!s.mesaId) return false;
    // As condições sobre o alvo (estado, vida...) só valem para o alvo escolhido; os outros de uma área só informam a defesa usada.
    const alvos = (itens || []).map(({ nome, alvoId }) => montarAlvoDoPedido({ nome, alvoId, nomeAtacante: feedData.nome, fichaAtacante, principal: !alvoPrincipal || mesmoNome(nome, alvoPrincipal.nome), semDefesa }));
    if (!alvos.some(a => a.escolher)) return false;
    const id = `def-${feedData.ts}-${Math.floor(Math.random() * 1e6)}`;
    const feedBase = { ...feedData };
    delete feedBase.alvosArea;
    delete feedBase.acertoAutomatico;
    // Quem foi mesmo atingido assim sai marcado no próprio alvo (automatico): a conta pública não entrega a marca de um golpe que errou.
    if (typeof feedBase.profBonusTexto === 'string') feedBase.profBonusTexto = feedBase.profBonusTexto.replace(TEXTO_ACERTO_AUTOMATICO, '');
    const contraDe = golpeQueContraAtaca(s.feedCombate, feedData.nome, itens);
    if (contraDe) feedBase.contraDe = contraDe;
    // O Acerto do Mestre sai oculto (ou não) conforme a escolha de AGORA, não a do momento da publicação.
    if (s.isMestre) feedBase.valorOculto = acertoDeveFicarOculto(feedData, { ehMestre: true, ocultarPorPadrao: lerAcertoOculto() });
    const pendente = { id, feedBase, alvos, poderAtacante, limitePoder: limitePoderDoGolpe(fichaAtacante), acertoTotal: feedData.acertoTotal, naturalD20: feedData.naturalD20 || null, atacanteSouEu, ...(seBloqueadoDaFicha(fichaAtacante) ? { seBloqueado: seBloqueadoDaFicha(fichaAtacante) } : {}), elemento: elementoAparente(fichaAtacante), semDefesa: lerSemDefesa(semDefesa) };
    gravarPendentes([...lerPendentes(), pendente]);
    const nomes = alvos.filter(a => a.escolher).map(a => a.nome);
    enviarParaFeed({ tipo: 'sistema', nome: feedData.nome, ts: Date.now(), texto: `${contraDe ? '⚔️' : '🛡️'} ${feedData.nome} ${contraDe ? 'contra-atacou' : 'atacou'} ${nomes.join(', ')}: aguardando a escolha de defesa (Esquiva ou Bloqueio).`, defesaPedido: pedidoParaFeed(pendente, nomes) });
    return true;
}

// 🌊 Elementos com que `alvo` pode se defender agora (vazio sem Reação, com as vantagens desligadas ou sem nenhum elemento).
export function opcoesDeElemento(alvo) {
    const ficha = fichaDe(alvo);
    const { cenario } = estado();
    return ficha && lerConfigVantagens(cenario).ligado && temReacaoParaDefender(ficha) ? elementosDeDefesa(ficha, alvo, cenario) : [];
}

// Com `elemento`, gasta a Reação. Confere de novo no clique: se não dá mais (sem Reação, golpe já resolvido), devolve false e nada muda.
export function responderDefesa(pedidoId, alvo, escolha, { nome, porMestre = false, elemento = '' } = {}) {
    const quem = nome || alvo;
    if (elemento) {
        const pedido = pedidosVisiveis(estado().feedCombate).find(p => p.id === pedidoId && p.alvos.some(a => mesmoNome(a, alvo)));
        const atual = pedido ? escolhaDoAlvo(pedido, alvo) : null;
        if (!pedido || (atual && !escolheuContra(atual)) || !opcoesDeElemento(alvo).includes(elemento)) return false;
        gastarReacao(alvo);
    }
    enviarParaFeed({ tipo: 'sistema', nome: quem, ts: Date.now(), texto: `${porMestre ? `🛡️ O Mestre escolheu a defesa de ${alvo}.` : `🛡️ ${alvo} escolheu a defesa.`}${elemento ? ` 🌊 ${alvo} se cerca de ${rotuloElemento(elemento)} (Reação).` : ''}`, defesaEscolha: { id: pedidoId, alvo, escolha, porMestre, ...(elemento ? { elemento } : {}) } });
    return true;
}

// 🔀 Em quem `alvo` pode jogar o golpe (core/redirecionar.js): { nome, alcance, candidatos } ou null. `visivel(nome, ficha)` = o que quem
// escolhe enxerga no Mapa: a lista não pode entregar quem está oculto. Token oculto fica fora até para o Mestre: o nome vai para o Feed.
export function opcaoDeRedirecionar(pedido, alvo, { visivel = () => true } = {}) {
    if (!pedido || pedido.area || pedido.semRedirecionar) return null;
    const ficha = fichaDe(alvo);
    const reacao = ficha ? redirecionarDisponivel(fichaSemInstintoContra(ficha, fichaDe(pedido.atacante))) : null;
    if (!reacao) return null;
    const candidatos = quemPodeReceber(pedido.atacante, alvo, reacao.alcance).filter(n => visivel(n, fichaDe(n)));
    return candidatos.length > 0 ? { ...reacao, candidatos } : null;
}

function quemPodeReceber(atacante, alvo, alcance) {
    const s = estado();
    const cenaId = s.cenario?.ativa || 'default';
    const fichas = { ...(s.personagens || {}), ...(s.meuNome && s.minhaFicha ? { [s.meuNome]: s.minhaFicha } : {}) };
    const fichaAtacante = fichaDe(atacante);
    const ocultos = Object.values(s.cenario?.tokensOcultos || {});
    return candidatosAoLado({
        alvoNome: Object.keys(fichas).find(n => mesmoNome(n, alvo)), fichas, cenaId, escala: s.cenario?.lista?.[cenaId]?.escala || 1.5, alcance,
        permitido: (n, f) => !mesmoNome(n, atacante) && !ehNomeFantasma(n) && !ocultos.includes(n)
            && !motivoBloqueioAlvo({ fichaAtor: fichaAtacante, alvo: montarAlvoPersonagem(n, f, s.divisorPoderMesa) }),
    });
}

// 🧠 O golpe de `atacante` que o dono dos Nervos pode desviar (core/sistemaNervoso.js): { candidatos } (em quem ele pode cair; vazio em área, em que
// só dá para cancelar) ou null se já foi resolvido.
const CENA_INTEIRA = 100;
export function opcaoDeDesvioNervoso(pedidoId, atacante, dono, { visivel = () => true } = {}) {
    const s = estado();
    const pedido = pedidosVisiveis(s.feedCombate).find(p => p.id === pedidoId && mesmoNome(p.atacante, atacante));
    if (!pedido || desvioNervosoNoFeed(s.feedCombate, pedidoId)) return null;
    if (pedido.area || pedido.alvos.length !== 1) return { candidatos: [] };
    return { candidatos: quemPodeReceber(atacante, pedido.alvos[0], CENA_INTEIRA).filter(n => !mesmoNome(n, dono) && visivel(n, fichaDe(n))) };
}

// `devolver`: a Reação volta (o que ela pagou não teve como acontecer).
function gastarReacao(nome, devolver = false) {
    const s = estado();
    if (mesmoNome(nome, s.meuNome)) {
        s.updateFicha((f) => { alternarAcao(f, 'reacao', !devolver); });
        salvarFichaSilencioso();
        return;
    }
    const copia = JSON.parse(JSON.stringify({ ...fichaDe(nome) }));
    alternarAcao(copia, 'reacao', !devolver);
    salvarCamposPersonagem(nome, { 'acoes/reacao': copia.acoes.reacao });
}

// 🌊 O golpe não vai mais acontecer: devolve a Reação de quem já tinha se cercado de um elemento (uma vez por alvo de cada golpe).
const reacoesDevolvidas = new Set();
function devolverReacoesDaDefesa(pedidoId, escolhas) {
    Object.keys(escolhas || {}).filter(n => escolhas[n] && escolhas[n].elemento && fichaDe(n) && !reacoesDevolvidas.has(`${pedidoId}|${n}`)).forEach((n) => {
        reacoesDevolvidas.add(`${pedidoId}|${n}`);
        gastarReacao(n, true);
    });
}
const escolhasGuardadas = (pendente) => escolhasDoFeed(estado().feedCombate, pendente.id, pendente.alvos.map(a => a.nome), pendente.escolhas);

const pedidoAberto = (pedidoId, alvo) => pedidosVisiveis(estado().feedCombate).find(p => p.id === pedidoId && p.alvos.some(a => mesmoNome(a, alvo)) && !escolhaDoAlvo(p, alvo)) || null;

// Gasta a Reação de quem redireciona e avisa o aparelho do atacante, que troca o alvo. Confere tudo de novo no clique: com o pedido já
// fechado, a defesa já escolhida (pelo Mestre ou em outra aba) ou o outro longe demais, nada é gasto.
export function redirecionarDefesa(pedidoId, alvo, para, { nome } = {}) {
    const pedido = pedidoAberto(pedidoId, alvo);
    const opcao = pedido ? opcaoDeRedirecionar(pedido, alvo) : null;
    if (!opcao || !opcao.candidatos.includes(para)) return false;
    gastarReacao(alvo);
    enviarParaFeed({ tipo: 'sistema', nome: nome || alvo, ts: Date.now(), texto: `🔀 ${alvo} usou a Reação para jogar o golpe em ${para}!`, defesaEscolha: { id: pedidoId, alvo, escolha: REDIRECIONAR, para, porMestre: false } });
    return true;
}

// ⚔️ O contra-ataque que `alvo` pode fazer antes deste golpe (core/contraAtaque.js): { nome, livre, atacante, motivo } ou null. `motivo` = por que
// ele não alcança o atacante agora. Não vale contra outro contra-ataque nem contra quem ele não pode atacar (ou não enxerga).
export function opcaoDeContraAtaque(pedido, alvo, { visivel = () => true } = {}) {
    if (!pedido || pedido.contraDe || escolhaDoAlvo(pedido, alvo)) return null;
    const s = estado();
    const ficha = fichaDe(alvo);
    const fichaDeQuemAtacou = ficha ? fichaDe(pedido.atacante) : null;
    // 🧠 Com o Instinto falhando contra ele, o contra-ataque que vem do Instinto não sai (core/nervos.js).
    const contra = ficha ? contraAtaqueDisponivel(fichaSemInstintoContra(ficha, fichaDeQuemAtacou)) : null;
    const fichaAtacante = contra ? fichaDeQuemAtacou : null;
    if (!fichaAtacante || !visivel(pedido.atacante, fichaAtacante)) return null;
    if (motivoBloqueioAlvo({ fichaAtor: ficha, alvo: montarAlvoPersonagem(pedido.atacante, fichaAtacante, s.divisorPoderMesa) })) return null;
    const cenaId = s.cenario?.ativa || 'default';
    const alcance = verificarAlvoNoAlcance({ posAtor: getPosicaoEntidade(ficha, cenaId), posAlvo: getPosicaoEntidade(fichaAtacante, cenaId), alcance: getAlcanceMaximo(ficha, { padrao: null }), escala: s.cenario?.lista?.[cenaId]?.escala || 1.5 });
    return { ...contra, atacante: pedido.atacante, motivo: alcance.ok ? '' : alcance.motivo };
}

// Escolhe contra-atacar: gasta a Reação (se ela é cobrada) e mira no atacante. Confere de novo no clique, como o redirecionamento.
export function contraAtacarDefesa(pedidoId, alvo, { nome } = {}) {
    const s = estado();
    const pedido = pedidoAberto(pedidoId, alvo);
    const opcao = pedido ? opcaoDeContraAtaque(pedido, alvo) : null;
    if (!opcao || opcao.motivo) return false;
    if (!opcao.livre) gastarReacao(alvo);
    const chaveAtacante = Object.keys(s.personagens || {}).find(n => mesmoNome(n, pedido.atacante));
    if (chaveAtacante) s.setAlvoSelecionado?.(idAlvoPersonagem(chaveAtacante));
    enviarParaFeed({ tipo: 'sistema', nome: nome || alvo, ts: Date.now(), texto: `⚔️ ${alvo} vai contra-atacar ${pedido.atacante} antes do golpe!`, defesaEscolha: { id: pedidoId, alvo, escolha: CONTRA_ATACAR, porMestre: false } });
    return true;
}

export function cancelarPedido(pedidoId, { nome = 'SISTEMA' } = {}) {
    // O guardado aqui sabe de todas as escolhas; o do Feed, repostado, só das de quem faltava.
    const pendente = lerPendentes().find(p => p.id === pedidoId);
    devolverReacoesDaDefesa(pedidoId, pendente ? escolhasGuardadas(pendente) : (pedidosVisiveis(estado().feedCombate).find(p => p.id === pedidoId) || {}).escolhas);
    esquecer(pedidoId);
    enviarParaFeed({ tipo: 'sistema', nome, ts: Date.now(), texto: `🛡️ ${nome} cancelou um ataque que aguardava a defesa.`, defesaCancelada: { id: pedidoId } });
}

const REPOSTAR_APOS_MS = 30000;
const FEED_CHEIO = 45; // o Feed guarda as últimas 50 entradas: com ele quase cheio, um pedido antigo pode ter saído
const repostadoEm = new Map();

// Só calcula com as fichas já carregadas (depois de um recarregamento elas chegam depois do Feed).
function fichasProntas(pendente) {
    const s = estado();
    // '' = nome que ainda não tem ficha salva (não bloqueia, como no salvamento); outro dono = a minha ainda não carregou.
    if (s.fichaDono && s.fichaDono !== s.meuNome) return false;
    return pendente.alvos.every(a => !!fichaDe(a.nome));
}

// Entre abas do mesmo aparelho só uma mexe no golpe guardado.
function comTrava(id, fn) {
    const travas = typeof navigator !== 'undefined' ? navigator.locks : null;
    if (travas && travas.request) travas.request(`rpg-${id}`, fn);
    else fn();
}

// 🔀 Troca o alvo do golpe guardado e pede a defesa ao novo. Se ele não pode mais receber (saiu de perto, caiu), vale a Esquiva de quem tentou.
function aplicarRedirecionamento(id, alvo) {
    const lista = lerPendentes();
    const pendente = lista.find(p => p.id === id);
    const escolha = pendente && pendente.escolhas && pendente.escolhas[alvo];
    if (!escolha || escolha.escolha !== REDIRECIONAR) return;
    const s = estado();
    const nomeAtacante = pendente.feedBase.nome;
    const reacao = reacaoDeRedirecionar(fichaSemInstintoContra(fichaDe(alvo), fichaDe(nomeAtacante)));
    const para = pendente.semRedirecionar || golpeEmArea(pendente) || !reacao ? null : quemPodeReceber(nomeAtacante, alvo, reacao.alcance).find(n => mesmoNome(n, escolha.para));
    const trocar = (novo) => gravarPendentes(lista.map(p => (p.id === id ? novo : p)));
    if (!para) {
        trocar({ ...pendente, semRedirecionar: true, escolhas: { ...pendente.escolhas, [alvo]: { escolha: 'evasiva', porMestre: false } } });
        enviarParaFeed({ tipo: 'sistema', nome: 'SISTEMA', ts: Date.now(), texto: `🔀 Não deu para jogar o golpe em ${escolha.para} (não está mais ao lado): ${alvo} se defende com Esquiva. O Mestre pode devolver a Reação.` });
        resolverPendentes(s.feedCombate);
        return;
    }
    const alvoId = idAlvoPersonagem(para);
    const novo = { ...pendente, semRedirecionar: true, escolhas: {}, alvos: pendente.alvos.map(a => (a.nome === alvo ? montarAlvoDoPedido({ nome: para, alvoId, nomeAtacante, fichaAtacante: fichaDe(nomeAtacante), principal: true, semDefesa: pendente.semDefesa }) : a)) };
    trocar(novo);
    // O Dano segue o alvo mirado: a mira de quem atacou acompanha o golpe.
    if (s.alvoSelecionado === idAlvoPersonagem(alvo)) s.setAlvoSelecionado?.(alvoId);
    enviarParaFeed({ tipo: 'sistema', nome: nomeAtacante, ts: Date.now(), texto: `🛡️ O golpe de ${nomeAtacante} agora vai em ${para}: aguardando a escolha de defesa.`, defesaPedido: pedidoParaFeed(novo, [para]) });
}

// 🧠 Quem está ligado a ele desviou o golpe: vai em outro (que escolhe a própria defesa) ou é cancelado.
function aplicarDesvioNervoso(id, { dono, para }) {
    const lista = lerPendentes();
    const pendente = lista.find(p => p.id === id);
    if (!pendente || pendente.desviado) return;
    const nomeAtacante = pendente.feedBase.nome;
    const alvo = pendente.alvos.length === 1 && !golpeEmArea(pendente) ? pendente.alvos[0].nome : '';
    const novoAlvo = para && alvo ? quemPodeReceber(nomeAtacante, alvo, CENA_INTEIRA).find(n => mesmoNome(n, para)) : null;
    if (!novoAlvo) { cancelarPorContra(id, dono, { porNervos: true }); return; }
    const s = estado();
    devolverReacoesDaDefesa(id, escolhasGuardadas(pendente));
    const novo = { ...pendente, desviado: true, semRedirecionar: true, escolhas: {}, alvos: [montarAlvoDoPedido({ nome: novoAlvo, alvoId: idAlvoPersonagem(novoAlvo), nomeAtacante, fichaAtacante: fichaDe(nomeAtacante), principal: true, semDefesa: pendente.semDefesa })] };
    gravarPendentes(lista.map(p => (p.id === id ? novo : p)));
    if (s.alvoSelecionado === idAlvoPersonagem(alvo)) s.setAlvoSelecionado?.(idAlvoPersonagem(novoAlvo));
    enviarParaFeed({ tipo: 'sistema', nome: nomeAtacante, ts: Date.now(), texto: `🛡️ O golpe de ${nomeAtacante} agora vai em ${novoAlvo}: aguardando a escolha de defesa.`, defesaPedido: pedidoParaFeed(novo, [novoAlvo]) });
}

// ⚔️ O contra-ataque de `quem` acertou: o golpe sai no Feed como cancelado, sem atingir ninguém. Continua sendo um Acerto para o Dano de quem
// atacou não pegar um golpe anterior. `porNervos`: não foi um contra-ataque, e sim o corpo dele que não obedeceu.
function cancelarPorContra(id, quem, { porNervos = false } = {}) {
    const pendente = lerPendentes().find(p => p.id === id);
    if (!pendente) return;
    devolverReacoesDaDefesa(id, escolhasGuardadas(pendente));
    esquecer(id);
    const s = estado();
    const { feedBase } = pendente;
    const itens = pendente.alvos.map(a => ({ nome: a.nome, acertou: false, cancelado: true, ...(a.extras || {}) }));
    enviarParaFeed({ ...feedBase, ts: Date.now(), alvosArea: itens, areaEf: 0, defesaPedidoId: id, golpeCancelado: quem, ...(porNervos ? { porNervos: true } : {}) });
    enviarParaFeed({ tipo: 'sistema', nome: 'SISTEMA', ts: Date.now(), texto: porNervos ? `🧠 O corpo de ${Object.values(s.cenario?.tokensOcultos || {}).includes(feedBase.nome) ? 'quem atacou' : feedBase.nome} não obedeceu: o golpe foi cancelado!` : `⚔️ O contra-ataque de ${quem} acertou primeiro: o golpe de ${feedBase.nome} foi cancelado!` });
    // A Zona que o golpe em área já tinha deixado no Mapa sai junto.
    const zonas = s.cenario?.zonas;
    if (feedBase.zonaIdGerada && Array.isArray(zonas) && zonas.some(z => z && z.id === feedBase.zonaIdGerada)) salvarCenarioCompleto({ ...s.cenario, zonas: zonas.filter(z => !z || z.id !== feedBase.zonaIdGerada) });
}

function publicar(id) {
    const pendente = lerPendentes().find(p => p.id === id);
    if (!pendente) return;
    const nomes = pendente.alvos.filter(a => a.escolher).map(a => a.nome);
    if (nomes.some(n => !(pendente.escolhas || {})[n] || pendente.escolhas[n].escolha === REDIRECIONAR || escolheuContra(pendente.escolhas[n])) || !fichasProntas(pendente)) return;
    // Sai da lista ANTES de publicar: o Feed muda a cada envio e não pode publicar duas vezes.
    esquecer(id);
    const s = estado();
    // 🧠 Golpe que a Esquiva não evita: o Nervo não tira ninguém do caminho. O aliado se defende com Bloqueio e a Reação volta para quem tentou.
    const escolhas = { ...pendente.escolhas };
    pendente.alvos.filter(a => (escolhas[a.nome] || {}).nervos && a.automatico && a.automatico.evasiva).forEach((a) => {
        const quem = Object.keys({ ...(s.personagens || {}), [s.meuNome]: s.minhaFicha }).find(n => mesmoNome(n, escolhas[a.nome].nervos));
        escolhas[a.nome] = { escolha: 'resistencia', porMestre: false };
        if (quem && fichaDe(quem)) gastarReacao(quem, true);
        enviarParaFeed({ tipo: 'sistema', nome: 'SISTEMA', ts: Date.now(), texto: `🧠 Não dá para tirar ${Object.values(s.cenario?.tokensOcultos || {}).includes(a.nome) ? 'o aliado' : a.nome} do caminho deste golpe: vale o Bloqueio, e a Reação de quem tentou voltou.` });
    });
    const { itens, revelacoes } = resolverPedido(pendente, escolhas, (a, escolha) => {
        const ficha = fichaDe(a.nome);
        const evasao = golpeEmArea(pendente) && escolha === 'evasiva' ? evasaoDaFicha(ficha) : 0;
        const desviar = (escolhas[a.nome] || {}).nervos ? () => true : mesmoNome(a.nome, pendente.feedBase.nome) ? null : () => tentarDesviar(ficha, fichaDe(pendente.feedBase.nome));
        return { defesa: caDe(ficha, escolha), poderAlvo: getPoderParaDisputa(ficha, s.divisorPoderMesa), evasao, desviar };
    });
    const automatico = itens.length === 1 && !!itens[0].automatico;
    enviarParaFeed({ ...pendente.feedBase, ts: Date.now(), alvosArea: itens, defesaPedidoId: pendente.id, ...(automatico ? { acertoAutomatico: true } : {}) });
    revelacoes.forEach(r => enviarParaFeed({ tipo: 'sistema', nome: 'SISTEMA', ts: Date.now(), texto: textoDaRevelacao(pendente.feedBase.nome, r) }));
    itens.filter(i => i.desviou).forEach(i => enviarParaFeed({ tipo: 'sistema', nome: 'SISTEMA', ts: Date.now(), texto: (escolhas[i.nome] || {}).nervos ? `🧠 Um Nervo tirou ${i.nome} do caminho.` : `🏹 ${i.nome} desviou do projétil de ${pendente.feedBase.nome}.` }));
    const textos = dispararResultadoDoAcerto(itens, { atacanteSouEu: pendente.atacanteSouEu, nomeAtacante: pendente.feedBase.nome });
    if (textos && textos.length > 0) enviarParaFeed({ tipo: 'sistema', nome: 'SISTEMA', ts: Date.now(), texto: `🔔 ${textos.join(' · ')}` });
}

// Publica o Acerto dos golpes guardados aqui em que todos já escolheram (e esquece os cancelados/já publicados). As escolhas
// ficam gravadas junto do golpe assim que chegam, porque o Feed só guarda as entradas recentes.
export function resolverPendentes(feed) {
    lerPendentes().forEach((pendente) => {
        const id = pendente.id;
        if (pedidoFechadoNoFeed(feed, id)) { esquecer(id); return; }
        const desvio = pendente.desviado ? null : desvioNervosoNoFeed(feed, id);
        if (desvio) { if (fichasProntas(pendente)) comTrava(id, () => aplicarDesvioNervoso(id, desvio)); return; }
        const nomes = pendente.alvos.filter(a => a.escolher).map(a => a.nome);
        const escolhas = escolhasDoFeed(feed, id, nomes, pendente.escolhas);
        // Também quando muda: a defesa escolhida depois do contra-ataque entra no lugar dele.
        if (nomes.some(n => (escolhas[n] || {}).escolha !== ((pendente.escolhas || {})[n] || {}).escolha)) gravarPendentes(lerPendentes().map(p => (p.id === id ? { ...p, escolhas } : p)));
        const redirecionou = nomes.find(n => escolhas[n] && escolhas[n].escolha === REDIRECIONAR);
        if (redirecionou) { if (fichasProntas(pendente)) comTrava(id, () => aplicarRedirecionamento(id, redirecionou)); return; }
        const venceu = nomes.find(n => escolheuContra(escolhas[n]) && resultadoDoContra(feed, { id, atacante: pendente.feedBase.nome }, n));
        if (venceu) { comTrava(id, () => cancelarPorContra(id, venceu)); return; }
        const faltam = nomes.filter(n => !escolhas[n] || escolheuContra(escolhas[n]));
        if (faltam.length === 0) {
            comTrava(id, () => publicar(id));
            return;
        }
        // O pedido saiu do Feed antes de todos escolherem: pede de novo a quem falta.
        // Só a janela recente conta: quem recarrega recebe apenas as últimas entradas, mesmo que este aparelho tenha mais.
        const noFeed = (feed || []).slice(-FEED_CHEIO).some(f => f && f.defesaPedido && f.defesaPedido.id === id);
        if (!noFeed && (feed || []).length >= FEED_CHEIO && Date.now() - (repostadoEm.get(id) || 0) > REPOSTAR_APOS_MS) {
            repostadoEm.set(id, Date.now());
            enviarParaFeed({ tipo: 'sistema', nome: pendente.feedBase.nome, ts: Date.now(), texto: `🛡️ ${pendente.feedBase.nome} ainda aguarda a defesa de ${faltam.join(', ')}.`, defesaPedido: pedidoParaFeed({ ...pendente, escolhas }, faltam) });
        }
    });
}

// Pedidos para a tela: os do Feed mais os guardados aqui que já saíram dele (para sempre dar para cancelar).
export function pedidosVisiveis(feed) {
    const lista = lerPedidos(feed);
    lerPendentes().forEach((p) => {
        if (lista.some(x => x.id === p.id) || pedidoFechadoNoFeed(feed, p.id)) return;
        lista.push({ id: p.id, atacante: p.feedBase.nome, ts: p.feedBase.ts, alvos: p.alvos.filter(a => a.escolher).map(a => a.nome), escolhas: p.escolhas || {}, area: golpeEmArea(p), semRedirecionar: !!p.semRedirecionar, ...(p.elemento ? { elemento: p.elemento } : {}), ...(p.feedBase.contraDe ? { contraDe: p.feedBase.contraDe } : {}) });
    });
    return lista;
}
