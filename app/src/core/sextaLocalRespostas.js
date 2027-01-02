// ==========================================
// ⚡ SEXTA-FEIRA LOCAL (responder) — lógica pura.
//
// Transforma um plano de core/sextaLocal.js em resposta pronta, na hora e sem IA. Os dados vêm de `executar(ferramenta, args)`,
// o MESMO executor que a IA usa (components/ia/AIFormContext.jsx): mesmas contas e mesmas permissões (o jogador só vê o público
// dos outros). O tom segue core/personalidadeSexta.js: cúmplice com o criador, parceira do Mestre, deboche com os jogadores
// (e só o que foi perguntado), fria com a Vida baixa.
// Resposta: { texto, fala? (o que a voz lê, se o texto for longo), acao? } ou null (não deu: quem chama decide).
// ==========================================
import { CONDICOES_BASE, overridesDoCompendio, mesclarCompendio, comTextoDeCodigo } from './compendioBase.js';
import { definicaoEstadoNovo } from './estadosNovos.js';
import { ESTADOS, nomeDoEstado, iconeDoEstado, condicoesDaFicha, resumoDosEstados } from './condicoes.js';
import { resumirEfeitoParaCartao } from './efeitoResumo.js';
import { acharItemPorNome, acharNoCompendio, semAcento } from './sextaLocal.js';
import { comentario, reacaoAoMomento, falaDeConversa } from './falasSexta.js';
import { jogarPpt } from './papoSexta.js';
import { responderNovidades } from './novidades.js';
import { ehCriadorLogado } from './confiancaSexta.js';
import { responderAnalise } from './sextaLocalAnalise.js';
import { fatosDaMemoria } from './sextaFeiraSessao.js';
import { catalogoBase, acharPorNome, raridadesDaEntrada, resumoDoItem, rotuloDoGrupo } from './catalogoItens.js';
import { ROTULO_RARIDADE } from './danoRaridade.js';

const LIMITE_LISTA = 30;
const LIMITE_DESCRICAO = 900;
const LIMITE_FALA = 320;

const fmt = (n) => (Number(n) || 0).toLocaleString('pt-BR');
const comoLista = (v) => (Array.isArray(v) ? v : (v && typeof v === 'object' ? Object.values(v) : [])).filter(x => x && typeof x === 'object');
const cortar = (t, max) => { const s = String(t || '').trim(); return s.length > max ? `${s.slice(0, max).replace(/\s+\S*$/, '')}…` : s; };
// Vida guardada acima do máximo (o máximo caiu depois): mostra o teto, como a ficha.
const atualDe = (v) => (Number(v.maximo) > 0 ? Math.min(Number(v.atual) || 0, v.maximo) : v.atual);
const NOME_VITAL = { vida: 'Vida', mana: 'Mana', aura: 'Aura', chakra: 'Chakra', corpo: 'Corpo' };
const ICONE_VITAL = { vida: '❤️', mana: '🔷', aura: '🔥', chakra: '🌀', corpo: '💪' };

export { comentario }; // as falas moram em core/falasSexta.js
const juntar = (...partes) => partes.filter(Boolean).join(' ');
const depois = (fala) => (fala ? ` ${fala}` : '');

// Erro de uma ferramenta, sem as dicas escritas para a IA ("Use listar_personagens...").
export function limparErro(erro) {
    return String(erro || '').split(/(?<=[.!?:])\s+/).filter(f => !/[a-z]+_[a-z]+|^Use |^Chame /.test(f)).join(' ').trim().replace(/:$/, '.') || 'Não achei isso no sistema.';
}
// Texto do guia de regras sem o que é instrução para a IA (ferramentas, módulos do código).
export function limparRegra(texto) {
    return String(texto || '')
        .replace(/\s*\((?:[^()]*\b(?:core|components|services)\/[^()]*)\)/g, '')
        .split(/(?<=[.!?])\s+(?=[A-ZÁÉÍÓÚÂÊÔÃÕÀ0-9(🛡️🎯💠♾️⚔️\[])/u)
        .filter(f => !/propor_|ver_item|consultar_|ler_aba|buscar_lore|não revele|nao revele|^Ao criar\b/i.test(f))
        .join(' ')
        .replace(/\b([a-z]+(?:_[a-z]+)+)\b/g, (m) => m.replace(/_/g, ' '))
        .trim();
}

function textoDoItem(achado, tom) {
    const { campo, item: i } = achado;
    const cab = [i.categoria, i.elemento, campo === 'inventario' ? [i.tipo, i.armaTipo, i.raridade].filter(Boolean).join(' · ') : '', i.pasta ? `📂 ${i.pasta}` : ''].filter(Boolean).join(' · ');
    const linhas = [`**${i.nome}**${cab ? ` (${cab})` : ''}`];
    const desc = cortar(i.descricao || i.desc, LIMITE_DESCRICAO);
    if (desc) linhas.push(desc);
    const qtd = Number(i.dadosQtd) > 0 ? i.dadosQtd : i.dadosExtraQtd;
    const faces = Number(i.dadosQtd) > 0 ? i.dadosFaces : i.dadosExtraFaces;
    const fatos = [];
    if (Number(qtd) > 0) fatos.push(`🎲 ${qtd}d${faces}${i.tipoDano ? ` ${i.tipoDano}` : ''}`);
    else if (i.dano) fatos.push(`🎲 ${i.dano}`);
    const custo = campo === 'poderes' ? i.custoPercentual : campo === 'ataquesElementais' ? i.custoValor : 0;
    if (Number(custo) > 0) fatos.push(`⛽ custo ${custo}%${i.energiaCombustao ? ` de ${i.energiaCombustao}` : ''}`);
    if (campo === 'poderes') fatos.push(i.ativa ? '🟢 ligado' : '⚪ desligado');
    if (campo === 'inventario' || campo === 'ataquesElementais') fatos.push(i.equipado ? '🟢 equipado' : '⚪ guardado');
    if (fatos.length) linhas.push(fatos.join(' · '));
    const efeitos = [...comoLista(i.efeitos).map(e => resumirEfeitoParaCartao(e)), ...comoLista(i.efeitosPassivos).map(e => resumirEfeitoParaCartao(e, 'passivo '))].filter(Boolean);
    if (efeitos.length) linhas.push(efeitos.slice(0, 12).map(e => `- ${e}`).join('\n'));
    if (i.efeitoMesa) linhas.push(`📜 ${cortar(i.efeitoMesa, 300)}`);
    if (linhas.length === 1 || (!desc && !efeitos.length)) linhas.push(tom === 'jogador' ? 'Sem descrição escrita. Alguém ficou com preguiça.' : 'Ainda não tem descrição escrita.');
    return linhas.join('\n\n');
}

function textoDoEstado(id, estado) {
    const novo = definicaoEstadoNovo(id);
    const doCompendio = mesclarCompendio(CONDICOES_BASE, overridesDoCompendio(estado.personagens, estado.minhaFicha).condicoes).find(c => c.id === id);
    const desc = (doCompendio && doCompendio.desc) || (novo && novo.desc) || '';
    return desc ? `${iconeDoEstado(id)} **${nomeDoEstado(id)}**\n\n${desc}` : '';
}

const EXEMPLOS = '- "quanto de vida eu tenho?", "como estou?", "me atualiza"\n- "de quem é a vez?", "o que aconteceu?", "distância até o Fulano"\n- "o que faz <poder, técnica ou item>?", "o que é Sangrando?", "como funciona Modo Logia?"\n- "abre o mapa", "marca o Fulano no mapa", "quais as últimas mudanças?"';
const MAIS_EXEMPLOS = '- "manda um recado para Fulano: ...", "o que mudou no Mapa?", "detalha a última mudança"\n- "o que você lembra?", "últimas falas", "lê Técnicas de Fogo na minha ficha de referência"\n- "qual minha técnica mais forte?", "compara <uma> com <outra>", "avalia <poder>", "me dá uma dica"\n- "rola 2d6+3", "sorteia entre A, B e C", "me conta uma piada", "me motiva"\n- "quanto é 15% de 8000?", "que horas são?", "me conta uma curiosidade", "pedra, papel e tesoura"';
const AJUDA_CRIAR = '- Criar: "crie uma técnica de fogo que queima", "crie uma Forma com poder x5", "crie uma espada lendária que rouba vida", "crie um combo: Soco, Chute, Joelhada". Ajustar: "mais forte", "deixa a <técnica> com alcance 10"';
const AJUDA_COMANDOS = '- Mexer na ficha: "liga a <Forma>", "equipa a <arma>", "gasta 10% de mana", "tomei 500 de dano", "me cura em 20%", "estou sangrando", "passa o turno", "desfazer"\n- Avisos: "só avisa o importante", "para de me avisar", "volta a me avisar", "fala os avisos"\n- IA: "para de usar a IA", "volta a usar a IA", "quanto de IA eu gastei hoje?"';
const AJUDA_MESTRE = '- Mestre: "dá 300 de dano no Fulano", "põe sangrando no Fulano por 2 turnos", "liga a <Forma> do Fulano", "poder do grupo", "crie o npc Fulano", "monte a tier list", "memoriza que ...", "coloca chuva no mapa"';

// Quando não há plano (ou ele falhou) e a IA não pode responder. `motivo`: 'soLocal' | 'semResposta' | 'cota' (`volta`: quando ela volta).
// `recentes`: as últimas respostas dela (não repete fala nem a lista de exemplos); `sugestoes`: há botões de "você quis dizer".
export function respostaSemIA({ motivo = 'soLocal', volta = '', jaMexeu = false, motivoDaFalha = 'ela não me atendeu agora', criacao = false, tom = 'jogador', persona = 'sexta', recentes = [], sugestoes = false, sorteio = Math.random() } = {}) {
    const chefe = persona === 'bb' ? ', Senpai' : tom === 'criador' ? ', chefe' : tom === 'mestre' ? ', Mestre' : '';
    if (criacao) {
        return `Isso eu só crio com a IA${chefe}${motivo === 'soLocal' ? ', e ela está desligada' : motivo === 'cota' ? `, e a cota dela acabou${volta ? ` (volta ${volta})` : ''}` : `, e ${motivoDaFalha}`}. Sem ela eu já faço técnica, poder, Forma, item, Combo e Follow Up: diga "crie uma técnica de fogo que queima" e eu pergunto o que faltar (para o Mestre, NPC e Tier List também: "crie o npc Fulano").`;
    }
    const jaViuExemplos = recentes.some(r => typeof r === 'string' && r.includes('"quanto de vida eu tenho?"'));
    const exemplos = jaViuExemplos ? 'Diga "ajuda" para rever o que eu respondo na hora.' : `O que eu respondo na hora:\n${EXEMPLOS}`;
    const naHora = sugestoes ? 'Ou era alguma destas? Essas eu respondo na hora.' : `O que é da mesa continua na hora:\n${EXEMPLOS}`;
    if (motivo === 'cota') return `${volta ? `A cota grátis da IA acabou${chefe}. Volta **${volta}**, e até lá eu nem tento, para não gastar à toa.` : `A cota grátis da IA acabou no modelo que eu estava usando${chefe}. ${jaMexeu ? 'Antes disso eu já tinha mexido em algo na mesa: confira antes de tocar em ↻.' : 'Toque em ↻ que eu tento por outro.'}`} ${naHora}`;
    if (motivo !== 'soLocal') return `Essa eu só respondo com a IA${chefe}, e ${motivoDaFalha}. ${jaMexeu ? 'Antes disso eu já tinha mexido em algo na mesa: confira antes de tocar em ↻.' : 'Toque em ↻ para eu tentar de novo.'} ${naHora}`;
    const fala = comentario('naoSei', { tom, persona, recentes, sorteio });
    return `${juntar(fala, `Isso não está no sistema${fala ? '' : chefe}, e no modo só local eu não invento.`)} ${sugestoes ? 'Era alguma destas?' : exemplos}`;
}

// 📄 O texto da ficha de referência sem as marcas que são para a IA ("══ 📂 PARTE", "▸ [caminho]").
const textoDaReferencia = (t) => String(t || '').replace(/^══ .* ══\n?/gm, '').replace(/^▸ \[(.+?)\]( \(continuação\))?$/gm, (_, c, cont) => `**${c}**${cont || ''}`).trim();
const TAMANHO_DA_PARTE = 2800;
function emPartes(texto) {
    const partes = [];
    let resto = texto;
    while (resto.length > TAMANHO_DA_PARTE) {
        let corte = resto.lastIndexOf('\n', TAMANHO_DA_PARTE);
        if (corte < TAMANHO_DA_PARTE / 2) corte = resto.lastIndexOf(' ', TAMANHO_DA_PARTE);
        if (corte < TAMANHO_DA_PARTE / 2) corte = TAMANHO_DA_PARTE;
        partes.push(resto.slice(0, corte).trim());
        resto = resto.slice(corte).trim();
    }
    if (resto) partes.push(resto);
    return partes;
}
const palavrasDe = (t) => semAcento(t).split(/[^a-z0-9]+/).filter(p => p.length >= 3);

// Respostas curtas em que cabe uma reação ao momento, e o que cada uma já diz por si.
const CABE_REACAO = { vital: [], energias: [], resumo: ['cansaco'], poder: [], fadiga: ['cansaco'], pontosPrestigio: [], vez: ['suaVez'], ordem: ['suaVez'], feed: [], meusEstados: [], ativos: [], listar: [], distancia: [], posicoes: [], personagens: [], grupo: [], briefing: ['cansaco', 'suaVez'] };

// A resposta do plano, e às vezes uma reação dela ao momento (sorte nos dados, madrugada, a vez...). Parâmetros extras:
// `recentes`: textos das últimas respostas dela (não repete fala); `momento`: core/falasSexta.js > reacaoAoMomento.
export async function responderLocal(plano, opcoes = {}) {
    const sorteio = opcoes.sorteio === undefined ? Math.random() : opcoes.sorteio;
    const r = await responderPlano(plano, { ...opcoes, sorteio });
    const exceto = r && !r.erro && !r.acao ? CABE_REACAO[plano.id] : null;
    if (!exceto || !opcoes.momento || !(sorteio >= 0.5)) return r; // abaixo disso a resposta já pode ter um comentário
    const reacao = reacaoAoMomento(opcoes.momento, { tom: opcoes.tom, persona: opcoes.persona, recentes: opcoes.recentes, sorteio: (sorteio - 0.5) * 2, exceto });
    return reacao ? { ...r, texto: `${r.texto}${r.texto.includes('\n') ? '\n\n' : ' '}${reacao}` } : r;
}

// `estado`: o mesmo das ferramentas ({ meuNome, isMestre, minhaFicha, personagens }). `executar(nome, args)` → resultado da ferramenta.
// `semIA`: não há para quem passar a pergunta (um erro vira a resposta, em vez de null).
async function responderPlano(plano, { estado = {}, executar, tom = 'jogador', persona = 'sexta', semIA = false, sorteio = Math.random(), recentes = [], momento = null, acaso = Math.random } = {}) {
    if (!plano || typeof executar !== 'function') return null;
    const a = plano.args || {};
    const voz = { tom, persona, sorteio, recentes };
    const tocou = (tipo, dados) => comentario(tipo, { ...voz, ...(dados ? { dados } : {}) });
    const nivelDaFadiga = (pct) => (pct >= 70 ? 'fadigaAlta' : pct >= 30 ? 'fadigaMedia' : 'fadigaBaixa');
    const falhou = (r) => (semIA || plano.acao ? { texto: limparErro(r && r.erro), erro: true, ...(plano.acao ? { acao: true } : {}) } : null);
    const pedir = async (nome, args) => { try { return (await executar(nome, args)) || { erro: '' }; } catch (e) { return { erro: '' }; } };
    const ficha = estado.minhaFicha || null;
    const ehEu = (nome) => !nome || nome === estado.meuNome;

    const analise = await responderAnalise(plano, { ficha, estado, pedir, achar: (nome) => acharItemPorNome(ficha, nome) });
    if (analise) return analise.erro !== undefined ? falhou(analise) : analise;
    switch (plano.id) {
        case 'vital': {
            const r = await pedir('consultar_ficha', a.alvo ? { nome: a.alvo } : {});
            if (r.erro !== undefined) return falhou(r);
            if (!r.vitais) { // outro personagem, visto por um jogador
                if (a.vital !== 'vida' || r.vidaPorcentagem === null || r.vidaPorcentagem === undefined) return { texto: tom === 'criador' ? `${NOME_VITAL[a.vital]} de ${r.nome} eu não consigo abrir daqui: só o dono e o Mestre veem.` : `${NOME_VITAL[a.vital]} de ${r.nome}? Isso é entre ele e o Mestre.` };
                return { texto: `${ICONE_VITAL.vida} ${r.nome} está com **${fmt(r.vidaPorcentagem)}%** de Vida.` };
            }
            const v = r.vitais[a.vital];
            if (!v) return falhou({ erro: `Não achei ${NOME_VITAL[a.vital]} nessa ficha.` });
            const dele = ehEu(r.nome) ? '' : ` de ${r.nome}`;
            const pct = Number(v.porcentagem) || 0;
            const tipo = a.vital === 'vida' ? (pct >= 95 ? 'cheia' : pct >= 65 ? 'boa' : pct <= 25 && tom === 'perigo' ? 'critica' : 'media') : pct <= 20 ? 'energiaBaixa' : pct >= 95 ? 'energiaCheia' : '';
            const nota = ehEu(r.nome) ? tocou(tipo) : '';
            return { texto: juntar(`${ICONE_VITAL[a.vital]} ${NOME_VITAL[a.vital]}${dele}: **${fmt(atualDe(v))}** de ${fmt(v.maximo)} (${fmt(v.porcentagem)}%).`, nota) };
        }
        case 'energias': {
            const r = await pedir('consultar_ficha', {});
            if (r.erro !== undefined || !r.vitais) return falhou(r);
            return { texto: ['mana', 'aura', 'chakra', 'corpo'].filter(k => r.vitais[k]).map(k => `${ICONE_VITAL[k]} ${NOME_VITAL[k]}: **${fmt(atualDe(r.vitais[k]))}** de ${fmt(r.vitais[k].maximo)} (${fmt(r.vitais[k].porcentagem)}%)`).concat(['mana', 'aura', 'chakra', 'corpo'].some(k => r.vitais[k] && r.vitais[k].porcentagem <= 20) ? tocou('energiaBaixa') || [] : []).join('\n') || 'Sem energias nessa ficha.' };
        }
        case 'resumo': {
            const r = await pedir('consultar_ficha', a.alvo ? { nome: a.alvo } : {});
            if (r.erro !== undefined) return falhou(r);
            if (!r.vitais) return { texto: `**${r.nome}** · ${r.raca} · ${r.classe}${r.vidaPorcentagem === null ? '' : ` · ❤️ ${fmt(r.vidaPorcentagem)}%`}` };
            const vit = Object.keys(NOME_VITAL).filter(k => r.vitais[k]).map(k => `${ICONE_VITAL[k]} ${NOME_VITAL[k]} ${fmt(r.vitais[k].porcentagem)}%`).join(' · ');
            const ligados = [...(r.formasAtivas || []), ...(r.poderesAtivos || [])];
            const fichaDele = ehEu(r.nome) ? ficha : (estado.personagens || {})[r.nome];
            const estados = condicoesDaFicha(fichaDele || {}).map(c => `${iconeDoEstado(c.id)} ${nomeDoEstado(c.id)}${c.stacks > 1 ? ` x${c.stacks}` : ''}`);
            const texto = [
                `**${r.nome}** · Poder **${fmt(r.poderCalculado)}** · Fadiga ${fmt(r.fadigaPorcentagem)}%`, vit,
                ligados.length ? `🟢 Ligado: ${ligados.slice(0, 12).join(', ')}` : '⚪ Nada ligado',
                estados.length ? `Estados: ${estados.join(', ')}` : '',
            ].filter(Boolean).join('\n');
            return { texto };
        }
        case 'poder': {
            const r = await pedir('consultar_ficha', a.alvo ? { nome: a.alvo } : {});
            if (r.erro !== undefined) return falhou(r);
            if (r.poderCalculado === undefined) return { texto: `O Poder de ${r.nome} só o dono e o Mestre veem.` };
            return { texto: `⚡ Poder${ehEu(r.nome) ? '' : ` de ${r.nome}`}: **${fmt(r.poderCalculado)}**${Number(r.supressaoPoder) < 100 ? ` (suprimido a ${fmt(r.supressaoPoder)}%)` : ''}.${ehEu(r.nome) ? depois(tocou('poder')) : ''}` };
        }
        case 'fadiga': {
            const r = await pedir('consultar_ficha', {});
            if (r.erro !== undefined || r.fadigaPorcentagem === undefined) return falhou(r);
            return { texto: juntar(`😮‍💨 Fadiga em **${fmt(r.fadigaPorcentagem)}%**.`, tocou(nivelDaFadiga(Number(r.fadigaPorcentagem) || 0))) };
        }
        case 'pontosPrestigio': {
            const r = await pedir('consultar_ficha', {});
            if (r.erro !== undefined || r.pontosPrestigioDisponiveis === undefined) return falhou(r);
            return { texto: juntar(`🏅 Você tem **${fmt(r.pontosPrestigioDisponiveis)}** ponto(s) de Prestígio para distribuir.`, tocou(Number(r.pontosPrestigioDisponiveis) > 0 ? 'pontosSobrando' : 'semPontos')) };
        }
        case 'projetarFadiga': {
            const r = await pedir('projetar_fadiga', a);
            if (r.erro !== undefined) return falhou(r);
            const nota = 'Conta com tudo ligado como está agora; dano recebido muda o resultado.';
            if (a.fadigaAlvo !== undefined) {
                const q = r.turnosAteAlvo;
                return { texto: `${q === 0 ? `Você já está em ${fmt(r.fadigaInicial)}% de Fadiga.` : `Você chega a ${a.fadigaAlvo}% de Fadiga em **${q} turno(s)** (agora: ${fmt(r.fadigaInicial)}%).`} ${nota}` };
            }
            const fim = (r.porTurno || [])[r.porTurno.length - 1];
            return fim ? { texto: `Em ${fim.turno} turno(s) a Fadiga vai de ${fmt(r.fadigaInicial)}% para **${fmt(fim.fadiga)}%**. ${nota}` } : falhou({ erro: '' });
        }
        case 'simularPrestigio': {
            const r = await pedir('simular_prestigio', a);
            if (r.erro !== undefined) return falhou(r);
            return { texto: [`+${fmt(a.pontos)} em ${NOME_VITAL[r.categoria]}: Prestígio ${fmt(r.prestigioAntes)} → **${fmt(r.prestigioDepois)}**, Poder ${fmt(r.poderAntes)} → **${fmt(r.poderDepois)}** (+${fmt(r.ganhoDePoder)}).`, ...(r.avisos || []).map(x => `⚠️ ${x}`), 'É só simulação: nada mudou na ficha.'].join('\n') };
        }
        case 'vez': case 'ordem': {
            const r = await pedir('estado_combate', {});
            if (r.erro !== undefined) return falhou(r);
            if (!r.emCombate) return { texto: juntar(`Nenhum combate em andamento${r.cena && r.cena !== 'desconhecida' ? ` em ${r.cena}` : ''}.`, tocou('semCombate')) };
            if (plano.id === 'ordem') return { texto: `⚔️ Ordem de turno:\n${r.ordemDeTurno.map(e => `${e.posicao}. ${e.nome === r.vezDe ? `**${e.nome}** ◀` : e.nome}${e.iniciativa !== undefined && e.iniciativa !== null ? ` (${e.iniciativa})` : ''}`).join('\n')}`, fala: `Vez de ${r.vezDe}. Depois, ${r.proximo}.` };
            const minha = r.vezDe === estado.meuNome;
            return { texto: juntar(minha ? `🎯 É a **sua** vez. Depois vem ${r.proximo}.` : `🎯 Vez de **${r.vezDe}**. Depois vem ${r.proximo === estado.meuNome ? '**você**' : r.proximo}.`, comentario(minha ? 'minhaVez' : 'naoEMinha', voz)) };
        }
        case 'feed': {
            const r = await pedir('feed_recente', { quantidade: 5 });
            if (r.erro !== undefined) return falhou(r);
            return (r.eventos || []).length ? { texto: `🗒️ Por último no Feed:\n${r.eventos.map(e => `- ${e}`).join('\n')}`, fala: 'Coloquei os últimos eventos na tela.' } : { texto: 'O Feed está vazio por enquanto.' };
        }
        case 'meusEstados': {
            if (!ficha) return falhou({ erro: '' });
            const lista = condicoesDaFicha(ficha);
            if (!lista.length) return { texto: juntar('✅ Nenhum estado em você agora.', tocou('limpo')) };
            return { texto: `Em você agora: ${lista.map(c => `${iconeDoEstado(c.id)} **${nomeDoEstado(c.id)}**${c.stacks > 1 ? ` x${c.stacks}` : ''}`).join(', ')}.\n${resumoDosEstados(ficha).map(l => `- ${l}`).concat(tocou('comEstado') || []).join('\n')}` };
        }
        case 'ativos': {
            const r = await pedir('consultar_ficha', {});
            if (r.erro !== undefined || !r.vitais) return falhou(r);
            const linhas = [
                (r.formasAtivas || []).length ? `🌟 Formas: ${r.formasAtivas.join(', ')}` : '', (r.poderesAtivos || []).length ? `🟢 Poderes: ${r.poderesAtivos.join(', ')}` : '',
                (r.armasEquipadas || []).length ? `🗡️ Armas: ${r.armasEquipadas.join(', ')}` : '', (r.magiasPreparadas || []).length ? `✨ Técnicas: ${r.magiasPreparadas.join(', ')}` : '',
            ].filter(Boolean);
            return { texto: linhas.length ? linhas.join('\n') : juntar('Nada ligado nem equipado agora.', tocou('nadaLigado')) };
        }
        case 'listar': {
            if (!ficha) return falhou({ erro: '' });
            const poderes = comoLista(ficha.poderes);
            const ehForma = (p) => String(p.categoria || '').toLowerCase() === 'forma';
            const [rotulo, itens] = {
                poderes: ['Poderes e habilidades', poderes.filter(p => !ehForma(p))], formas: ['Formas', poderes.filter(ehForma)],
                tecnicas: ['Técnicas', comoLista(ficha.ataquesElementais)], itens: ['Itens', comoLista(ficha.inventario)],
                armas: ['Armas', comoLista(ficha.inventario).filter(i => i.tipo === 'arma')], combos: ['Combos', comoLista(ficha.combos)], followUps: ['Follow Ups', comoLista(ficha.followUps)],
            }[a.oque] || ['', []];
            const nomes = itens.filter(i => i.nome).map(i => `${i.ativa || i.equipado ? '🟢 ' : ''}${i.nome}`);
            if (!nomes.length) return { texto: `Você não tem ${rotulo.toLowerCase()} na ficha.` };
            return { texto: `**${rotulo}** (${nomes.length}): ${nomes.slice(0, LIMITE_LISTA).join(', ')}${nomes.length > LIMITE_LISTA ? ` e mais ${nomes.length - LIMITE_LISTA}` : ''}.`, fala: `Você tem ${nomes.length}. A lista está na tela.` };
        }
        case 'item': {
            const achado = acharItemPorNome(ficha, a.item);
            if (!achado) return falhou({ erro: `Não achei "${a.item}" na sua ficha.` });
            const texto = textoDoItem(achado, tom);
            return { texto, ...(texto.length > LIMITE_FALA ? { fala: `${achado.item.nome}. ${cortar(achado.item.descricao || achado.item.desc, LIMITE_FALA - 60) || 'Os detalhes estão na tela.'}` } : {}) };
        }
        case 'estado': {
            const texto = textoDoEstado(a.estado, { personagens: estado.personagens, minhaFicha: ficha });
            return texto ? { texto } : falhou({ erro: `${nomeDoEstado(a.estado)} não tem regra escrita: o Mestre define.` });
        }
        case 'regra': {
            const partes = [];
            for (const tema of a.temas || []) {
                const r = await pedir('consultar_regras', { tema });
                const t = (r.regras || []).find(x => x.id === tema);
                if (t) partes.push(`**${t.titulo}**\n\n${limparRegra(t.texto)}`);
            }
            if (!partes.length) return falhou({ erro: '' });
            const texto = partes.join('\n\n');
            return { texto, ...(texto.length > LIMITE_FALA ? { fala: `${cortar(texto.replace(/\*\*[^*]*\*\*\s*/, ''), LIMITE_FALA - 40)} O resto está na tela.` } : {}) };
        }
        case 'compendio': {
            const achado = acharNoCompendio(a.nome, overridesDoCompendio(estado.personagens, ficha));
            if (!achado) return falhou({ erro: `Não achei "${a.nome}" no Compêndio.` });
            const i = achado.secao === 'classes' ? comTextoDeCodigo(achado.item) : achado.item;
            const texto = [
                `${i.icone ? `${i.icone} ` : ''}**${i.nome || i.titulo}**${i.nome && i.titulo ? ` · ${i.titulo}` : ''}`,
                cortar(i.desc, LIMITE_DESCRICAO), i.passiva || i.efeito ? `✨ ${[i.passiva, cortar(i.efeito, LIMITE_DESCRICAO)].filter(Boolean).join(': ')}` : '',
            ].filter(Boolean).join('\n\n');
            return { texto, ...(texto.length > LIMITE_FALA ? { fala: `${i.nome || i.titulo}. ${cortar(i.desc, LIMITE_FALA - 60)} O resto está na tela.` } : {}) };
        }
        // 🎒 Item genérico do Catálogo (core/catalogoItens.js): os números da lista que vem com o app, por raridade.
        case 'itemCatalogo': {
            const e = acharPorNome(catalogoBase(), a.nome);
            if (!e) return falhou({ erro: `Não achei "${a.nome}" no Catálogo de Itens.` });
            const linhas = raridadesDaEntrada(e).map((r) => { const n = resumoDoItem(e.versoes[r]).join(' · '); return n ? `- ${ROTULO_RARIDADE[r]}: ${n}` : ''; }).filter(Boolean);
            return {
                texto: [`🎒 **${e.nome}** (${rotuloDoGrupo(e.grupo).replace(/^\S+ /, '')}): ${e.desc}`, linhas.join('\n'), 'Dá para pedir no Compêndio, em Catálogo de Itens. Se o Mestre mudou os números, vale o que está lá.'].filter(Boolean).join('\n\n'),
                fala: `${e.nome}. ${e.desc}${linhas.length ? ' Os números estão na tela.' : ''}`,
            };
        }
        case 'naoEntendi': {
            const frases = (Array.isArray(estado.naoEntendi) ? estado.naoEntendi : []).filter(f => typeof f === 'string' && f);
            return { texto: frases.length ? `O que eu não soube responder sem a IA, neste aparelho (copie e mande para quem cuida do app me ensinar):\n${frases.slice(-30).map(f => `- ${f}`).join('\n')}` : 'Até agora eu entendi tudo neste aparelho.', fala: 'Coloquei a lista na tela.' };
        }
        // 🆕 Do app, não da mesa. O criador e o Mestre veem tudo; os outros, só em que partes mexeram (core/novidades.js).
        case 'novidades': {
            const criador = ehCriadorLogado({ meuNome: estado.meuNome, nickLogin: estado.nickLogin }); // o nome do personagem sozinho não prova nada
            const r = responderNovidades(a, { verTudo: criador || !!estado.isMestre, criador });
            if (r.erro !== undefined) return { texto: r.erro, erro: !semIA };
            const nota = tocou('novidades');
            return { ...r, texto: nota ? `${r.texto}\n\n${nota}` : r.texto };
        }
        case 'distancia': {
            const r = await pedir('medir_distancia', { ate: a.ate, ...(a.de ? { de: a.de } : {}) });
            if (r.erro !== undefined) return falhou(r);
            return { texto: `📏 ${r.de === estado.meuNome ? 'Você' : r.de} → **${r.ate}**: ${fmt(r.casas)} casa(s), ${fmt(r.metros)} m${Number(r.diferencaDeAltura) ? `, ${fmt(Math.abs(r.diferencaDeAltura))} m de altura` : ''}.${r.noAlcance === undefined ? '' : r.noAlcance ? ' ✅ No alcance.' : ` ❌ Fora do alcance (${fmt(r.alcance)}).`}${r.noAlcance === undefined || r.de !== estado.meuNome ? '' : depois(tocou(r.noAlcance ? 'noAlcance' : 'foraDoAlcance'))}` };
        }
        case 'posicoes': {
            const r = await pedir('posicoes_no_mapa', {});
            if (r.erro !== undefined) return falhou(r);
            const outros = (r.personagens || []).filter(p => !p.voce);
            if (!outros.length) return { texto: `Ninguém mais à vista em ${r.cena}.` };
            const ordenados = [...outros].sort((x, y) => (x.distancia ? x.distancia.metros : Infinity) - (y.distancia ? y.distancia.metros : Infinity));
            return { texto: `🗺️ ${r.cena}:\n${ordenados.slice(0, 15).map(p => `- **${p.nome}**${p.distancia ? `: ${fmt(p.distancia.metros)} m${p.distancia.noAlcance ? ' ✅ no alcance' : ''}` : ''}`).join('\n')}`, fala: ordenados[0].distancia ? `O mais perto é ${ordenados[0].nome}, a ${fmt(ordenados[0].distancia.metros)} metros.` : undefined };
        }
        case 'marcar': {
            const r = await pedir('marcar_no_mapa', { alvo: a.alvo });
            return r.ok ? { texto: juntar(`📍 Marquei **${r.marcado}** no mapa para todo mundo.`, comentario('feito', voz)), acao: true } : falhou(r);
        }
        case 'clima': {
            const r = await pedir('mudar_clima', a);
            return r.ok ? { texto: juntar(`🌦️ ${r.cena}: ${r.hora}, ${r.clima}.`, comentario('feito', voz)), acao: true } : falhou(r);
        }
        case 'abrir': {
            const r = await pedir('abrir_na_tela', a);
            return r.ok ? { texto: `🖥️ Abrindo **${r.aberto}**.`, acao: true } : falhou(r);
        }
        case 'recado': {
            const r = await pedir('mandar_recado', a);
            return r.ok ? { texto: juntar(`📨 Recado entregue a **${r.para}**.`, r.aviso, comentario('feito', voz)), acao: true } : falhou(r);
        }
        case 'personagens': {
            const r = await pedir('listar_personagens', {});
            if (r.erro !== undefined) return falhou(r);
            return { texto: `👥 Na mesa: ${(r.jogadores || []).slice(0, 40).join(', ') || 'ninguém ainda'}.` };
        }
        case 'grupo': {
            const r = await pedir('poder_do_grupo', {});
            if (r.erro !== undefined) return falhou(r);
            return { texto: `👥 O grupo:\n${(r.jogadores || []).map(j => `- **${j.nome}**: Poder ${fmt(j.poderCalculado)}, Vida ${fmt(j.vidaPorcentagem)}%, Fadiga ${fmt(j.fadigaPorcentagem)}%`).join('\n')}\nMédia de Poder: **${fmt(r.medias && r.medias.poderCalculado)}**.`, fala: `Média de Poder do grupo: ${fmt(r.medias && r.medias.poderCalculado)}. O resto está na tela.` };
        }
        case 'lore': case 'quem': {
            const termo = a.termo || a.nome;
            const partes = [];
            if (plano.id === 'quem') {
                const f = a.daMesa ? await pedir('consultar_ficha', { nome: a.nome }) : null;
                if (f && f.nome) partes.push(`👤 **${f.nome}** · ${f.raca} · ${f.classe}`);
                const arvore = await pedir('buscar_arvore', { termo });
                (arvore.encontrados || []).slice(0, 3).forEach(m => partes.push(`🌳 **${m.nome}** (${[m.familia, m.papel, m.classe, m.elemento].filter(Boolean).join(' · ')})${m.lore ? `\n${cortar(m.lore, 400)}` : ''}`));
            }
            const r = await pedir('buscar_lore', { termo });
            if ((r.trechos || []).length) partes.push(`📜 Nos Registros:\n${r.trechos.slice(0, 6).map(t => `- ${cortar(t, 350)}`).join('\n')}`);
            if (partes.length) return { texto: partes.join('\n\n'), fala: 'Coloquei o que achei na tela.' };
            return semIA ? { texto: `Nada sobre "${termo}" na lore da mesa.`, erro: true } : null;
        }
        case 'ajuda': return {
            texto: `O que eu respondo na hora, sem IA:\n${EXEMPLOS}\n${MAIS_EXEMPLOS}\n${AJUDA_CRIAR}\n${AJUDA_COMANDOS}${estado.isMestre ? `\n${AJUDA_MESTRE}` : ''}`, fala: 'Coloquei uns exemplos na tela.',
            opcoes: ['Como estou?', 'Me atualiza', 'De quem é a vez?', 'Me conta uma piada'],
        };
        // 📡 Panorama: só o que a pessoa já pode ver, com o que merece atenção em primeiro lugar.
        case 'briefing': {
            const r = ficha ? await pedir('consultar_ficha', {}) : {};
            const combate = await pedir('estado_combate', {});
            const feed = await pedir('feed_recente', { quantidade: 3 });
            const grupo = estado.isMestre ? await pedir('poder_do_grupo', {}) : {};
            const linhas = [];
            const atencao = [];
            if (r.vitais) {
                linhas.push(`**${r.nome}** · ${Object.keys(NOME_VITAL).filter(k => r.vitais[k]).map(k => `${ICONE_VITAL[k]} ${fmt(r.vitais[k].porcentagem)}%`).join(' · ')} · 😮‍💨 ${fmt(r.fadigaPorcentagem)}% · ⚡ ${fmt(r.poderCalculado)}`);
                if (r.vitais.vida && r.vitais.vida.porcentagem <= 50) atencao.push(`Vida em ${fmt(r.vitais.vida.porcentagem)}%`);
                ['mana', 'aura', 'chakra', 'corpo'].filter(k => r.vitais[k] && r.vitais[k].porcentagem <= 20).forEach(k => atencao.push(`${NOME_VITAL[k]} em ${fmt(r.vitais[k].porcentagem)}%`));
                if (Number(r.fadigaPorcentagem) >= 70) atencao.push(`Fadiga em ${fmt(r.fadigaPorcentagem)}%`);
                const estados = condicoesDaFicha(ficha).map(c => nomeDoEstado(c.id));
                if (estados.length) atencao.push(`você está: ${estados.join(', ')}`);
                if (Number(r.pontosPrestigioDisponiveis) > 0) atencao.push(`${fmt(r.pontosPrestigioDisponiveis)} ponto(s) de Prestígio sem usar`);
            }
            if (combate.emCombate) linhas.push(`⚔️ ${combate.vezDe === estado.meuNome ? 'É a **sua** vez' : `Vez de **${combate.vezDe}**`}. Depois vem ${combate.proximo === estado.meuNome ? '**você**' : combate.proximo}.`);
            else if (combate.erro === undefined) linhas.push('⚔️ Nenhum combate em andamento.');
            const jogadores = (grupo.jogadores || []).filter(j => j.nome !== estado.meuNome || (grupo.jogadores || []).length > 1);
            if (jogadores.length) {
                const comVida = jogadores.filter(j => typeof j.vidaPorcentagem === 'number');
                const fraco = comVida.length ? comVida.reduce((m, j) => (j.vidaPorcentagem < m.vidaPorcentagem ? j : m)) : null;
                const cansado = jogadores.reduce((m, j) => ((Number(j.fadigaPorcentagem) || 0) > (Number(m.fadigaPorcentagem) || 0) ? j : m));
                linhas.push(`👥 ${jogadores.length} na mesa${fraco ? ` · menor Vida: **${fraco.nome}** (${fmt(fraco.vidaPorcentagem)}%)` : ''} · maior Fadiga: **${cansado.nome}** (${fmt(cansado.fadigaPorcentagem)}%)`);
            }
            const pedidos = estado.isMestre ? comoLista(estado.sextaFeiraPendentes).length : 0;
            if (pedidos) atencao.push(`${pedidos} pedido(s) de jogador esperando a sua aprovação`);
            if ((feed.eventos || []).length) linhas.push(`🗒️ Por último:\n${feed.eventos.map(e => `- ${e}`).join('\n')}`);
            if (!linhas.length) return falhou({ erro: 'Não tenho nada da mesa para mostrar agora.' });
            if (atencao.length) linhas.splice(r.vitais ? 1 : 0, 0, `⚠️ Atenção: ${atencao.join('; ')}.`);
            const vida = r.vitais && r.vitais.vida;
            return {
                texto: `📡 ${linhas.join('\n\n')}`,
                fala: [vida ? `Vida em ${fmt(vida.porcentagem)} por cento.` : '', combate.emCombate ? (combate.vezDe === estado.meuNome ? 'É a sua vez.' : `Vez de ${combate.vezDe}.`) : '', atencao.length ? `Atenção: ${atencao.join('; ')}.` : 'Nada urgente.', 'O resto está na tela.'].filter(Boolean).join(' '),
            };
        }
        // 📌 Memória permanente da mesa (`estado.memoria`; null = a fonte "Memória" está desligada nesta conversa).
        case 'memoria': {
            if (!estado.memoria) return semIA || !a.termo ? { texto: 'A memória da mesa está desligada nas Fontes desta conversa.', erro: true } : null;
            const inteiro = semAcento(a.termo || '').trim();
            const termos = palavrasDe(inteiro).length || !inteiro ? palavrasDe(inteiro) : [inteiro]; // nome curtinho ("Zé") vale inteiro
            const fatos = fatosDaMemoria(estado.memoria, estado.isMestre === true).filter(f => { const t = semAcento(f.texto).split(/[^a-z0-9]+/); return termos.every(p => t.includes(p)); });
            if (!fatos.length) return a.termo ? falhou({ erro: `Não tenho nada sobre "${a.termo}" na memória da mesa.` }) : { texto: `A memória da mesa está vazia.${estado.isMestre ? ' Diga "memoriza que ..." e eu guardo.' : ' Só o Mestre grava nela.'}` };
            const nota = tocou('memoria');
            return {
                texto: `📌 ${a.termo ? `O que eu guardei sobre "${a.termo}"` : 'O que eu guardei desta mesa'}:\n${fatos.slice(0, 20).map(f => `- ${cortar(f.texto, 300)}${f.soMestre ? ' 🔒 (só Mestre)' : ''}`).join('\n')}${fatos.length > 20 ? `\n- …e mais ${fatos.length - 20}.` : ''}${nota ? `\n\n${nota}` : ''}`,
                fala: fatos.length === 1 && !fatos[0].soMestre ? cortar(fatos[0].texto, LIMITE_FALA) : `Tenho ${fatos.length} ${fatos.length === 1 ? 'fato guardado. Está' : 'fatos guardados. Estão'} na tela.`, // segredo nunca sai em voz alta
            };
        }
        case 'memorizar': {
            const r = await pedir('memorizar_fato', a);
            return r.ok ? { texto: juntar(`📌 Guardado na memória da mesa${r.soMestre ? ' (só Mestre)' : ''}: "${cortar(r.memorizado, 200)}".`, r.aviso ? 'Só o começo coube: a memória é para fatos curtos.' : '', comentario('feito', voz)), fala: 'Guardado.', acao: true } : falhou(r);
        }
        // 📄 Ficha de referência: índice, ou uma parte por vez ("continua" traz a seguinte).
        case 'referencia': {
            const alvo = a.alvo ? { alvo: a.alvo } : {};
            let pagina = Number(a.pagina) || 1;
            let parte = Number(a.parte) || 1;
            let r = await pedir('ler_ficha_referencia', { ...alvo, ...(a.secao ? { secao: a.secao, pagina } : {}) });
            if (r.erro !== undefined) return plano.talvez ? null : falhou(r);
            const dele = ehEu(r.alvo) ? 'sua ficha de referência' : `ficha de referência de ${r.alvo}`;
            if (!a.secao) {
                const titulos = ((r.abas && r.abas.length ? r.abas : r.secoes) || []).filter(t => typeof t === 'string' && t.trim());
                if (!titulos.length) return falhou({ erro: 'Essa ficha de referência não tem seções para mostrar.' });
                return {
                    texto: `📄 Na ${dele} (${fmt(r.total)} seções):\n${titulos.slice(0, 40).map(t => `- ${cortar(t, 90)}`).join('\n')}${titulos.length > 40 || r.total > titulos.length ? '\n- …' : ''}\n\nDiga "lê <nome da parte> na minha ficha de referência".`, fala: 'As partes da ficha estão na tela.',
                    ...(ehEu(r.alvo) ? { opcoes: titulos.filter(t => t.length <= 40).slice(0, 4).map(t => `Lê ${t} na minha ficha de referência`) } : {}),
                };
            }
            // Palpite ("o que faz X?"): só vale se alguma seção tiver X no título.
            if (plano.talvez && !(r.encontradas || []).some(t => { const p = palavrasDe(t); const q = palavrasDe(a.secao); return q.length > 0 && q.every(x => p.includes(x)); })) return null;
            let partes = emPartes(textoDaReferencia(r.texto));
            if (parte > partes.length && pagina < (r.paginas || 1)) {
                pagina += 1; parte = 1;
                r = await pedir('ler_ficha_referencia', { ...alvo, secao: a.secao, pagina });
                if (r.erro !== undefined) return falhou(r);
                partes = emPartes(textoDaReferencia(r.texto));
            }
            if (!partes[parte - 1]) return { texto: 'Essa parte da ficha acabou.' };
            const temMais = parte < partes.length || pagina < (r.paginas || 1);
            return {
                texto: `📄 Da ${dele}:\n\n${partes[parte - 1]}${temMais ? '\n\n*Diga "continua" para o resto.*' : ''}`, fala: 'Coloquei o trecho da ficha na tela.',
                args: { ...alvo, secao: a.secao, pagina, parte }, ...(temMais ? { opcoes: ['Continua'] } : {}),
            };
        }
        // 🎙️ Falas transcritas da mesa
        case 'falas': {
            const termo = [a.quem, a.termo].filter(Boolean);
            const r = await pedir('transcricoes_recentes', { ...(a.horas ? { horas: a.horas } : {}), ...(termo.length ? { termo: a.quem || a.termo } : {}) });
            if (r.erro !== undefined) return falhou(r);
            const quem = semAcento(a.quem || '');
            const sobre = semAcento(a.termo || '');
            const falas = (r.falas || []).filter((f) => {
                const t = semAcento(f);
                return (!quem || t.split(': "')[0].includes(quem)) && (!sobre || t.includes(sobre));
            });
            const quando = `nas últimas ${fmt(r.horas)} hora(s)`;
            if (!falas.length) return a.quem && !semIA ? null : { texto: `Nenhuma fala${a.quem ? ` de ${a.quem}` : ''}${a.termo ? ` sobre "${a.termo}"` : ''} transcrita ${quando}.` };
            return { texto: `🎙️ ${a.quem ? `O que ${a.quem} falou` : 'O que foi falado'}${a.termo ? ` sobre "${a.termo}"` : ''} ${quando}${falas.length > 15 ? ' (as 15 mais recentes)' : ''}:\n${falas.slice(-15).map(f => `- ${f}`).join('\n')}`, fala: 'As falas estão na tela.' };
        }
        // 🎲 Sorte: só no chat, não entra no Feed nem na ficha.
        case 'rolar': {
            const dados = Array.from({ length: a.qtd }, () => 1 + Math.floor(Math.min(0.999999999, Math.max(0, acaso())) * a.faces));
            const mod = Number(a.mod) || 0;
            const total = dados.reduce((x, y) => x + y, 0) + mod;
            const nota = a.faces >= 6 && dados.length === 1 ? (dados[0] === a.faces ? tocou('dadoAlto') : dados[0] === 1 ? tocou('dadoBaixo') : '') : '';
            const conta = dados.length > 1 || mod ? ` (${dados.length <= 30 ? dados.join(' + ') : `${dados.length} dados`}${mod ? ` ${mod > 0 ? '+' : '−'} ${fmt(Math.abs(mod))}` : ''})` : '';
            return { texto: juntar(`🎲 ${a.qtd}d${a.faces}${mod ? `${mod > 0 ? '+' : '−'}${fmt(Math.abs(mod))}` : ''}: **${fmt(total)}**${conta}.`, nota) + '\n\n*Só aqui no chat: não vai para o Feed.*', fala: juntar(`Deu ${fmt(total)}.`, nota), acao: true };
        }
        case 'sortear': {
            let opcoes = Array.isArray(a.opcoes) ? a.opcoes : [];
            if (a.daMesa) {
                const r = await pedir('listar_personagens', {});
                if (r.erro !== undefined) return falhou(r);
                const ehNpc = (n) => { const f = (estado.personagens || {})[n]; return !!f && !!(f.isNPC || f.invocacao || (f.bio && semAcento(f.bio.mesa) === 'npc')); };
                const todos = (r.jogadores || []).filter(n => !ehNpc(n));
                const outros = estado.isMestre ? todos.filter(n => n !== estado.meuNome) : todos; // o Mestre sorteia entre os jogadores
                opcoes = outros.length ? outros : todos;
            }
            if (!opcoes.length) return falhou({ erro: 'Não tenho ninguém para sortear.' });
            const escolhido = opcoes[Math.floor(Math.min(0.999999999, Math.max(0, acaso())) * opcoes.length)];
            return { texto: `🎲 Deu **${escolhido}**.`, acao: true };
        }
        case 'cuidado': return { texto: falaDeConversa('cuidado'), acao: true };
        case 'conta': return { texto: a.valor === null ? (tom === 'perigo' ? 'Não dá para dividir por zero.' : 'Dividir por zero nem com Singularidade.') : `🧮 ${a.conta} = **${a.valor.toLocaleString('pt-BR', { maximumFractionDigits: 6 })}**` };
        case 'conversa': {
            const falar = (tipo) => falaDeConversa(tipo, { ...voz, momento, dados: { nome: estado.meuNome || 'alguém sem nome' } });
            if (a.tipo === 'horas') {
                const agora = (momento && momento.agora) || new Date();
                return { texto: `🕐 ${agora.toLocaleTimeString('pt-BR', { hour: '2-digit', minute: '2-digit' })}, ${agora.toLocaleDateString('pt-BR', { weekday: 'long', day: 'numeric', month: 'long' })}.` };
            }
            if (a.tipo === 'repete') {
                const ultima = [...recentes].reverse().find(r => typeof r === 'string' && r.trim());
                if (ultima) return { texto: ultima };
            }
            if (a.tipo === 'ppt' && a.jogada) {
                const { dela, resultado } = jogarPpt(a.jogada, acaso);
                return { texto: `✊ Você: **${a.jogada}**. Eu: **${dela}**. ${falar({ ela: 'pptEla', pessoa: 'pptPessoa', empate: 'pptEmpate' }[resultado])}`, opcoes: ['Pedra', 'Papel', 'Tesoura'] };
            }
            if (a.tipo === 'ppt') return { texto: falar('pptConvite'), opcoes: ['Pedra', 'Papel', 'Tesoura'] };
            if (a.tipo === 'curiosidade') {
                // Um estado do sistema que ela ainda não contou nesta conversa.
                const todos = ESTADOS.map(e => textoDoEstado(e.id, { personagens: estado.personagens, minhaFicha: ficha })).filter(Boolean);
                const novos = todos.filter(t => !recentes.some(r => typeof r === 'string' && r.includes(t.split('\n')[0])));
                const lista = novos.length ? novos : todos;
                if (lista.length) return { texto: `${falar('curiosidade')}\n\n${lista[Math.floor(Math.min(0.999999999, Math.max(0, acaso())) * lista.length)]}`, opcoes: ['Outra curiosidade'] };
            }
            return { texto: falar(a.tipo || 'oi'), ...(['entediado', 'papo'].includes(a.tipo) && tom !== 'perigo' ? { opcoes: ['Me conta uma curiosidade', 'Me conta uma piada', 'Pedra, papel ou tesoura'] } : {}) };
        }
        default: return null;
    }
}
