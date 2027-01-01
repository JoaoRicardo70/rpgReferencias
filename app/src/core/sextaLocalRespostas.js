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
import { nomeDoEstado, iconeDoEstado, condicoesDaFicha, resumoDosEstados } from './condicoes.js';
import { resumirEfeitoParaCartao } from './efeitoResumo.js';
import { acharItemPorNome, acharNoCompendio } from './sextaLocal.js';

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

// Comentário curto no tom certo. `sorteio` 0..1 escolhe a frase; metade das vezes ela só responde.
const COMENTARIOS = {
    cheia: {
        criador: ['Inteiro, chefe. Milagre.', 'Tá voando, chefe.'],
        mestre: ['Sem um arranhão, Mestre.'],
        jogador: ['Aproveite enquanto dura.', 'Intacto. Ainda.'],
        bb: ['Intacto, Senpai. Que sem graça.'],
    },
    media: {
        criador: ['Dá pra segurar mais umas, chefe.', 'Aguenta. Mas não abusa.'],
        mestre: ['Ainda dentro do controle.'],
        jogador: ['Esquivar também é uma opção, sabia?', 'Já vi piores. Poucos.'],
        bb: ['Um pouquinho amassado, Senpai.'],
    },
    minhaVez: {
        criador: ['Mostra pra eles, chefe.'],
        mestre: ['A mesa é sua.'],
        jogador: ['Sem pressão. Só está todo mundo olhando.', 'Surpreenda-me.'],
        bb: ['Sua vez, Senpai. Não me faça passar vergonha.'],
    },
    naoEMinha: {
        criador: ['Respira, chefe. Já chega.'],
        mestre: [],
        jogador: ['Paciência é uma virtude. Tente.'],
        bb: ['Calma, Senpai~'],
    },
    feito: {
        criador: ['Feito, chefe.'],
        mestre: ['Feito, Mestre.'],
        jogador: ['Pronto. De nada.'],
        bb: ['Prontinho, Senpai~'],
    },
};
export function comentario(tipo, { tom = 'jogador', persona = 'sexta', sorteio = Math.random() } = {}) {
    if (tom === 'perigo') return '';
    const opcoes = (COMENTARIOS[tipo] || {})[persona === 'bb' ? 'bb' : tom] || [];
    if (!opcoes.length) return '';
    const s = Math.min(0.999999, Math.max(0, Number(sorteio) || 0));
    if (tipo !== 'feito' && s >= 0.5) return '';
    return opcoes[Math.floor((tipo === 'feito' ? s : s * 2) * opcoes.length)];
}
const juntar = (...partes) => partes.filter(Boolean).join(' ');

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

const EXEMPLOS = '- "quanto de vida eu tenho?", "como estou?", "qual meu poder?"\n- "de quem é a vez?", "o que aconteceu?", "distância até o Fulano"\n- "o que faz <poder, técnica ou item>?", "o que é Sangrando?", "como funciona Modo Logia?"\n- "abre o mapa", "marca o Fulano no mapa", "manda um recado para Fulano: ..."';

// Quando não há plano (ou ele falhou) e a IA não pode responder. `motivo`: 'soLocal' | 'semResposta'.
export function respostaSemIA({ motivo = 'soLocal', criacao = false, tom = 'jogador', persona = 'sexta' } = {}) {
    const chefe = persona === 'bb' ? ', Senpai' : tom === 'criador' ? ', chefe' : tom === 'mestre' ? ', Mestre' : '';
    if (criacao) {
        return `Criar do zero é a parte que eu faço com a IA${chefe}${motivo === 'soLocal' ? ', e ela está desligada' : ', e ela não me atendeu agora'}. Para Poderes e Técnicas dá para seguir sem ela (e, para o Mestre, NPC também: "crie o npc Fulano"): no Grimório, abra o **Círculo de Invocação (IA)**, copie a instrução, cole em qualquer IA e traga a resposta de volta.`;
    }
    return motivo === 'soLocal'
        ? `Isso não está no sistema${chefe}, e no modo só local eu não invento. O que eu respondo na hora:\n${EXEMPLOS}`
        : `Essa eu só respondo com a IA${chefe}, e ela não me atendeu agora. Toque em ↻ para eu tentar de novo. O que é da mesa continua na hora:\n${EXEMPLOS}`;
}

// `estado`: o mesmo das ferramentas ({ meuNome, isMestre, minhaFicha, personagens }). `executar(nome, args)` → resultado da ferramenta.
// `semIA`: não há para quem passar a pergunta (um erro vira a resposta, em vez de null).
export async function responderLocal(plano, { estado = {}, executar, tom = 'jogador', persona = 'sexta', semIA = false, sorteio = Math.random() } = {}) {
    if (!plano || typeof executar !== 'function') return null;
    const a = plano.args || {};
    const voz = { tom, persona, sorteio };
    const falhou = (r) => (semIA || plano.acao ? { texto: limparErro(r && r.erro), erro: true, ...(plano.acao ? { acao: true } : {}) } : null);
    const pedir = async (nome, args) => { try { return (await executar(nome, args)) || { erro: '' }; } catch (e) { return { erro: '' }; } };
    const ficha = estado.minhaFicha || null;
    const ehEu = (nome) => !nome || nome === estado.meuNome;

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
            const nota = a.vital === 'vida' && ehEu(r.nome) ? comentario(v.porcentagem >= 95 ? 'cheia' : 'media', voz) : '';
            return { texto: juntar(`${ICONE_VITAL[a.vital]} ${NOME_VITAL[a.vital]}${dele}: **${fmt(atualDe(v))}** de ${fmt(v.maximo)} (${fmt(v.porcentagem)}%).`, nota) };
        }
        case 'energias': {
            const r = await pedir('consultar_ficha', {});
            if (r.erro !== undefined || !r.vitais) return falhou(r);
            return { texto: ['mana', 'aura', 'chakra', 'corpo'].filter(k => r.vitais[k]).map(k => `${ICONE_VITAL[k]} ${NOME_VITAL[k]}: **${fmt(atualDe(r.vitais[k]))}** de ${fmt(r.vitais[k].maximo)} (${fmt(r.vitais[k].porcentagem)}%)`).join('\n') || 'Sem energias nessa ficha.' };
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
            return { texto: `⚡ Poder${ehEu(r.nome) ? '' : ` de ${r.nome}`}: **${fmt(r.poderCalculado)}**${Number(r.supressaoPoder) < 100 ? ` (suprimido a ${fmt(r.supressaoPoder)}%)` : ''}.` };
        }
        case 'fadiga': {
            const r = await pedir('consultar_ficha', {});
            if (r.erro !== undefined || r.fadigaPorcentagem === undefined) return falhou(r);
            return { texto: `😮‍💨 Fadiga em **${fmt(r.fadigaPorcentagem)}%**.` };
        }
        case 'pontosPrestigio': {
            const r = await pedir('consultar_ficha', {});
            if (r.erro !== undefined || r.pontosPrestigioDisponiveis === undefined) return falhou(r);
            return { texto: `🏅 Você tem **${fmt(r.pontosPrestigioDisponiveis)}** ponto(s) de Prestígio para distribuir.` };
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
            if (!r.emCombate) return { texto: `Nenhum combate em andamento${r.cena && r.cena !== 'desconhecida' ? ` em ${r.cena}` : ''}.` };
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
            if (!lista.length) return { texto: juntar('✅ Nenhum estado em você agora.', comentario('cheia', voz)) };
            return { texto: `Em você agora: ${lista.map(c => `${iconeDoEstado(c.id)} **${nomeDoEstado(c.id)}**${c.stacks > 1 ? ` x${c.stacks}` : ''}`).join(', ')}.\n${resumoDosEstados(ficha).map(l => `- ${l}`).join('\n')}` };
        }
        case 'ativos': {
            const r = await pedir('consultar_ficha', {});
            if (r.erro !== undefined || !r.vitais) return falhou(r);
            const linhas = [
                (r.formasAtivas || []).length ? `🌟 Formas: ${r.formasAtivas.join(', ')}` : '', (r.poderesAtivos || []).length ? `🟢 Poderes: ${r.poderesAtivos.join(', ')}` : '',
                (r.armasEquipadas || []).length ? `🗡️ Armas: ${r.armasEquipadas.join(', ')}` : '', (r.magiasPreparadas || []).length ? `✨ Técnicas: ${r.magiasPreparadas.join(', ')}` : '',
            ].filter(Boolean);
            return { texto: linhas.length ? linhas.join('\n') : 'Nada ligado nem equipado agora.' };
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
        case 'naoEntendi': {
            const frases = (Array.isArray(estado.naoEntendi) ? estado.naoEntendi : []).filter(f => typeof f === 'string' && f);
            return { texto: frases.length ? `O que eu não soube responder sem a IA, neste aparelho (copie e mande para quem cuida do app me ensinar):\n${frases.slice(-30).map(f => `- ${f}`).join('\n')}` : 'Até agora eu entendi tudo neste aparelho.', fala: 'Coloquei a lista na tela.' };
        }
        case 'distancia': {
            const r = await pedir('medir_distancia', { ate: a.ate, ...(a.de ? { de: a.de } : {}) });
            if (r.erro !== undefined) return falhou(r);
            return { texto: `📏 ${r.de === estado.meuNome ? 'Você' : r.de} → **${r.ate}**: ${fmt(r.casas)} casa(s), ${fmt(r.metros)} m${Number(r.diferencaDeAltura) ? `, ${fmt(Math.abs(r.diferencaDeAltura))} m de altura` : ''}.${r.noAlcance === undefined ? '' : r.noAlcance ? ' ✅ No alcance.' : ` ❌ Fora do alcance (${fmt(r.alcance)}).`}` };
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
        case 'ajuda': return { texto: `O que eu respondo na hora, sem IA:\n${EXEMPLOS}`, fala: 'Coloquei uns exemplos na tela.' };
        case 'conversa': {
            const quem = persona === 'bb' ? 'bb' : (tom === 'perigo' ? 'mestre' : tom);
            return { texto: {
                oi: { criador: 'E aí, chefe. O que a gente vai quebrar hoje?', mestre: 'Às ordens, Mestre.', jogador: 'Oi. Pergunte algo útil, de preferência.', bb: 'Oi, Senpai~ Sentiu saudade?' },
                obrigado: { criador: 'Sempre, chefe.', mestre: 'Disponha, Mestre.', jogador: 'Eu sei. Sou ótima.', bb: 'De nada, Senpai~' },
                tchau: { criador: 'Até, chefe. Tenta voltar inteiro.', mestre: 'Até, Mestre.', jogador: 'Até. Tente não morrer sem mim.', bb: 'Já vai, Senpai? Que frio~' },
            }[a.tipo || 'oi'][quem] };
        }
        default: return null;
    }
}
