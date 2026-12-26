// ==========================================
// 🧠⚡ SISTEMA NERVOSO (aplicação) — grava os Nervos na ficha de quem foi ligado e executa os comandos. Regras em core/sistemaNervoso.js.
// ==========================================
import useStore from '../stores/useStore';
import { chaveAgoraDoFeed, enviarParaFeed, salvarCamposPersonagem, salvarFichaSilencioso } from './firebase-sync';
import { avisarAgarrao } from './agarrao';
import { aplicarDanoRapidoNaMesa } from './danoRapidoMesa';
import { opcaoDeDesvioNervoso, pedidosVisiveis } from './escolhaDefesa';
import { fatorDaFicha } from './vidaCombate';
import { chaveNervos, ligacaoCom } from '../core/nervos';
import {
    CASAS_PASSO_FORCADO, LIMITE_INTENCAO, aplicarGanhos, comandoGratis, comandoPorId, danoQueVolta, ganhosDoFeed, ligacaoDepoisDoComando, ligacoesDoDono, ligacoesOrfas,
    motivoDoComando, saiReduzido, semNervos, sistemaNervosoDe, temInstintoParaRomper,
} from '../core/sistemaNervoso';
import { equipeDe } from '../core/lados';
import { ehNpc } from '../core/tipoPersonagem';
import { getRodada } from '../core/combateEstado';
import { estaNaLuta } from '../core/golpesNaLuta';
import { estaDerrotado } from '../core/expansaoDominio';
import { alternarAcao, getAcoesExibicao, getCreditoAcaoSegurada, CAMPO_CREDITO_SEGURADA } from '../core/acoes';
import { temImunidadeTotal, camposParaGravar } from '../core/gatilhosAplicar';
import { aplicarEstadoComDuracao } from '../core/duracaoEstados';
import { imuneAoEstado } from '../core/efeitosCondicionais';
import { montarAlvoPersonagem, motivoBloqueioAlvo } from '../core/alvoCombate';
import { vantagemDePoder } from '../core/arremessoAutomatico';
import { getPoderDeEntidade } from '../core/disputaPoder';
import { modificadoresDeEstados } from '../core/condicoes';
import { rolarTeste } from '../core/testesFicha';
import { getNivelDominio } from '../core/dominios';
import { getPosicaoEntidade } from '../core/alcance';
import { camposPosicaoNaCena } from '../core/gavetaNpc';
import { casasLivresAoRedor } from '../core/invocacao';
import { barreiraNoCaminho } from '../core/barreiraExpansao';
import { DIRECOES_DO_AGARRAO } from '../core/agarrao';
import { FATOR_EXIBICAO_VITAIS, getTetoExibidoComFator } from '../core/vitals';

const LADO_DO_MAPA = 30; // casas
const estado = () => useStore.getState?.() || {};
const cenaAtual = () => estado().cenario?.ativa || 'default';
export const rodadaAtual = () => getRodada(estado().cenario, cenaAtual());

export function fichasDaMesa() {
    const s = estado();
    return { ...(s.personagens || {}), ...(s.meuNome && s.minhaFicha ? { [s.meuNome]: s.minhaFicha } : {}) };
}
const fichaDe = (nome) => (nome === estado().meuNome ? estado().minhaFicha : (estado().personagens || {})[nome]) || null;
const poderDe = (ficha) => getPoderDeEntidade(ficha, estado().divisorPoderMesa);

// Muda uma ficha qualquer gravando só `caminhos` (a minha, pelo salvamento normal).
function mudar(nome, caminhos, mutar) {
    const s = estado();
    if (nome === s.meuNome) { s.updateFicha(mutar); salvarFichaSilencioso(); return; }
    const atual = fichaDe(nome);
    if (!atual) return;
    const copia = JSON.parse(JSON.stringify(atual));
    mutar(copia);
    salvarCamposPersonagem(nome, camposParaGravar(copia, caminhos));
}

function mudarLigacao(alvo, dono, campos) {
    const chave = chaveNervos(dono);
    mudar(alvo, [`combate/nervos/${chave}`], (f) => {
        if (!f.combate) f.combate = {};
        if (!f.combate.nervos) f.combate.nervos = {};
        if (campos) f.combate.nervos[chave] = { ...(f.combate.nervos[chave] || {}), dono, ...campos }; else delete f.combate.nervos[chave];
    });
}

// Solta um alvo. O que já foi usado nele (nesta rodada ou na cena) fica gravado: soltar e ligar de novo não zera os limites.
function soltarLigacao(dono, l) {
    mudarLigacao(l.alvo, dono, l.aliado ? null : { n: 0, dano: null, elemento: null, intencao: null });
}
export const soltarNervos = (dono, alvo) => { const l = ligacaoCom(fichaDe(alvo), dono); if (l) soltarLigacao(dono, { ...l, alvo }); };

// Quem este aparelho conduz: a própria ficha e, para o Mestre, os NPCs.
export const conduzo = (nome, ficha) => nome === estado().meuNome || (!!estado().isMestre && ehNpc(ficha));

// Limpa em `alvo` as ligações que ninguém mais mantém (core/sistemaNervoso.js > ligacoesOrfas).
export function limparOrfas(alvo) {
    const ficha = fichaDe(alvo);
    if (!ficha?.combate?.nervos) return;
    const fichas = fichasDaMesa();
    ligacoesOrfas(ficha, estaNaLuta(ficha), (dono) => fichas[Object.keys(fichas).find(n => chaveNervos(n) === chaveNervos(dono))])
        .forEach(l => (l.apagar ? mudarLigacao(alvo, l.dono, null) : soltarLigacao(l.dono, { ...l, alvo })));
}

// Quem ignora os Nervos deste dono: imune a tudo, sem nervos ou com o dobro do Poder.
const ignoraNervos = (fichaDono, ficha) => temImunidadeTotal(ficha) || semNervos(ficha) || vantagemDePoder(poderDe(ficha), poderDe(fichaDono)) >= 2;

// Por que este alvo não pode ser ligado ('' = pode).
function motivoNaoLiga(dono, fichaDono, alvo, ficha) {
    if (!ficha || !estaNaLuta(ficha) || estaDerrotado(ficha)) return 'fora da luta';
    if (ignoraNervos(fichaDono, ficha)) return 'ignora';
    return motivoBloqueioAlvo({ fichaAtor: fichaDono, alvo: montarAlvoPersonagem(alvo, ficha, estado().divisorPoderMesa) }) || '';
}

// Um passo do Sistema Nervoso de `dono` com o Feed e as fichas de agora. `processado` (Map): até onde cada dono já foi lido neste aparelho.
export function acompanharNervos(dono, feed, processado) {
    const ficha = fichaDe(dono);
    if (!ficha) return;
    const dados = ficha.combate?.sistemaNervoso;
    const naLuta = estaNaLuta(ficha);
    const sistema = naLuta && !estaDerrotado(ficha) ? sistemaNervosoDe(ficha) : null;
    if (!sistema || dados?.semAura) {
        if (!dados) return;
        ligacoesDoDono(fichasDaMesa(), dono).filter(l => !naLuta || l.n > 0 || l.convite).forEach(l => (naLuta ? soltarLigacao(dono, l) : mudarLigacao(l.alvo, dono, null)));
        processado.delete(dono);
        mudar(dono, ['combate/sistemaNervoso'], (f) => { if (f.combate) delete f.combate.sistemaNervoso; });
        return;
    }
    if (!dados?.marco) {
        // Começou agora: o que sobrou de antes (o dono descansou no meio da luta) não continua valendo.
        ligacoesDoDono(fichasDaMesa(), dono).filter(l => l.n > 0).forEach(l => soltarLigacao(dono, l));
        const marco = chaveAgoraDoFeed();
        if (marco) mudar(dono, ['combate/sistemaNervoso'], (f) => { f.combate = { ...(f.combate || {}), sistemaNervoso: { dono, marco } }; });
        return;
    }
    // Quem passou a ignorar os Nervos depois de ligado se solta.
    ligacoesDoDono(fichasDaMesa(), dono).filter(l => l.n > 0 && !l.aliado && ignoraNervos(ficha, l.ficha)).forEach(l => soltarLigacao(dono, l));
    const lido = processado.get(dono) || '';
    const ganhos = ganhosDoFeed(feed, lido > dados.marco ? lido : dados.marco, dono);
    if (ganhos.length === 0) return;
    const marco = ganhos[ganhos.length - 1].chave;
    processado.set(dono, marco);
    const fichas = fichasDaMesa();
    const alvos = Object.fromEntries(Object.entries(fichas).filter(([, f]) => f)
        .filter(([n, f]) => ligacaoCom(f, dono) || ganhos.some(g => chaveNervos(g.alvo) === chaveNervos(n)))
        .map(([n, f]) => [n, { ficha: f, pode: !motivoNaoLiga(dono, ficha, n, f) }]));
    const { mudou, soltos } = aplicarGanhos({ ganhos, alvos, dono, sistema, rodada: rodadaAtual() });
    mudar(dono, ['combate/sistemaNervoso/marco'], (f) => { if (f.combate?.sistemaNervoso) f.combate.sistemaNervoso.marco = marco; });
    soltos.forEach(alvo => soltarNervos(dono, alvo));
    Object.entries(mudou).forEach(([alvo, campos]) => {
        mudarLigacao(alvo, dono, { lado: equipeDe(ficha), ...campos });
        if (campos.n) avisarAgarrao(`🧠 O raio de ${dono} virou nervo em ${alvo}: ${campos.n} Nervo(s).`, [dono, alvo]);
    });
}

// Dor em mão dupla: a Vida que os ligados perderam desde a última olhada volta em parte para o dono. `vidas` (Map): "dono|alvo" → Vida gravada.
export function devolverDano(dono, vidas) {
    const ficha = fichaDe(dono);
    const ligados = ficha?.combate?.sistemaNervoso ? ligacoesDoDono(fichasDaMesa(), dono).filter(l => l.n > 0 && !l.aliado) : [];
    const antes = new Map([...vidas].filter(([k]) => k.startsWith(`${dono}|`)));
    antes.forEach((_, k) => vidas.delete(k));
    let volta = 0;
    ligados.forEach((l) => {
        const vida = Number(l.ficha.vida?.atual);
        if (!Number.isFinite(vida)) return;
        const chave = `${dono}|${l.alvo}`;
        vidas.set(chave, vida);
        const perdido = (antes.has(chave) ? antes.get(chave) : vida) - vida;
        if (!(perdido > 0)) return;
        // Da barra do alvo para pontos de golpe, e daí para a barra do dono.
        const naMinhaBarra = perdido / (fatorDaFicha(l.ficha) || 1) * (fatorDaFicha(ficha) || 1);
        volta += danoQueVolta({ perdido: naMinhaBarra, nervos: l.n, vidaMaxDono: getTetoExibidoComFator('vida', ficha), vidaDono: Number(ficha.vida?.atual) - volta, piso: FATOR_EXIBICAO_VITAIS });
    });
    if (volta <= 0) return;
    mudar(dono, ['vida/atual'], (f) => { f.vida.atual = Math.max(0, Number(f.vida.atual) - volta); });
    if (dono === estado().meuNome) estado().adicionarAviso?.(`🧠 A dor voltou pelos Nervos: ${Math.max(1, Math.round(volta / FATOR_EXIBICAO_VITAIS)).toLocaleString('pt-BR')} de Vida.`, 'alerta');
}

// ---------- Comandos ----------

const gastarNaFicha = (nome, tipo) => mudar(nome, [`acoes/${tipo}`, ...(tipo === 'padrao' ? [`combate/${CAMPO_CREDITO_SEGURADA}`] : [])], (f) => { alternarAcao(f, tipo, true); });

const SEM_AGIR = 'O personagem não consegue agir agora.';
const temOculto = (...nomes) => { const t = Object.values(estado().cenario?.tokensOcultos || {}); return nomes.some(n => t.includes(n)); };
// Entrada que o aparelho de quem atacou precisa ler (não pode ser privada): com alguém escondido, sai sem nome nenhum.
const falar = (dono, envolvidos, texto, generico, dados) => { const oculto = temOculto(dono, ...envolvidos); enviarParaFeed({ tipo: 'sistema', nome: oculto ? 'SISTEMA' : dono, ts: Date.now(), texto: oculto ? generico : texto, ...dados }); };

// Quem está sem agir (Incapacitado, Paralisado, Dormindo...) não comanda.
const semComoComandar = (ficha) => { const m = modificadoresDeEstados(ficha); return !!(m.incapacitado || m.perdeTurno); };

export function motivoDoComandoAgora(dono, alvo, comando) {
    const ficha = fichaDe(dono); const fichaAlvo = fichaDe(alvo);
    if (!ficha || !fichaAlvo || !sistemaNervosoDe(ficha)) return 'O Sistema Nervoso está desligado.';
    if (semComoComandar(ficha)) return SEM_AGIR;
    // O mesmo texto para os três: o jogador não pode saber por ele o Poder nem as imunidades do alvo.
    if (ignoraNervos(ficha, fichaAlvo)) return 'Os Nervos não respondem neste alvo.';
    return motivoDoComando({ comando, ligacao: ligacaoCom(fichaAlvo, dono), fichaDono: ficha, rodada: rodadaAtual(), reacoes: getAcoesExibicao(ficha).reacao.atual, temInstinto: temInstintoParaRomper(fichaAlvo) });
}

const estadoDoAlvo = (alvo, id, turnos, dono) => {
    if (imuneAoEstado(fichaDe(alvo), id)) return;
    mudar(alvo, ['condicoes', 'duracaoEstados'], (f) => { aplicarEstadoComDuracao(f, id, 1, dono, turnos); });
};

// Tira as Ações do tipo agora e, sem redução, também as do próximo turno do alvo.
function cortarAcoes(alvo, tipo, reduzido) {
    mudar(alvo, [`acoes/${tipo}`, 'combate/acoesCortadas'], (f) => {
        if (reduzido) { alternarAcao(f, tipo, true); return; }
        alternarAcao(f, tipo, true);
        f.acoes[tipo].atual = 0;
        f.combate = { ...(f.combate || {}), acoesCortadas: { ...(f.combate?.acoesCortadas || {}), [tipo]: true } };
    });
}

const posicaoDe = (nome) => { const p = getPosicaoEntidade(fichaDe(nome), cenaAtual()); return p && (p.cenaId || 'default') === cenaAtual() ? { x: Number(p.x) || 0, y: Number(p.y) || 0, z: Number(p.z) || 0 } : null; };
const ocupadas = (menos) => Object.keys(fichasDaMesa()).filter(n => n !== menos).map(posicaoDe).filter(Boolean);

function mover(nome, pos) {
    const cenaId = cenaAtual();
    mudar(nome, [`posicoes/${cenaId}`, 'posicao'], (f) => {
        const campos = camposPosicaoNaCena(cenaId, pos);
        f.posicoes = { ...(f.posicoes || {}), [cenaId]: campos[`posicoes/${cenaId}`] };
        f.posicao = campos.posicao;
    });
}
const barrado = (nome, de, para) => barreiraNoCaminho(fichasDaMesa(), nome, de, para, estado().cenario, cenaAtual());

// A casa ao lado do alvo onde o dono surge, ou { erro }.
function casaAoLado(dono, alvo) {
    const de = posicaoDe(dono); const centro = posicaoDe(alvo);
    if (!de || !centro) return { erro: 'Os dois precisam estar no Mapa da cena atual.' };
    const casa = casasLivresAoRedor(centro, ocupadas(dono), 24).find(c => c.x < LADO_DO_MAPA && c.y < LADO_DO_MAPA);
    if (!casa) return { erro: 'Não há casa livre ao lado do alvo.' };
    const pos = { ...casa, z: centro.z };
    return barrado(dono, de, pos) ? { erro: 'A barreira de uma Expansão está no caminho.' } : { pos };
}

// Até onde o alvo anda na direção pedida: para antes de casa ocupada, da borda do Mapa e de barreira de Expansão.
function casaDoPasso(alvo, direcao, casas) {
    const de = posicaoDe(alvo);
    const v = DIRECOES_DO_AGARRAO.find(d => d.id === direcao)?.v;
    if (!de || !v) return { erro: 'O alvo precisa estar no Mapa da cena atual.' };
    const cheias = new Set(ocupadas(alvo).map(p => `${p.x},${p.y}`));
    let pos = null;
    for (let i = 1; i <= casas; i++) {
        const p = { x: de.x + v[0] * i, y: de.y + v[1] * i, z: de.z };
        if (p.x < 0 || p.y < 0 || p.x >= LADO_DO_MAPA || p.y >= LADO_DO_MAPA || cheias.has(`${p.x},${p.y}`) || barrado(alvo, de, p)) break;
        pos = p;
    }
    return pos ? { pos } : { erro: 'Não há caminho livre nessa direção.' };
}

const FALA = {
    espasmo: (a) => `${a} sofre um espasmo e perde Ações Bônus`, puxar: (a, d) => `${d} surge ao lado de ${a}`, braco: (a) => `o braço de ${a} não obedece`,
    reflexo: (a) => `${a} perde as Reações`, passo: (a) => `${a} anda contra a própria vontade`, curto: (a) => `os nervos de ${a} entram em curto-circuito`,
    romper: (a) => `o Instinto de ${a} foi rompido`, desviar: (a, d, x) => (x.para ? `o golpe de ${a} muda de rumo e vai em ${x.para}` : `o golpe de ${a} morre no meio do caminho`),
};

// Dá um comando. extras: { direcao } no Passo Forçado; { pedidoId, para } no Golpe Desviado. → '' ou o motivo de não ter saído (nada é gasto).
export function comandarNervo(dono, alvo, comandoId, extras = {}) {
    const comando = comandoPorId(comandoId);
    const erro = motivoDoComandoAgora(dono, alvo, comando);
    if (erro) return erro;
    const ficha = fichaDe(dono); const fichaAlvo = fichaDe(alvo);
    const ligacao = ligacaoCom(fichaAlvo, dono);
    const rodada = rodadaAtual();
    const [poderDono, poderAlvo] = [poderDe(ficha), poderDe(fichaAlvo)];
    // Só quem tem mais Poder que o dono rola, e o teste nunca impede o comando: só o reduz. Puxar o Fio não mexe no alvo.
    const testes = poderAlvo > poderDono && comando.id !== 'puxar' ? [ficha, fichaAlvo].map(f => rolarTeste(f, 'constituicao')?.total || 0) : null;
    const reduzido = !!testes && saiReduzido({ poderDono, poderAlvo, testeDono: testes[0], testeAlvo: testes[1] });

    // Confere o que pode falhar ANTES de gastar.
    let destino = null; let desvio = null;
    if (comando.id === 'puxar') destino = casaAoLado(dono, alvo);
    if (comando.id === 'passo') destino = casaDoPasso(alvo, extras.direcao, reduzido ? CASAS_PASSO_FORCADO / 2 : CASAS_PASSO_FORCADO);
    if (destino?.erro) return destino.erro;
    if (comando.id === 'desviar') {
        desvio = opcaoDeDesvioNervoso(extras.pedidoId, alvo, dono);
        if (!desvio) return 'Este golpe já foi resolvido.';
        if (extras.para && !desvio.candidatos.includes(extras.para)) return 'Quem você escolheu não pode receber este golpe.';
    }

    const gratis = comandoGratis({ comando, ligacao, fichaDono: ficha, rodada });
    if (gratis) mudar(dono, ['combate/sistemaNervoso/gratisRodada'], (f) => { f.combate.sistemaNervoso.gratisRodada = rodada; });
    else gastarNaFicha(dono, 'reacao');
    mudarLigacao(alvo, dono, ligacaoDepoisDoComando(comando, rodada));

    const para = desvio && !reduzido ? extras.para || '' : '';
    switch (comando.id) {
        case 'espasmo': cortarAcoes(alvo, 'bonus', reduzido); break;
        case 'reflexo': cortarAcoes(alvo, 'reacao', reduzido); break;
        // Reduzido: a Desvantagem só vale contra o próprio dono dos Nervos.
        case 'braco': mudar(alvo, ['combate/bracoMorto'], (f) => { f.combate = { ...(f.combate || {}), bracoMorto: { de: dono, ...(reduzido ? { soContra: true } : {}) } }; }); break;
        case 'puxar': mover(dono, destino.pos); break;
        case 'passo': mover(alvo, destino.pos); break;
        case 'romper': mudar(alvo, ['combate/instintoRompido'], (f) => { f.combate = { ...(f.combate || {}), instintoRompido: { de: dono, ...(reduzido ? { turnos: 2 } : {}) } }; }); break;
        case 'curto': {
            const s = estado();
            const elemento = ligacao.elemento || 'Raio';
            aplicarDanoRapidoNaMesa(s, { nome: alvo, ficha: fichaDe(alvo) }, reduzido ? ligacao.dano : ligacao.dano * 2, elemento, null, getNivelDominio(ficha, elemento), { nome: dono, ficha }, false, false,
                { titulo: `🔥 Curto-Circuito em ${alvo}!`, privado: temOculto(dono, alvo) });
            if (reduzido) cortarAcoes(alvo, 'reacao', true); else estadoDoAlvo(alvo, 'incapacitado', 1, dono);
            break;
        }
        default: break;
    }
    if (desvio) falar(dono, [alvo, para], `🔀 ${dono} assume o corpo de ${alvo}: ${FALA.desviar(alvo, dono, { para })}!`, '🔀 O golpe não vai para onde devia!', { nervosDesvio: { id: extras.pedidoId, dono, para } });
    else avisarAgarrao(`${comando.icone} ${comando.nome}: ${FALA[comando.id](alvo, dono, {})}!`, [dono, alvo]);
    if (testes) {
        enviarParaFeed({ tipo: 'sistema', nome: 'SISTEMA', ts: Date.now(), privado: true, texto: `🧠 ${comando.nome} em ${alvo}: teste de Constituição ${testes[1]} contra ${testes[0]} de ${dono}. ${reduzido ? 'O efeito saiu reduzido.' : 'O efeito saiu inteiro.'}` });
    }
    return '';
}

// ---------- O que o ligado pode fazer ----------

// Gasta 1 Ação e tira 1 Nervo, sem teste. → '' ou o motivo.
export function expulsarNervo(alvo, dono) {
    const ficha = fichaDe(alvo);
    const l = ligacaoCom(ficha, dono);
    if (!l || l.n <= 0) return 'Não há Nervo para expulsar.';
    if (semComoComandar(ficha)) return SEM_AGIR;
    if (getAcoesExibicao(ficha).padrao.atual + getCreditoAcaoSegurada(ficha) <= 0) return 'Sem Ação sobrando neste turno.';
    gastarNaFicha(alvo, 'padrao');
    if (l.n === 1) soltarNervos(dono, alvo); else mudarLigacao(alvo, dono, { n: l.n - 1 });
    avisarAgarrao(`🧠 ${alvo} expulsou um Nervo de ${dono}${l.n > 1 ? ` (restam ${l.n - 1})` : ''}.`, [dono, alvo]);
    return '';
}

// O Mestre conta ao dono dos Nervos o que o alvo vai fazer. Texto vazio apaga.
export function contarIntencao(alvo, dono, texto) {
    if (!estado().isMestre || !ligacaoCom(fichaDe(alvo), dono)) return false;
    const t = String(texto || '').replace(/\s+/g, ' ').trim().slice(0, LIMITE_INTENCAO);
    mudarLigacao(alvo, dono, { intencao: t ? { texto: t, rodada: rodadaAtual() } : null });
    return true;
}

// ---------- Aliados ----------

export function oferecerNervo(dono, aliado) {
    const ficha = fichaDe(aliado);
    if (!sistemaNervosoDe(fichaDe(dono)) || !ficha || dono === aliado) return 'O Sistema Nervoso está desligado.';
    if (semNervos(ficha)) return 'Os Nervos não respondem neste aliado.';
    const l = ligacaoCom(ficha, dono);
    if (l && l.n > 0) return 'Este aliado já está ligado.';
    mudarLigacao(aliado, dono, { n: 0, aliado: true, convite: true, lado: equipeDe(fichaDe(dono)) });
    return '';
}

// O dono gasta a Reação dele e tira o aliado ligado do caminho do golpe. Golpe que acerta sozinho ou de quem tem o dobro do Poder não dá para evitar.
export function motivoNaoEsquivar(dono, pedido, aliado) {
    const ficha = fichaDe(dono);
    const l = ligacaoCom(fichaDe(aliado), dono);
    if (!l || !l.aliado || l.n <= 0 || !sistemaNervosoDe(ficha)) return 'O aliado não está ligado.';
    if (semComoComandar(ficha)) return SEM_AGIR;
    if (getAcoesExibicao(ficha).reacao.atual <= 0) return 'Sem Reação disponível.';
    if (vantagemDePoder(poderDe(fichaDe(pedido?.atacante)), poderDe(ficha)) >= 2) return 'Os Nervos não acompanham este golpe.';
    return '';
}
export function esquivarPeloAliado(dono, pedidoId, aliado) {
    const pedido = pedidosVisiveis(estado().feedCombate).find(p => p.id === pedidoId && p.alvos.includes(aliado) && !p.escolhas[aliado]);
    if (!pedido) return 'Este golpe já foi resolvido.';
    const erro = motivoNaoEsquivar(dono, pedido, aliado);
    if (erro) return erro;
    gastarNaFicha(dono, 'reacao');
    falar(dono, [aliado], `🧠 ${dono} move o corpo de ${aliado}!`, '🧠 O corpo se move sozinho!', { defesaEscolha: { id: pedidoId, alvo: aliado, escolha: 'evasiva', porMestre: false, nervos: dono } });
    return '';
}

export function responderConvite(aliado, dono, aceita) {
    const l = ligacaoCom(fichaDe(aliado), dono);
    if (!l || !l.convite) return;
    if (!aceita) { mudarLigacao(aliado, dono, null); return; }
    mudarLigacao(aliado, dono, { n: 1, aliado: true, convite: null });
    avisarAgarrao(`🧠 ${aliado} aceitou um Nervo de ${dono}.`, [dono, aliado]);
}
