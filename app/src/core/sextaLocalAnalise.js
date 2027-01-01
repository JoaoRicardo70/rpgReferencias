// ==========================================
// ⚖️ SEXTA-FEIRA LOCAL (analisar) — lógica pura, sem IA: avaliar algo da ficha, comparar dois, dizer o mais forte ou o mais barato,
// dar uma dica para o turno e ler atributos, Domínios e Pactos. Só conta com o que está na ficha e no mapa, e diz o que levou em conta.
// Quem entende o pedido é core/sextaLocalAnalisePlano.js.
// ==========================================
import { avaliarEquilibrio } from './sextaFeiraCriacao.js';
import { getNivelLimiteDados } from './limiteDados.js';
import { getMaximo } from './attributes.js';
import { nomeDoEstado, condicoesDaFicha } from './condicoes.js';
import { nomeDoDominio } from './dominios.js';
import { textoAoAcertar, normal } from './mecanicasTexto.js';

const listaDe = (v) => (Array.isArray(v) ? v : (v && typeof v === 'object' ? Object.values(v) : [])).filter(x => x && typeof x === 'object');
const fmt = (n) => (Number(n) || 0).toLocaleString('pt-BR', { maximumFractionDigits: 1 });
const conta = (n, um, varios = `${um}s`) => `${fmt(n)} ${Number(n) === 1 ? um : varios}`;
const cortar = (t, max) => { const s = String(t || '').replace(/\s+/g, ' ').trim(); return s.length > max ? `${s.slice(0, max)}…` : s; };

const ATRIBUTOS = { forca: 'Força', destreza: 'Destreza', constituicao: 'Constituição', inteligencia: 'Inteligência', sabedoria: 'Sabedoria', carisma: 'Carisma', stamina: 'Stamina' };
const CAMPOS = { tecnica: ['ataquesElementais'], magia: ['ataquesElementais'], poder: ['poderes'], habilidade: ['poderes'], golpe: ['poderes', 'ataquesElementais'], ataque: ['poderes', 'ataquesElementais'], arma: ['inventario'] };

// Números de um golpe da ficha. A média é só dos dados principais: bônus da ficha e efeitos entram na hora do golpe.
export function numerosDe({ campo, item: i }) {
    const magia = campo === 'ataquesElementais';
    const [qtd, faces] = (Number(i.dadosQtd) > 0 ? [i.dadosQtd, i.dadosFaces] : [i.dadosExtraQtd, i.dadosExtraFaces]).map(x => Number(x) || 0);
    return { nome: i.nome, qtd, faces, media: qtd * (faces + 1) / 2, teto: qtd * faces, custo: Number(magia ? i.custoValor : i.custoPercentual) || Number(i.suporte && i.suporte.custoPercentual) || 0, alcance: Number(magia ? i.alcanceQuad : i.alcance) || 1, area: Number(magia ? i.areaQuad : i.area) || 0 };
}
const TIPO = { poderes: 'poder', ataquesElementais: 'magia', inventario: 'item' };
const extrasDe = (i) => [...listaDe(i.aplicaEstados).map(e => nomeDoEstado(e.id)), ...listaDe(i.aoAcertar).map(textoAoAcertar), Number(i.empurrao) > 0 ? `${i.arremesso && i.arremesso.puxa ? 'puxa' : 'empurra'} ${conta(i.empurrao, 'casa')}` : ''].filter(Boolean);
const textoDosNumeros = (n) => [n.media ? `🎲 ${n.qtd}d${n.faces} (média ${fmt(n.media)}, até ${fmt(n.teto)})` : '', n.custo ? `⛽ ${fmt(n.custo)}%` : '', n.media ? `📏 ${conta(n.alcance, 'casa')}` : '', n.area ? `💥 área ${n.area}` : ''].filter(Boolean).join(' · ');
const golpesDe = (ficha, campos) => campos.flatMap(campo => listaDe(ficha[campo]).filter(i => i.nome).map(item => ({ campo, item, n: numerosDe({ campo, item }) }))).filter(x => x.n.media > 0);

function avaliar(ficha, achado) {
    const { campo, item } = achado;
    const n = numerosDe(achado);
    const linhas = [`⚖️ **${item.nome}**${textoDosNumeros(n) ? `: ${textoDosNumeros(n)}` : ''}`];
    const extras = extrasDe(item);
    if (extras.length) linhas.push(`Ao acertar: ${extras.join(', ')}.`);
    const apoio = item.suporte ? [item.suporte.cura ? 'cura' : '', item.suporte.escudo ? 'escudo' : '', listaDe(item.suporte.buffs).length ? 'bônus' : ''].filter(Boolean) : [];
    if (apoio.length) linhas.push(`É de apoio: dá ${apoio.join(' e ')}. Aqui eu só comparo dano, então veja os números dela no cartão.`);
    if (n.media) {
        const irmaos = golpesDe(ficha, [campo]).sort((a, b) => b.n.media - a.n.media);
        const pos = irmaos.findIndex(x => x.item === item) + 1;
        if (pos && irmaos.length > 1) linhas.push(`Em dano dos dados, está em ${pos}º lugar entre ${irmaos.length} do mesmo tipo na ficha.`);
        if (n.custo) linhas.push(`Com a energia cheia dá para usar ${conta(Math.floor(100 / n.custo), 'vez', 'vezes')}: ${fmt(n.media / n.custo)} de dano médio para cada 1% gasto.`);
        const limite = campo === 'ataquesElementais' ? (getNivelLimiteDados(item.elemento) || {}).limite : null;
        if (limite) linhas.push(`Usa ${fmt(n.teto)} dos ${fmt(limite)} que os dados de ${item.elemento} permitem (${Math.round(n.teto / limite * 100)}%).`);
    } else if (!extras.length && !listaDe(item.efeitos).length && !listaDe(item.efeitosPassivos).length && !item.suporte) linhas.push('Não tem dados nem efeitos: hoje é só descrição.');
    const semEle = { ...ficha, [campo]: listaDe(ficha[campo]).filter(x => x !== item) };
    const avisos = avaliarEquilibrio(TIPO[campo], { ...item, efeitos: listaDe(item.efeitos), efeitosPassivos: listaDe(item.efeitosPassivos) }, semEle);
    linhas.push(avisos.length ? avisos.map(a => `⚠️ ${a}`).join('\n') : '✅ Nada fora do comum perto do que já tem na ficha.');
    return linhas.join('\n\n');
}

function comparar(a, b) {
    const [x, y] = [a, b].map(numerosDe);
    const linhas = [a, b].map((it, i) => { const extras = extrasDe(it.item); return `- **${it.item.nome}**: ${[textoDosNumeros(i ? y : x), extras.join(', ')].filter(Boolean).join(' · ') || 'sem dados nem efeitos ao acertar'}`; });
    const vence = (rotulo, vx, vy, maior = true) => (vx === vy ? '' : `${rotulo}: **${(vx > vy) === maior ? x.nome : y.nome}**`);
    const [ex, ey] = [x, y].map(n => (n.media && n.custo ? n.media / n.custo : 0));
    const fim = [x.media || y.media ? vence('Mais dano', x.media, y.media) : '', x.custo && y.custo ? vence('Menor custo', x.custo, y.custo, false) : '', ex && ey ? vence('Rende mais por energia', Math.round(ex * 100), Math.round(ey * 100)) : '', vence('Vai mais longe', x.alcance, y.alcance), vence('Pega mais gente', x.area, y.area)].filter(Boolean);
    return `⚖️ ${linhas.join('\n')}\n\n${fim.length ? `${fim.join(' · ')}.` : 'Nos números as duas empatam.'}`.replace('⚖️ -', '⚖️ Lado a lado:\n-');
}

const ENERGIAS = ['mana', 'aura', 'chakra', 'corpo'];
// Quanto de energia (em %) há para pagar este golpe; `flexivel` ou sem energia dita: a mais cheia.
function energiaPara(item, vitais) {
    const de = [item.energiaCombustao, item.energia].find(e => ENERGIAS.includes(e));
    const pct = (k) => (vitais && vitais[k] ? Number(vitais[k].porcentagem) || 0 : 0);
    return de ? pct(de) : Math.max(...ENERGIAS.map(pct));
}
async function dica(ficha, estado, pedir) {
    const r = await pedir('consultar_ficha', {});
    const combate = await pedir('estado_combate', {});
    const mapa = await pedir('posicoes_no_mapa', {});
    const vitais = r.vitais || {};
    const vida = vitais.vida ? Number(vitais.vida.porcentagem) : 100;
    const passos = [];
    const curas = [...listaDe(ficha.poderes), ...listaDe(ficha.ataquesElementais), ...listaDe(ficha.inventario)].filter(i => i.nome && i.suporte && i.suporte.cura && energiaPara({ energia: i.suporte.energia }, vitais) >= (Number(i.suporte.custoPercentual) || 0));
    if (vida <= 35) passos.push(curas.length ? `❤️ Vida em ${fmt(vida)}%: cure primeiro com **${curas[0].nome}**.` : `❤️ Vida em ${fmt(vida)}% e nenhuma cura na ficha que dê para pagar: recue ou peça cobertura.`);
    const ruins = condicoesDaFicha(ficha).map(c => nomeDoEstado(c.id));
    if (ruins.length) passos.push(`☣️ Você está com ${ruins.join(', ')}: confira o que isso te tira antes de atacar.`);
    const golpes = golpesDe(ficha, ['poderes', 'ataquesElementais', 'inventario']).filter(g => g.item.categoria !== 'forma');
    const pagos = golpes.filter(g => energiaPara(g.item, vitais) >= g.n.custo).sort((a, b) => b.n.media - a.n.media);
    // Sem saber de que lado cada um está, NPC vem antes de jogador.
    const ehNpc = (n) => { const f = (estado.personagens || {})[n]; return !!(f && (f.isNPC || (f.bio && f.bio.mesa === 'npc'))); };
    const perto = listaDe(mapa.personagens).filter(p => !p.voce && p.distancia).sort((a, b) => Number(ehNpc(b.nome)) - Number(ehNpc(a.nome)) || a.distancia.metros - b.distancia.metros)[0];
    const casas = perto ? Number(perto.distancia.casas ?? Math.round(perto.distancia.metros / 1.5)) : null;
    const vez = combate.emCombate ? combate.vezDe === estado.meuNome : null;
    if (vez === false) { const reacoes = golpes.filter(g => g.item.tipoAcao === 'reacao').map(g => g.item.nome); passos.push(`⏳ Ainda é a vez de ${combate.vezDe}: ${reacoes.length ? `deixe a Reação pronta (${reacoes.slice(0, 3).join(', ')})` : 'guarde a Reação'} e já escolha o próximo golpe.`); }
    if (pagos.length) {
        const cansado = Number(r.fadigaPorcentagem) >= 70;
        const ordem = cansado ? [...pagos].sort((a, b) => a.n.custo - b.n.custo || b.n.media - a.n.media) : pagos;
        const alcancam = casas === null ? ordem : ordem.filter(g => g.n.alcance >= casas);
        const g = alcancam[0];
        const maisLonge = [...ordem].sort((x, y) => y.n.alcance - x.n.alcance)[0];
        if (cansado) passos.push(`😮‍💨 Fadiga em ${fmt(r.fadigaPorcentagem)}%: prefira o que gasta pouco.`);
        if (g) passos.push(`⚔️ ${perto ? `Em **${perto.nome}** (a ${conta(casas, 'casa')})` : 'No ataque'}, ${cansado ? 'o mais barato que alcança' : 'o mais forte que você consegue pagar'} é **${g.item.nome}**: ${textoDosNumeros(g.n)}.`);
        else passos.push(`🏃 **${perto.nome}** está a ${conta(casas, 'casa')} e nada seu chega lá: ande ${conta(Math.max(1, casas - maisLonge.n.alcance), 'casa')} e use **${maisLonge.item.nome}**.`);
    } else if (golpes.length) passos.push('⛽ Falta energia para os seus golpes: recupere antes ou use um ataque simples.');
    else passos.push('Não achei golpe com dados na sua ficha.');
    return `🧠 Pelo que está na ficha e no mapa:\n\n${passos.map((p, i) => `${i + 1}. ${p}`).join('\n')}\n\n*Conta simples de dados, custo e distância. Não sei a defesa do alvo nem o plano de vocês.*`;
}

// `achar(nome)`: o item da ficha com esse nome, ou null; `pedir(ferramenta, args)` nunca rejeita. → { texto, fala? } ou null (o plano não é daqui).
export async function responderAnalise(plano, { ficha, estado = {}, pedir, achar }) {
    const a = plano.args || {};
    if (!['ranking', 'comparar', 'avaliar', 'dica', 'atributos', 'dominios', 'pactos'].includes(plano.id)) return null;
    if (!ficha) return { erro: '' };
    const semItem = (nome) => ({ erro: `Não achei "${nome}" na sua ficha.` });
    switch (plano.id) {
        case 'ranking': {
            const todos = golpesDe(ficha, CAMPOS[a.oque] || CAMPOS.golpe).filter(g => !a.elemento || normal(g.item.elemento || '').startsWith(normal(a.elemento)));
            const nomeDoTipo = { tecnica: 'técnica', magia: 'técnica', poder: 'poder', habilidade: 'habilidade', arma: 'arma' }[a.oque] || 'golpe';
            if (!todos.length) return { texto: `Não achei ${nomeDoTipo} com dados de dano${a.elemento ? ` de ${a.elemento}` : ''} na sua ficha.` };
            const [valor, sentido, rotulo] = { forte: [n => n.media, -1, 'Mais dano nos dados'], fraco: [n => n.media, 1, 'Menos dano nos dados'], barato: [n => n.custo, 1, 'Menor custo'], caro: [n => n.custo, -1, 'Maior custo'], alcance: [n => n.alcance, -1, 'Maior alcance'], area: [n => n.area, -1, 'Maior área'] }[a.criterio];
            const ordem = [...todos].sort((x, y) => (valor(x.n) - valor(y.n)) * sentido || y.n.media - x.n.media).slice(0, 3);
            return { texto: `🏅 ${rotulo}:\n${ordem.map((g, i) => `${i + 1}. **${g.item.nome}** · ${textoDosNumeros(g.n)}`).join('\n')}`, fala: `${ordem[0].item.nome}.` };
        }
        case 'comparar': {
            const [x, y] = [achar(a.a), achar(a.b)];
            return x && y ? { texto: comparar(x, y), fala: 'Coloquei os dois lado a lado na tela.' } : semItem(x ? a.b : a.a);
        }
        case 'avaliar': { const x = achar(a.item); return x ? (TIPO[x.campo] ? { texto: avaliar(ficha, x), fala: `A conta de ${x.item.nome} está na tela.` } : { texto: `**${x.item.nome}** é uma sequência: avalie os golpes dela um por um.` }) : semItem(a.item); }
        case 'dica': { const texto = await dica(ficha, estado, pedir); return { texto, fala: texto.split('\n').filter(l => /^\d\./.test(l)).slice(-1)[0].replace(/^\d\. \S+ |\*/g, '') }; }
        case 'atributos': {
            const valor = (k) => { try { return Number(getMaximo(ficha, k)) || 0; } catch (e) { return 0; } };
            if (a.atributo) return { texto: `💠 ${ATRIBUTOS[a.atributo]}: **${fmt(valor(a.atributo))}**, com tudo que está ligado agora.` };
            return { texto: `💠 Com tudo que está ligado agora:\n${Object.entries(ATRIBUTOS).map(([k, r]) => `- ${r}: **${fmt(valor(k))}**`).join('\n')}`, fala: 'Seus atributos estão na tela.' };
        }
        case 'dominios': {
            const lista = Object.entries(ficha.dominios || {}).filter(([, v]) => v && typeof v === 'object' && Number(v.nivel) > 0).map(([k, v]) => [nomeDoDominio(k), Number(v.nivel)]).sort((x, y) => y[1] - x[1]);
            return { texto: lista.length ? `🌐 Seus Domínios:\n${lista.slice(0, 40).map(([n, v]) => `- ${n}: nível **${v}**`).join('\n')}` : 'Nenhum Domínio treinado na sua ficha.', fala: lista.length ? `Seu maior Domínio é ${lista[0][0]}, nível ${lista[0][1]}.` : undefined };
        }
        default: {
            const lista = listaDe(ficha.seresSelados).filter(s => s.nome);
            return { texto: lista.length ? `📜 Seus Pactos:\n${lista.slice(0, 20).map(s => `- **${s.nome}**${s.descricao ? `: ${cortar(s.descricao, 160)}` : ''}`).join('\n')}` : 'Nenhum Pacto na sua ficha.', fala: lista.length ? `Você tem ${lista.length} ${lista.length === 1 ? 'Pacto' : 'Pactos'}.` : undefined };
        }
    }
}
