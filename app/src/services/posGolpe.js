// ==========================================
// 🩸↩️ DEPOIS DO GOLPE — aplica no alvo (jogador ou NPC com ficha) os estados negativos que o golpe causa e decide o
// Reflexo automático de quem estava defendendo. Regras puras em core/estadosGolpe.js, core/condicoes.js e core/reflexo.js; aqui
// ficam só as escritas no Firebase (nunca a ficha inteira: só o campo que mudou).
// ==========================================
import useStore from '../stores/useStore';
import { textoAtravessou } from '../core/modoLogia';
import { salvarCamposPersonagem } from './firebase-sync';
import { aplicarEstadoComDuracao, estenderEstadosNegativos } from '../core/duracaoEstados';
import { ajustarAoAcertarPelaEnergia, ajustarEstadosPelaEnergia } from '../core/efeitoEnergia';
import { nomeDoEstado, iconeDoEstado, danoAoSerAtingido, descreverDanoDeEstados } from '../core/condicoes';
import { definicaoEstadoNovo } from '../core/estadosNovos';
import { resolverEstadosNoAlvo, descreverResolucao, juntarAplicados } from '../core/estadosGolpe';
import { reflexosDisponiveis, calcularReflexo, descreverReflexo, custoDoReflexo } from '../core/reflexo';
import { entradasNoAlvo, resolverAoAcertarNoAlvo, turnosParaEstender, execucaoDoGolpe } from '../core/aoAcertar';
import { estadosNoBloqueio, aoAcertarNoBloqueio } from '../core/bloqueioParcial';
import { absorverEmPersonagem, cargasPerdidasComDano } from './danoAlvo';
import { temImunidadeTotal } from '../core/gatilhosAplicar';
import { bloqueioPorImunidade } from '../core/marcas';
import { turnosDoNervo } from '../core/sistemaNervoso';
import { zenkaiAposGasto } from '../core/zenkaiMedicao';

// Soma os estados já resolvidos na lista de condições do alvo (e na duração deles, core/duracaoEstados.js) sem gravar nada.
// `fonte` = quem causou (para Amedrontado/Charmado/Provocado). Devolve { condicoes, duracaoEstados } (duracaoEstados undefined = nenhum prazo).
export function estadoDoAlvoComEstados(alvo, aplicados, fonte = '') {
    const base = alvo.ficha || {};
    const tmp = { condicoes: base.condicoes, ...(base.duracaoEstados ? { duracaoEstados: base.duracaoEstados } : {}) };
    juntarAplicados(aplicados).forEach((a) => { aplicarEstadoComDuracao(tmp, a.id, a.stacks, fonte, a.duracao, a.forca); });
    return { condicoes: tmp.condicoes, duracaoEstados: tmp.duracaoEstados };
}

// Lista de condições do alvo depois de somar os estados (não grava nada).
export function condicoesComEstados(alvo, aplicados, fonte = '') {
    return estadoDoAlvoComEstados(alvo, aplicados, fonte).condicoes;
}

// Grava só os campos `condicoes` (e `duracaoEstados`, se mudou; null apaga) do personagem por caminho, sem apagar o resto. Devolve o alvo como veio.
export function gravarEstadosNoAlvo(idAlvo, alvo, aplicados, fonte = '') {
    if (!alvo || !Array.isArray(aplicados) || aplicados.length === 0) return alvo;
    const { condicoes, duracaoEstados } = estadoDoAlvoComEstados(alvo, aplicados, fonte);
    const antes = (alvo.ficha || {}).duracaoEstados;
    const duracaoMudou = JSON.stringify(antes || null) !== JSON.stringify(duracaoEstados || null);
    if (alvo.isPersonagem) {
        salvarCamposPersonagem(alvo.personagemNome, { condicoes, ...(duracaoMudou ? { duracaoEstados: duracaoEstados || null } : {}) });
        return alvo;
    }
    return alvo;
}

// Resolve (com teste de resistência do alvo, se houver) e grava. Devolve { texto, alvo } (alvo = o alvo a gravar com o Dano).
// `turnosExtras`: turnos a mais nos estados com prazo (Nervo 2 de quem bateu, core/sistemaNervoso.js).
// `energia`: { energias, cenario, oculta } do golpe, para a força dos estados (core/efeitoEnergia.js); os avisos dela voltam em `avisos`.
export function aplicarEstadosDoGolpe({ idAlvo, alvo, estados, critico = false, fonte = '', turnosExtras = 0, energia = null }) {
    if (!alvo || !Array.isArray(estados) || estados.length === 0) return { texto: '', alvo };
    const r = resolverEstadosNoAlvo(estados, alvo.isPersonagem ? alvo.ficha : null, { critico });
    const ajuste = energia ? ajustarEstadosPelaEnergia(r.aplicados, { ...energia, fichaAlvo: alvo.ficha, nomeAlvo: alvo.nome }) : null;
    if (ajuste) r.aplicados = ajuste.aplicados;
    if (turnosExtras > 0) r.aplicados = (r.aplicados || []).map(a => (Number(a.duracao) > 0 ? { ...a, duracao: Number(a.duracao) + turnosExtras } : a));
    const alvoFinal = gravarEstadosNoAlvo(idAlvo, alvo, r.aplicados, fonte);
    return { texto: descreverResolucao(r, alvo.nome), alvo: alvoFinal, aplicados: r.aplicados, avisos: ajuste ? ajuste.avisos : [] };
}

// Reflexo AUTOMÁTICO do alvo-personagem: o primeiro com `automatico` que ele consiga pagar. Cobra o custo dele e devolve
// { danoNoAlvo, danoNoAtacante, texto }. Sem reflexo, devolve o Dano como veio. Quem chama grava o Dano no atacante.
export function resolverReflexoAutomatico({ alvo, danoNoAlvo, danoOriginal, nomeAtacante, custoGolpeTotal = 0 }) {
    const neutro = { danoNoAlvo, danoNoAtacante: 0, texto: '' };
    if (!alvo || !alvo.isPersonagem || !alvo.ficha) return neutro;
    const ficha = alvo.ficha;
    const candidatos = reflexosDisponiveis(ficha).filter(r => r.reflexo.automatico);
    for (const item of candidatos) {
        const { energia: k, valor: custo, comoPoder } = custoDoReflexo(ficha, item, custoGolpeTotal);
        const temCusto = !comoPoder && (item.reflexo.custoModo === 'igual' || item.reflexo.custoPercentual > 0);
        const campos = {};
        if (temCusto) {
            const atual = Number(ficha[k] && ficha[k].atual);
            if (!Number.isFinite(custo) || !Number.isFinite(atual) || atual < custo) continue; // sem energia para pagar: tenta o próximo
            if (custo > 0) {
                campos[`${k}/atual`] = atual - custo;
                const z = zenkaiAposGasto(ficha, { drenos: [{ key: k, valor: custo }] }); // 💥 Zenkai do defensor
                if (z) Object.assign(campos, z); // só os campos alterados (combate/zenkai/<campo>)
            }
        }
        const calculo = calcularReflexo(item.reflexo, { danoChega: danoNoAlvo, danoOriginal });
        if (Object.keys(campos).length > 0) salvarCamposPersonagem(alvo.personagemNome, campos);
        // 'contra' devolve o golpe ORIGINAL (antes das defesas e da Cena); os outros modos devolvem o que chegou ao defensor (já com a Cena).
        return { danoNoAlvo: calculo.danoNoDefensor, danoNoAtacante: calculo.danoNoAtacante, antesDaCena: item.reflexo.modo === 'contra', texto: descreverReflexo(item, calculo, nomeAtacante || 'o atacante') };
    }
    return neutro;
}

// 💥 O golpe de `dano` com o que os estados do alvo somam a quem o atinge (condição da mesa com `danoAtingido`). Sem dano ou com o alvo imune, nada muda.
export function danoComEstadosDoAlvo(dano, ficha, nomeAlvo = '') {
    if (!(dano > 0) || !ficha || temImunidadeTotal(ficha)) return { dano, texto: '' };
    const r = danoAoSerAtingido(ficha);
    return r.total > 0 ? { dano: dano + r.total, texto: `${nomeAlvo ? `${nomeAlvo}: ` : ''}+${r.total.toLocaleString('pt-BR')} de dano (${descreverDanoDeEstados(r)})` } : { dano, texto: '' };
}

// O que muda nos estados que o alvo JÁ tinha, antes de o golpe pôr os dele: o dano tira 1 stack de Dormindo e afins e o "Ao acertar"
// pode prolongar os negativos. Grava só esses campos e devolve o alvo com eles.
function mexerNosEstadosAnteriores(alvo, turnos, textos) {
    if (!alvo.isPersonagem || !alvo.ficha) return alvo;
    const perdeu = cargasPerdidasComDano(alvo.ficha, alvo.nome);
    const ficha = perdeu ? { ...alvo.ficha, condicoes: perdeu.campos.condicoes || undefined, duracaoEstados: perdeu.campos.duracaoEstados || undefined } : { ...alvo.ficha };
    const ids = turnos > 0 ? estenderEstadosNegativos(ficha, turnos) : [];
    if (!perdeu && ids.length === 0) return alvo;
    if (perdeu) textos.push(...perdeu.textos);
    if (ids.length > 0) textos.push(`${alvo.nome}: ⏳ ${ids.map(id => `${iconeDoEstado(id)} ${nomeDoEstado(id)}`).join(', ')} +${turnos} turno(s)`);
    salvarCamposPersonagem(alvo.personagemNome, { ...(perdeu ? perdeu.campos : {}), ...(ids.length > 0 ? { duracaoEstados: ficha.duracaoEstados } : {}) });
    return { ...alvo, ficha };
}

const saiComDano = (id) => !!(definicaoEstadoNovo(id) || {}).perdeCargaComDano;

// Um por golpe: reúne o que acontece em CADA alvo atingido (Reflexo automático, depois os estados) e soma o Dano que volta
// para o atacante. `aplicar(idAlvo, alvo, dano)` devolve o Dano que o alvo realmente sofre (0 se o Reflexo devolveu tudo).
// `aoAcertar` (core/aoAcertar.js): o que o ATACANTE ganha ao acertar; vale uma vez por golpe, só se algum alvo sofreu Dano (resultado()).
// `energias`/`energiaOculta`: as que o golpe gastou (e se ele as esconde): mudam a força dos efeitos em cada alvo (core/efeitoEnergia.js).
// `marcas` (core/marcas.js): as do golpe (Selo…), para quem só pode ser ferido por elas (ex.: as sombras do Limbo).
export function criarPosGolpe({ estados = [], critico = false, danoOriginal = 0, nomeAtacante = '', custoGolpeTotal = 0, aoAcertar = [], nivel = 'normal', marcas = [], tiposDano = [], tipoGolpe = '', elemento = '', energias = [], energiaOculta = false } = {}) {
    const textos = [];
    const escudosPosAbsorcao = new Map(); // alvo-personagem: lista de escudos gravada após a absorção
    const estadosPosGolpe = new Map(); // alvo-personagem: { condicoes, duracaoEstados } gravados por este golpe (os reusos partem deles)
    const jaAcordou = new Set(); // alvos cujos estados que se desfazem com dano (Dormindo) já foram tratados aqui
    let danoAtacante = 0;
    let danoAtacanteAntesDaCena = 0; // parte devolvida que ainda não passou pelos modificadores da Cena
    let atingiuComDano = false;
    let primeiroAlvoAtingido = null; // alvo (já com estados do golpe) do 1º que sofreu Dano: é o "alvo" do evento `acertou` do atacante
    // 🕳️ Efeitos 'Ao acertar' que mexem no ALVO (dreno de energia, debuff): valem em cada alvo-personagem que sofreu Dano.
    const noAlvoCheio = entradasNoAlvo(aoAcertar);
    const executados = new Map(); // quem a execução levou a 0 neste golpe: o texto do Feed, à espera da gravação
    const execucoes = new Map(); // alvo-personagem que sofreu Dano: { valor, origem } da execução (core/aoAcertar.js > executarAlvo)
    let avisouSemFicha = false;
    const externos = [];
    const avisosEnergia = []; // só quem distingue as energias lê (core/vantagemEnergia.js > avisosDeEnergiaVisiveis)
    const energiaDoGolpe = () => ({ energias, cenario: useStore.getState().cenario, oculta: energiaOculta });
    const roubado = {}; // energia -> bruto tirado dos alvos pelo dreno com `roubar` (vai para quem acertou)
    return {
        // `bloqueado` (core/bloqueioParcial.js): o alvo segurou o golpe, mas parte dele passou; é o que vale dos efeitos do golpe neste alvo.
        // `atravessou` (core/modoLogia.js): o golpe Físico passou pelo corpo elemental do alvo; nada dele pega.
        aplicar(idAlvo, alvoDoGolpe, danoNoAlvo, { bloqueado = '', atravessou = false } = {}) {
            let alvo = alvoDoGolpe;
            if (!alvo) return danoNoAlvo;
            if (atravessou) { textos.push(textoAtravessou(alvo.nome)); return 0; }
            const estadosDoAlvo = bloqueado ? estadosNoBloqueio(estados, bloqueado) : estados;
            const noAlvo = bloqueado ? aoAcertarNoBloqueio(noAlvoCheio, bloqueado) : noAlvoCheio;
            // 🛡️ God Mode (Imunidade total do alvo-personagem): ignora TUDO — nada de Reflexo, estados do golpe, 'Ao acertar' no alvo, escudo
            // gasto nem efeitos no atacante que dependem de ter causado Dano (atingiuComDano continua falso). Sem Imunidade nada muda.
            if (alvo.isPersonagem && alvo.personagemNome) {
                const fresca = (useStore.getState().personagens || {})[alvo.personagemNome] || alvo.ficha;
                if (temImunidadeTotal(fresca)) { textos.push(`${alvo.nome} está com Imunidade total: o golpe não surtiu efeito`); return 0; }
                // 🔏 Imune a tudo, exceto golpes com certas marcas (core/marcas.js): sem a marca, nada passa (Dano, estados, Reflexo).
                const bloqueio = bloqueioPorImunidade(fresca, marcas, alvo.nome);
                if (bloqueio) { textos.push(bloqueio); return 0; }
            }
            let dano = danoNoAlvo;
            let devolveu = false;
            if (alvo.isPersonagem) {
                const r = resolverReflexoAutomatico({ alvo, danoNoAlvo: dano, danoOriginal, nomeAtacante, custoGolpeTotal });
                if (r.texto) { dano = r.danoNoAlvo; danoAtacante += r.danoNoAtacante; if (r.antesDaCena) danoAtacanteAntesDaCena += r.danoNoAtacante; textos.push(r.texto); devolveu = true; }
            }
            if (dano > 0 && alvo.isPersonagem) {
                // Quem este golpe faz dormir não acorda com ele mesmo: o que se desfaz com dano é tratado aqui, e não na gravação da Vida.
                if ([...((alvo.ficha || {}).condicoes || []), ...estadosDoAlvo].some(c => c && saiComDano(c.id))) jaAcordou.add(idAlvo);
                alvo = mexerNosEstadosAnteriores(alvo, turnosParaEstender(noAlvo, critico), textos);
                if (alvo !== alvoDoGolpe) estadosPosGolpe.set(idAlvo, estadoDoAlvoComEstados(alvo, []));
            }
            if (estadosDoAlvo.length > 0 && (devolveu ? dano > 0 : true)) {
                const r = aplicarEstadosDoGolpe({ idAlvo, alvo, estados: estadosDoAlvo, critico, fonte: nomeAtacante, turnosExtras: turnosDoNervo(alvo.isPersonagem ? alvo.ficha : null, nomeAtacante, elemento), energia: energiaDoGolpe() });
                avisosEnergia.push(...(r.avisos || []));
                if (r.texto) textos.push(r.texto);
                if (alvo.isPersonagem && r.aplicados && r.aplicados.length > 0) estadosPosGolpe.set(idAlvo, estadoDoAlvoComEstados(alvo, r.aplicados, nomeAtacante));
            }
            if (dano > 0 && noAlvo.length > 0) {
                if (alvo.isPersonagem && alvo.ficha) {
                    // Ficha MAIS RECENTE do alvo no store (a do `alvo` é a do momento do clique): reduz a janela de sobrescrever buffs/energia novos.
                    const fichaFresca = (useStore.getState().personagens || {})[alvo.personagemNome] || alvo.ficha;
                    const ajuste = ajustarAoAcertarPelaEnergia(noAlvo, { ...energiaDoGolpe(), fichaAlvo: alvo.ficha, nomeAlvo: alvo.nome });
                    avisosEnergia.push(...ajuste.avisos);
                    const r = resolverAoAcertarNoAlvo(ajuste.entradas, fichaFresca, { critico, nomeAtacante, dano });
                    const campos = { ...r.campos, ...(r.buffs ? { buffsTemporarios: r.buffs } : {}) };
                    if (Object.keys(campos).length > 0) salvarCamposPersonagem(alvo.personagemNome, campos);
                    Object.keys(r.roubado || {}).forEach((k) => { roubado[k] = (roubado[k] || 0) + r.roubado[k]; });
                    r.textos.forEach(t => textos.push(`${alvo.nome}: ${t}`));
                } else if (!avisouSemFicha) {
                    avisouSemFicha = true;
                    textos.push('ℹ️ O alvo não tem ficha: dreno de energia, debuff e cura reduzida (Ao acertar) não se aplicam a ele.');
                }
            }
            if (dano > 0) { atingiuComDano = true; if (!primeiroAlvoAtingido) primeiroAlvoAtingido = alvoDoGolpe; }
            // 🛡️ Por último: escudos/Vida temporária do alvo-personagem absorvem o Dano final (efeitos 'Ao acertar' valem mesmo que o escudo absorva tudo).
            if (dano > 0 && alvo.isPersonagem && alvo.personagemNome) {
                const a = absorverEmPersonagem(alvo.personagemNome, alvo.ficha, dano, alvo.nome, alvo.fichaFixa === true);
                if (a.texto) { dano = a.restante; textos.push(a.texto); }
                if (a.escudosNovos) escudosPosAbsorcao.set(idAlvo, a.escudosNovos);
            }
            const execucao = dano > 0 && alvo.isPersonagem ? execucaoDoGolpe(noAlvo, critico) : null;
            if (execucao) execucoes.set(idAlvo, execucao); else execucoes.delete(idAlvo);
            return dano;
        },
        // 💀 Vida (bruta) com que o alvo fica: 0 se o golpe o deixou no limite da execução ou abaixo; senão, a que chegou. Use antes de gravar.
        vidaDepois(idAlvo, alvo, novoHp) {
            const e = execucoes.get(idAlvo);
            const max = Number(alvo && alvo.hpMax);
            if (!e || !(max > 0) || !(novoHp > 0) || novoHp > max * e.valor / 100) return novoHp;
            executados.set(idAlvo, `💀 ${e.origem ? `${e.origem} executou` : 'O golpe executou'} ${alvo.nome}!`);
            return 0;
        },
        executou(idAlvo) { return executados.has(idAlvo); },
        // Depois de gravar: só anuncia se o alvo caiu mesmo (um gatilho como "Negar morte" pode tê-lo salvado).
        anunciarExecucao(idAlvo, vidaFinal) { if (executados.has(idAlvo) && !(vidaFinal > 0)) textos.push(executados.get(idAlvo)); executados.delete(idAlvo); },
        // Use no lugar do alvo ao gravar o Dano (gravarVidaDoAlvo): leva junto os escudos pós-absorção do alvo-personagem (para os gatilhos dele partirem da lista certa).
        alvoParaGravar(idAlvo, alvo) {
            const extra = {
                ...(escudosPosAbsorcao.has(idAlvo) ? { escudosNovos: escudosPosAbsorcao.get(idAlvo) } : {}),
                ...(estadosPosGolpe.has(idAlvo) ? { estadosNovos: estadosPosGolpe.get(idAlvo) } : {}),
                ...(jaAcordou.has(idAlvo) ? { semAcordar: true } : {}),
            };
            return Object.keys(extra).length > 0 ? { ...alvo, ...extra } : alvo;
        },
        // Nível do golpe (normal|critico|fatal) para o evento `atingido` do alvo-personagem: passe a gravarVidaDoAlvo({ golpe }).
        golpe() { return { nivel, ...(nomeAtacante ? { atacante: nomeAtacante } : {}), ...(tiposDano.length > 0 ? { tiposDano } : {}), ...(tipoGolpe ? { tipoGolpe } : {}) }; },
        // 🔔 Frases dos gatilhos do alvo (Negar morte etc.), vindas de gravarVidaDoAlvo, entram no resumo do golpe.
        adicionarTextos(r) { ((r && r.textos) || []).forEach(t => textos.push(`🔔 ${t}`)); if (r && Array.isArray(r.externos)) externos.push(...r.externos); },
        // O que os gatilhos dos alvos fazem em quem atacou (services/gatilhosEventos.js > aplicarExternosDeGatilhos).
        externosDosAlvos() { return [...externos]; },
        // 🔋 Junta aos avisos de energia do golpe (feed.avisosEnergia) os dos efeitos que ele deixou.
        comAvisosDeEnergia(feed) { return avisosEnergia.length > 0 ? { ...feed, avisosEnergia: [...((feed && feed.avisosEnergia) || []), ...avisosEnergia] } : feed; },
        resultado() { return { textos: [...textos], danoAtacante, ...(danoAtacanteAntesDaCena > 0 ? { danoAtacanteAntesDaCena } : {}), aoAcertar: atingiuComDano ? aoAcertar : [], critico, ...(Object.keys(roubado).length > 0 ? { roubado: { ...roubado } } : {}) }; },
        // 🔔 Algum alvo sofreu Dano? (dispara o evento `acertou` do atacante) e o nível do golpe.
        causouDano() { return atingiuComDano; },
        // 🎯 O alvo para as condições alvo_* dos gatilhos `acertou` (null se ninguém sofreu Dano).
        alvoAtingido() { return primeiroAlvoAtingido; },
    };
}
