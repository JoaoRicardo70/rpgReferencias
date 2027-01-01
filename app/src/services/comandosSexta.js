// ==========================================
// 🎮 COMANDOS DA SEXTA-FEIRA (fazer e desfazer) — confere e executa as ordens de core/comandosSexta.js com as MESMAS regras dos botões:
// ligar e equipar (services/alternarNaFicha.js), dano com escudo e gatilhos (services/danoVida.js; no de outro personagem, o Dano Rápido do
// Mestre), estados com duração (core/duracaoEstados.js) e o turno do Mapa. Minha ficha: updateFicha + debounce. A de outro (só Mestre):
// só os campos que mudaram.
//   preverOrdens(ordens)    → [{ texto } | { erro }] sem mexer em nada.
//   executarOrdens(ordens)  → { linhas, erros, podeDesfazer }.
//   desfazerUltima()        → { texto } | { erro }. Turno e poder com teste de dado não voltam.
// ==========================================
import useStore from '../stores/useStore';
import { salvarFichaSilencioso, salvarCamposPersonagem, enviarParaFeed, aplicarDanoDireto, aplicarFadigaDireta } from './firebase-sync';
import { alternarPoder, alternarItem, alternarTecnica, motivoNaoEquipar } from './alternarNaFicha';
import { aplicarDanoNaVidaDaFicha, perguntarGatilhosDeDano, criarEscolhaDoDono } from './danoVida';
import { aplicarDanoRapidoNaMesa } from './danoRapidoMesa';
import { fatorDaFicha } from './vidaCombate';
import { mudancasDaFicha, camposDasMudancas, desfazerMudancas, paraDesfazer } from '../core/mudancasDaFicha';
import { getTetoExibidoComFator, capturarMaximosAtuais, calcVitalScale, FATOR_EXIBICAO_VITAIS } from '../core/vitals';
import { getVidaMaxBrutaNpc } from '../core/gavetaNpc';
import { paraBarra } from '../core/vidaCombate';
import { calcularGanhoFadigaDinamico } from '../core/fadiga';
import { calcularEficaciaCura } from '../core/engine';
import { registrarGastoDeEnergia } from '../core/zenkaiMedicao';
import { aplicarEstadoComDuracao, removerEstadoComDuracao } from '../core/duracaoEstados';
import { condicoesDaFicha, nomeDoEstado, iconeDoEstado } from '../core/condicoes';
import { ocultoPara } from '../core/invocacao';
import { imuneAoEstado } from '../core/efeitosCondicionais';
import { temImunidadeTotal } from '../core/gatilhosAplicar';
import { tipoAcaoAoLigar, equiparCobraReacao } from '../core/acaoPoder';
import { tiposRastreadosDe, acoesEmFalta, gastarAcoes, getRotuloAcaoTecnica } from '../core/acoesTecnica';

const LIMITE_FEITOS = 10;
const feitos = []; // o que dá para desfazer, só nesta aba e enquanto ela estiver aberta
const copiar = (v) => JSON.parse(JSON.stringify(v ?? null));
const fmt = (n) => Math.floor(Number(n) || 0).toLocaleString('pt-BR');
const num = (v) => Number(v) || 0;
const ROTULO_ENERGIA = { mana: 'Mana', aura: 'Aura', chakra: 'Chakra', corpo: 'Corpo' };
const estado = () => useStore.getState();
const souEu = (nome) => nome === estado().meuNome;
const fichaDe = (nome) => (souEu(nome) ? estado().minhaFicha : (estado().personagens || {})[nome]);
const de = (nome) => (souEu(nome) ? '' : ` de **${nome}**`);
const em = (nome) => (souEu(nome) ? 'em você' : `em **${nome}**`);
const cenaAtual = () => (estado().cenario && estado().cenario.ativa) || 'default';
const emCombate = (ficha) => num(ficha && ficha.iniciativa) > 0;

const tetoVital = (ficha, k) => num(k === 'vida' ? getVidaMaxBrutaNpc(ficha) : getTetoExibidoComFator(k, ficha));
const escalaVital = (ficha, k) => (k === 'vida' ? 0 : num(calcVitalScale(capturarMaximosAtuais(ficha, [k])[k], k).p)); // a Vida não tem notação
// Muda a ficha de alguém e devolve o que mudou. `acao({ ficha, updateFicha })` devolve false para não gravar nada.
// `copias`: o que esta mesma leva de ordens já gravou na ficha de outro (o store só recebe de volta daqui a pouco).
function mudar(nome, acao, copias) {
    const antes = copiar((copias && copias.get(nome)) || fichaDe(nome));
    if (souEu(nome)) {
        if (acao({ ficha: estado().minhaFicha, updateFicha: estado().updateFicha }) === false) return [];
        const depois = estado().minhaFicha;
        const mudancas = mudancasDaFicha(antes, depois);
        if (mudancas.length) salvarFichaSilencioso();
        return copiar(paraDesfazer(antes, depois, mudancas, escalaVital));
    }
    const clone = copiar(antes);
    if (acao({ ficha: antes, updateFicha: (mutar) => { mutar(clone); } }) === false) return [];
    const mudancas = mudancasDaFicha(antes, clone);
    if (mudancas.length) salvarCamposPersonagem(nome, camposDasMudancas(mudancas));
    if (copias) copias.set(nome, clone);
    return copiar(paraDesfazer(antes, clone, mudancas, escalaVital));
}
// Entrada no Feed sobre quem está oculto no Mapa é só do Mestre.
const publicar = (nome, feed) => feed.forEach(e => enviarParaFeed(((estado().cenario && estado().cenario.tokensOcultos) || []).includes(nome) ? { ...e, privado: true } : e));

const tetoDa = (ficha, k) => num(getTetoExibidoComFator(k, ficha));
const brutoDaVida = (qtd, ficha, emPontos) => (qtd.perc !== undefined ? num(getVidaMaxBrutaNpc(ficha)) * (qtd.perc / 100) : (emPontos ? paraBarra(qtd.valor, fatorDaFicha(ficha)) : qtd.valor) * FATOR_EXIBICAO_VITAIS);
const acharItem = (ficha, o) => { const l = ficha && ficha[o.campo]; return (Array.isArray(l) ? l : Object.values(l || {})).find(i => i && String(i.id) === String(o.id)); };

// ⏱️ Em combate, ligar e equipar cobram a Ação, como no Livro de Combate do Mapa.
function acaoCobrada(ficha, item, campo) {
    if (!emCombate(ficha)) return [];
    if (campo === 'poderes') return tiposRastreadosDe([{ tipoAcao: tipoAcaoAoLigar(item) }]);
    return campo === 'inventario' && equiparCobraReacao(item) ? ['reacao'] : [];
}
const NOME_ACAO = { padrao: 'Ação', bonus: 'Ação Bônus', reacao: 'Reação' };
function textoDaAcao(ficha, tipos) {
    if (!tipos.length) return '';
    const falta = acoesEmFalta(ficha, tipos);
    return ` · gasta 1 ${tipos.map(x => NOME_ACAO[x] || getRotuloAcaoTecnica(x)).join(' e 1 ')}${falta.length ? ' ⚠️ (você não tem: vai assim mesmo)' : ''}`;
}

// ---------- cada ordem: { texto, erro?, fazer(copias) → { linha, mudancas } } ----------
const TURNO_FORA = 'Não há combate na cena aberta do Mapa.';
// Quem o Mestre escondeu não é anunciado pelo nome ao jogador, como no Mapa.
const nomeVisivel = (nome) => {
    const st = estado();
    const ficha = (st.personagens || {})[nome];
    return nome !== st.meuNome && ocultoPara({ nome, ficha, tokensOcultos: st.cenario && st.cenario.tokensOcultos, isMestre: !!st.isMestre, meuNome: st.meuNome }) ? 'alguém' : nome;
};
function prepararTurno(o) {
    const st = estado();
    const resumo = st.resumoTurnoMapa || {};
    const ordem = Array.isArray(resumo.ordem) ? resumo.ordem : [];
    if (o.op === 'turno') {
        if (typeof st.acaoAvancarTurnoMapa !== 'function' || !ordem.length) return { erro: TURNO_FORA };
        if (resumo.combateAtivo === false) return { erro: 'O combate ainda não começou: o Mestre precisa iniciar.' };
        const i = ((num(resumo.turnoAtualIndex) % ordem.length) + ordem.length) % ordem.length;
        if (!st.isMestre && ordem[i].nome !== st.meuNome) return { erro: `Agora é a vez de ${nomeVisivel(ordem[i].nome)}: só ele ou o Mestre passa.` };
        // A confirmação foi para encerrar a vez de alguém: se ela já passou, um "sim" atrasado não encerra a do próximo.
        const vez = `${cenaAtual()}|${num(resumo.rodadaAtual)}|${i}|${ordem[i].nome}`;
        if (o.vez && o.vez !== vez) return { erro: 'A vez já mudou: não passei o turno.' };
        const proximo = nomeVisivel(ordem[(i + 1) % ordem.length].nome);
        return { ordem: { ...o, vez }, texto: `⏭️ Encerrar o turno de **${ordem[i].nome}** e passar para **${proximo}**`, fazer: () => { st.acaoAvancarTurnoMapa(); return { linha: `⏭️ Turno passado. Agora é a vez de **${proximo}**.`, mudancas: [], semVolta: true }; } };
    }
    if (!st.isMestre) return { erro: 'Só o Mestre inicia ou encerra o combate.' };
    const acoes = st.acoesOrdemTurnoMapa;
    if (!acoes) return { erro: 'O Mapa ainda não carregou nesta tela.' };
    if (o.op === 'iniciarCombate') {
        if (resumo.combateAtivo) return { erro: 'O combate desta cena já começou.' };
        if (!ordem.length) return { erro: 'Ninguém está na ordem de iniciativa.' };
        return { texto: `⚔️ Iniciar o combate. Começa **${ordem[0].nome}**`, fazer: () => { acoes.iniciarCombate(); return { linha: `⚔️ Combate iniciado. Começa **${ordem[0].nome}**.`, mudancas: [], semVolta: true }; } };
    }
    if (!ordem.length) return { erro: TURNO_FORA };
    return { texto: '🏁 Encerrar o combate da cena (zera a iniciativa de todos; o app ainda pergunta)', fazer: () => { acoes.encerrarCombate(); return { linha: '🏁 Pedi o fim do combate: confirme na janela do app.', mudancas: [], semVolta: true }; } };
}

function prepararItem(o, ficha) {
    const item = acharItem(ficha, o);
    if (!item) return { erro: `Não achei **${o.nome}** na ficha${de(o.alvo)}.` };
    const ligar = ['ligar', 'equipar'].includes(o.op);
    const ligado = !!(o.campo === 'poderes' ? item.ativa : item.equipado);
    const palavra = o.campo === 'poderes' ? ['ligado', 'desligado'] : ['equipado', 'guardado'];
    if (ligado === ligar) return { erro: `**${item.nome}**${de(o.alvo)} já está ${palavra[ligar ? 0 : 1]}.` };
    const st = estado();
    const base = { nome: o.alvo, cenaId: cenaAtual(), cenario: st.cenario, isMestre: !!st.isMestre, alvoSelecionado: st.alvoSelecionado };
    const alternar = (api) => (o.campo === 'poderes' ? alternarPoder({ ...base, id: item.id, ...api }) : o.campo === 'inventario' ? alternarItem({ ...base, id: item.id, ...api }) : alternarTecnica({ ...base, id: item.id, ...api }));
    if (o.campo === 'inventario' && ligar && motivoNaoEquipar(ficha, item)) return { erro: motivoNaoEquipar(ficha, item) };
    // Ensaio numa cópia: o mesmo motivo que o botão daria (sem usos, em recarga, falta requisito...). Com teste para ligar, só o dado de verdade decide.
    const ensaio = copiar(ficha);
    const r0 = alternar({ ficha: ensaio, updateFicha: (mutar) => { mutar(ensaio); } });
    if (!r0.gravou) return { erro: r0.aviso };
    const tipos = ligar ? acaoCobrada(ficha, item, o.campo) : [];
    const temTeste = ligar && o.campo === 'poderes' && r0.feed.some(e => e.tipo === 'skill');
    const verbo = { ligar: '🟢 Ligar', desligar: '⚪ Desligar', equipar: '🗡️ Equipar', guardar: '🎒 Guardar' }[o.op];
    return {
        texto: `${verbo} **${item.nome}**${de(o.alvo)}${textoDaAcao(ficha, tipos)}${temTeste ? ' · 🎲 tem teste para ligar' : ''}`,
        fazer: (copias) => {
            let r = null;
            const mudancas = mudar(o.alvo, (api) => {
                r = alternar(api);
                if (r.gravou && tipos.length) api.updateFicha(f => gastarAcoes(f, tipos));
                return r.gravou;
            }, copias);
            if (!r.gravou) return { erro: r.aviso };
            publicar(o.alvo, r.feed);
            // Dependeu do dado: sem volta (desfazer e ligar de novo seria rolar até passar).
            const semVolta = temTeste || (ligar && o.campo === 'poderes' && r.feed.some(e => e.tipo === 'skill'));
            if (r.aviso) return { linha: `🎲 ${r.aviso}`, mudancas, semVolta };
            return { linha: `${{ ligar: '🟢', desligar: '⚪', equipar: '🗡️', guardar: '🎒' }[o.op]} **${item.nome}**${de(o.alvo)}: ${palavra[ligar ? 0 : 1]}.`, mudancas, semVolta };
        },
    };
}

function prepararDesligarTudo(o, ficha) {
    const ligados = Object.values(ficha.poderes || {}).filter(p => p && p.ativa && (o.so !== 'formas' || String(p.categoria).toLowerCase() === 'forma'));
    if (!ligados.length) return { erro: `Não há nada ligado${de(o.alvo)}.` };
    return {
        texto: `⚪ Desligar${de(o.alvo)}: ${ligados.map(p => `**${p.nome}**`).join(', ')}`,
        fazer: (copias) => {
            const feed = [];
            const mudancas = mudar(o.alvo, (api) => {
                // Um por vez, sempre com a ficha de agora: um pode desligar o outro em cascata.
                ligados.forEach((p) => {
                    const agora = souEu(o.alvo) ? estado().minhaFicha : null;
                    let atual = agora;
                    if (!atual) api.updateFicha((f) => { atual = f; });
                    if (!(atual.poderes || []).some(x => x && x.id === p.id && x.ativa)) return;
                    feed.push(...alternarPoder({ ficha: atual, id: p.id, nome: o.alvo, cenaId: cenaAtual(), cenario: estado().cenario, isMestre: !!estado().isMestre, updateFicha: api.updateFicha }).feed);
                });
                return true;
            }, copias);
            publicar(o.alvo, feed);
            return { linha: `⚪ Desligado${de(o.alvo)}: ${ligados.map(p => p.nome).join(', ')}.`, mudancas };
        },
    };
}

function prepararEnergia(o, ficha) {
    const teto = tetoDa(ficha, o.energia);
    const atual = num(ficha[o.energia] && ficha[o.energia].atual);
    const nome = ROTULO_ENERGIA[o.energia];
    if (!(teto > 0) || !ficha[o.energia]) return { erro: `Não achei ${nome} na ficha${de(o.alvo)}.` };
    const quanto = o.qtd.perc !== undefined ? (o.sinal < 0 && o.qtd.perc === 100 ? atual : teto * (o.qtd.perc / 100)) : o.qtd.valor * FATOR_EXIBICAO_VITAIS;
    if (o.sinal < 0 && (quanto <= 0 || quanto > atual + 1)) return { erro: `${nome}${de(o.alvo)} não dá: tem ${fmt(atual / FATOR_EXIBICAO_VITAIS)} e isso gasta ${fmt(quanto / FATOR_EXIBICAO_VITAIS)}.` };
    if (o.sinal > 0 && atual >= teto) return { erro: `${nome}${de(o.alvo)} já está cheia.` };
    const conta = (a) => (o.sinal < 0 ? Math.max(0, a - quanto) : Math.max(a, Math.min(teto, a + quanto)));
    const seta = `${fmt(atual / FATOR_EXIBICAO_VITAIS)} → ${fmt(conta(atual) / FATOR_EXIBICAO_VITAIS)}`;
    return {
        texto: `${o.sinal < 0 ? '⛽ Gastar' : '🔋 Recuperar'} ${nome}${de(o.alvo)}: ${seta}`,
        fazer: (copias) => {
            const mudancas = mudar(o.alvo, ({ updateFicha }) => {
                updateFicha((f) => {
                    const a = num(f[o.energia].atual);
                    f[o.energia].atual = conta(a);
                    if (o.sinal < 0 && emCombate(f)) registrarGastoDeEnergia(f, { drenos: [{ key: o.energia, valor: a - f[o.energia].atual }] });
                });
            }, copias);
            return { linha: `${o.sinal < 0 ? '⛽' : '🔋'} ${nome}${de(o.alvo)}: ${seta}.`, mudancas };
        },
    };
}

// A mesma conta de services/danoAlvo.js: o que o golpe somou de Fadiga, para o desfazer devolver só isso.
const ganhoDeFadiga = (ficha, vidaDepois, elemento) => num(calcularGanhoFadigaDinamico({ ...ficha, vida: { ...ficha.vida, atual: vidaDepois }, combate: { ...(ficha.combate || {}), ultimoElementoRecebido: elemento || null, ultimoElementoRecebidoNivel: null } }));
const textoDaVida = (antes, depois) => `${fmt(antes / FATOR_EXIBICAO_VITAIS)} → **${fmt(depois / FATOR_EXIBICAO_VITAIS)}**`;
function prepararCura(o, ficha) {
    const max = num(getVidaMaxBrutaNpc(ficha));
    const atual = num(ficha.vida && ficha.vida.atual);
    if (!(max > 0) || !ficha.vida) return { erro: `Não achei a Vida na ficha${de(o.alvo)}.` };
    if (atual >= max) return { erro: `A Vida${de(o.alvo)} já está cheia.` };
    const conta = (a) => Math.max(a, Math.min(max, a + brutoDaVida(o.qtd, ficha, !o.direto)));
    const corte = num(calcularEficaciaCura(ficha));
    const aviso = corte < 1 ? ` ⚠️ a cura está reduzida a ${Math.round(corte * 100)}% agora, e eu uso o número que você disse` : '';
    return {
        texto: `💚 Curar${de(o.alvo)}: Vida ${textoDaVida(atual, conta(atual))}${aviso}`,
        fazer: (copias) => ({ mudancas: mudar(o.alvo, ({ updateFicha }) => { updateFicha((f) => { f.vida.atual = conta(num(f.vida.atual)); }); }, copias), linha: `💚 Vida${de(o.alvo)}: ${textoDaVida(atual, conta(atual))}.` }),
    };
}

// Perda direta ("perdi 300 de vida", "tira 20% da vida do Kage") não passa por escudo nem redução. "tomei 500 de dano" passa pelo escudo e
// pelos gatilhos, e gera Fadiga: o número já é o final. Dano do Mestre em outro: o Dano Rápido, com as reduções de quem recebe.
function prepararDano(o, ficha) {
    if (!ficha.vida) return { erro: `Não achei a Vida na ficha${de(o.alvo)}.` };
    if (temImunidadeTotal(ficha)) return { erro: `${souEu(o.alvo) ? 'Você está' : `**${o.alvo}** está`} com Imunidade total: nenhum dano entra.` };
    const atual = num(ficha.vida.atual);
    if (!o.direto && !o.recebido && !souEu(o.alvo)) {
        if (o.qtd.perc !== undefined) return { erro: 'Dano em % eu só tiro direto da Vida: diga "tira 20% da vida do Fulano".' };
        const st = estado();
        return {
            texto: `⚔️ Aplicar **${fmt(o.qtd.valor)}** de dano${o.elemento ? ` de ${o.elemento}` : ''}${o.verdadeiro ? ' verdadeiro' : ''} ${em(o.alvo)} (com escudo${o.verdadeiro ? '' : ' e reduções'}; sai no Feed)`,
            fazer: () => {
                const antes = copiar({ escudos: ficha.escudos });
                const oculto = ((st.cenario && st.cenario.tokensOcultos) || []).includes(o.alvo);
                const r = aplicarDanoRapidoNaMesa({ meuNome: st.meuNome, minhaFicha: st.minhaFicha, updateFicha: st.updateFicha }, { nome: o.alvo, ficha }, o.qtd.valor, o.elemento || null, '', 0, null, false, o.verdadeiro === true, oculto ? { privado: true } : {});
                const depois = r && Number.isFinite(r.vidaDepois) ? r.vidaDepois : atual;
                return { linha: `⚔️ **${o.alvo}**: Vida ${textoDaVida(atual, depois)}.`, mudancas: [], rapido: { alvo: o.alvo, perdida: Math.max(0, atual - depois), escudosAntes: antes.escudos || null, escudosDepois: r && r.escudosDepois ? copiar(r.escudosDepois) : null, fadiga: ganhoDeFadiga(ficha, depois, o.elemento) } };
            },
        };
    }
    const porPontos = !!o.recebido || !o.direto;
    const exibido = brutoDaVida(o.qtd, ficha, false) / FATOR_EXIBICAO_VITAIS;
    const ctx = { nome: o.alvo, nomeEscudo: o.alvo, ...(porPontos && o.qtd.perc === undefined ? {} : { fatorVida: 1 }), ...(o.direto ? { semEscudo: true } : {}), ...(porPontos ? { golpe: { nivel: 'normal', elemento: o.elemento || '', tiposDano: [] } } : {}) };
    const ensaio = copiar(ficha);
    const previsto = aplicarDanoNaVidaDaFicha(ensaio, exibido, { ...ctx, perguntas: [], rng: () => 0.5 });
    return {
        texto: `🩸 ${o.direto ? 'Perda de Vida' : 'Dano'} ${em(o.alvo)}: Vida ${textoDaVida(atual, previsto.vidaNova)}${previsto.textoEscudo ? ` · 🛡️ ${previsto.textoEscudo}` : ''}`,
        fazer: (copias) => {
            const meu = souEu(o.alvo);
            const decisoes = meu ? perguntarGatilhosDeDano(ficha, exibido, ctx) : {};
            const escolher = meu ? criarEscolhaDoDono() : undefined;
            let r = null;
            const mudancas = mudar(o.alvo, ({ updateFicha }) => {
                updateFicha((f) => {
                    r = aplicarDanoNaVidaDaFicha(f, exibido, { ...ctx, decisoes, ...(escolher ? { escolher } : {}) });
                    if (!porPontos) return;
                    if (!f.combate) f.combate = {};
                    f.combate.ultimoElementoRecebido = o.elemento || null;
                    f.combate.ultimoElementoRecebidoNivel = null;
                    f.combate.fadigaExtra = Math.max(0, num(f.combate.fadigaExtra) + calcularGanhoFadigaDinamico(f));
                });
            }, copias);
            if (r.textos.length) publicar(o.alvo, [{ tipo: 'sistema', nome: 'SISTEMA', texto: `🔔 ${r.textos.join(' · ')}` }]);
            return { linha: `🩸 Vida${de(o.alvo)}: ${textoDaVida(atual, r.vidaNova)}.${r.textoEscudo ? ` 🛡️ ${r.textoEscudo}` : ''}${r.textos.length ? ` 🔔 ${r.textos.join(' · ')}` : ''}`, mudancas };
        },
    };
}

const textoDosEstados = (l) => l.map(e => `${iconeDoEstado(e.id)} **${nomeDoEstado(e.id)}**${e.stacks > 1 ? ` x${e.stacks}` : ''}${e.duracao ? ` por ${e.duracao} turno${e.duracao > 1 ? 's' : ''}` : ''}`).join(', ');
function prepararEstado(o, ficha) {
    const imunes = o.estados.filter(e => imuneAoEstado(ficha, e.id));
    return {
        texto: `☣️ Marcar ${textoDosEstados(o.estados)} ${em(o.alvo)}${imunes.length ? ` ⚠️ a ficha tem imunidade a ${imunes.map(e => nomeDoEstado(e.id)).join(', ')}: marco mesmo assim` : ''}`,
        fazer: (copias) => ({
            mudancas: mudar(o.alvo, ({ updateFicha }) => { updateFicha((f) => { o.estados.forEach(e => aplicarEstadoComDuracao(f, e.id, e.stacks, estado().isMestre && !souEu(o.alvo) ? 'Mestre' : '', e.duracao || null)); }); }, copias),
            linha: `☣️ ${textoDosEstados(o.estados)} ${em(o.alvo)}.`,
        }),
    };
}
function prepararTirarEstado(o, ficha) {
    const ativos = condicoesDaFicha(ficha).map(c => c.id);
    const ids = o.ids === 'todos' ? ativos : o.ids.filter(id => ativos.includes(id));
    if (!ids.length) return { erro: o.ids === 'todos' ? `Nenhum estado ${em(o.alvo)}.` : `${o.ids.map(nomeDoEstado).join(', ')} não está ${em(o.alvo)}.` };
    const nomes = ids.map(id => `${iconeDoEstado(id)} **${nomeDoEstado(id)}**`).join(', ');
    return {
        texto: `🧼 Tirar ${nomes}${de(o.alvo)}`,
        fazer: (copias) => ({ mudancas: mudar(o.alvo, ({ updateFicha }) => { updateFicha((f) => { ids.forEach(id => removerEstadoComDuracao(f, id)); }); }, copias), linha: `🧼 Saiu ${nomes}${de(o.alvo)}.` }),
    };
}

const PREPARO = { ligar: prepararItem, desligar: prepararItem, equipar: prepararItem, guardar: prepararItem, desligarTudo: prepararDesligarTudo, energia: prepararEnergia, cura: prepararCura, dano: prepararDano, estado: prepararEstado, tirarEstado: prepararTirarEstado };
function preparar(o, copias) {
    if (['turno', 'iniciarCombate', 'encerrarCombate'].includes(o.op)) return prepararTurno(o);
    if (!PREPARO[o.op]) return { erro: 'Essa ordem eu não conheço.' };
    if (!souEu(o.alvo) && !estado().isMestre) return { erro: 'Na ficha dos outros só o Mestre mexe.' };
    const ficha = (copias && copias.get(o.alvo)) || fichaDe(o.alvo);
    return ficha ? PREPARO[o.op](o, ficha) : { erro: `Não achei a ficha de ${o.alvo}.` };
}

// `ordem`: a que deve ser guardada para o "sim" (a do turno leva de quem é a vez).
export const preverOrdens = (ordens) => ordens.map((o) => { try { const p = preparar(o); return p.erro ? { erro: p.erro } : { texto: p.texto, ordem: p.ordem || o }; } catch (e) { console.error('Prévia do comando falhou', e); return { erro: 'Não consegui conferir essa ordem.' }; } });

export function executarOrdens(ordens) {
    const copias = new Map();
    const linhas = [];
    const erros = [];
    const passos = [];
    const semVolta = [];
    // O Dano Rápido grava por transação no servidor: vai por último, depois das ordens que usam a cópia da ficha.
    const ehRapido = (o) => o.op === 'dano' && !o.direto && !o.recebido && !souEu(o.alvo);
    const turno = (o) => ['turno', 'iniciarCombate', 'encerrarCombate'].includes(o.op);
    const peso = (o) => (turno(o) ? 2 : ehRapido(o) ? 1 : 0);
    [...ordens].sort((a, b) => peso(a) - peso(b)).forEach((o) => {
        try {
            const p = preparar(o, copias);
            const r = p.erro ? p : p.fazer(copias);
            if (r.erro) { erros.push(r.erro); return; }
            linhas.push(r.linha);
            if (r.semVolta) { semVolta.push(r.linha); return; }
            if (r.mudancas.length || (r.rapido && (r.rapido.perdida > 0 || r.rapido.escudosDepois))) passos.push({ alvo: o.alvo, mudancas: r.mudancas, rapido: r.rapido, linha: r.linha });
            else semVolta.push(r.linha);
        } catch (e) { console.error('Comando da Sexta falhou', e); erros.push('Uma das ordens falhou: confira a ficha.'); }
    });
    if (linhas.length) { feitos.push({ passos, semVolta, mesa: estado().mesaId, eu: estado().meuNome }); if (feitos.length > LIMITE_FEITOS) feitos.shift(); }
    return { linhas, erros, podeDesfazer: passos.length > 0 };
}

export function desfazerUltima() {
    const ultimo = feitos[feitos.length - 1];
    if (!ultimo || ultimo.mesa !== estado().mesaId || ultimo.eu !== estado().meuNome) return { erro: 'Não tenho nada meu para desfazer agora.' };
    feitos.pop();
    const semIcone = (l) => l.map(x => x.replace(/^\S+ /, '')).join(' ');
    if (!ultimo.passos.length) return { erro: `A última coisa que fiz não tem volta por aqui: ${semIcone(ultimo.semVolta)}${feitos.length ? ' Para desfazer a de antes dela, diga "desfazer" de novo.' : ''}` };
    let ficaram = 0;
    const copias = new Map();
    [...ultimo.passos].reverse().forEach(({ alvo, mudancas, rapido }) => {
        if (!fichaDe(alvo) || (!souEu(alvo) && !estado().isMestre)) { ficaram += 1; return; }
        // Com outra ordem no mesmo alvo, tudo volta pela mesma cópia: a transação do dano e a gravação dos campos disputariam a Vida.
        if (rapido && ultimo.passos.some(p => p.alvo === alvo && !p.rapido)) { mudar(alvo, ({ updateFicha }) => { updateFicha((f) => { ficaram += devolverDanoNaCopia(f, rapido); }); }, copias); return; }
        if (rapido) { ficaram += desfazerDanoRapido(rapido); return; }
        mudar(alvo, ({ updateFicha }) => { let r = null; updateFicha((f) => { r = desfazerMudancas(f, copiar(mudancas), tetoVital); }); ficaram += r ? r.ficaram : 0; }, copias);
    });
    return { texto: `↩️ Desfeito: ${semIcone(ultimo.passos.map(p => p.linha))}${ultimo.semVolta.length ? `\n\nIsto não volta: ${semIcone(ultimo.semVolta)}` : ''}${ficaram ? '\n\n⚠️ Algo ali já tinha mudado depois, e isso eu não mexi: confira a ficha.' : ''}` };
}
function devolverDanoNaCopia(f, { perdida, escudosAntes, escudosDepois, fadiga }) {
    if (perdida > 0) f.vida.atual = Math.max(num(f.vida.atual), Math.min(num(getVidaMaxBrutaNpc(f)), num(f.vida.atual) + perdida));
    if (fadiga > 0 && f.combate && num(f.combate.fadigaExtra) > 0) f.combate.fadigaExtra = Math.max(0, num(f.combate.fadigaExtra) - fadiga);
    if (!escudosDepois) return 0;
    if (mudancasDaFicha({ e: f.escudos }, { e: escudosDepois }).length) return 1;
    if (escudosAntes) f.escudos = escudosAntes; else delete f.escudos;
    return 0;
}
// Devolve a Vida e a Fadiga por diferença (não apaga um golpe que veio depois) e os escudos só se continuam como o dano os deixou.
function desfazerDanoRapido({ alvo, perdida, escudosAntes, escudosDepois, fadiga: ganho }) {
    const ficha = fichaDe(alvo);
    const vida = num(ficha.vida && ficha.vida.atual);
    if (perdida > 0) aplicarDanoDireto(alvo, vida + perdida, { base: vida, max: getVidaMaxBrutaNpc(ficha) });
    const fadiga = Math.max(0, num(ficha.combate && ficha.combate.fadigaExtra));
    if (ganho > 0 && fadiga > 0) aplicarFadigaDireta(alvo, Math.max(0, fadiga - ganho), { base: fadiga });
    if (!escudosDepois) return 0;
    if (mudancasDaFicha({ e: ficha.escudos }, { e: escudosDepois }).length) return 1;
    salvarCamposPersonagem(alvo, { escudos: escudosAntes });
    return 0;
}
export const limparFeitos = () => { feitos.length = 0; }; // troca de conta e testes
