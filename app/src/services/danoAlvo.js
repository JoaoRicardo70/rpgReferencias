// ==========================================
// 💥 GRAVAR DANO EM OUTRO PERSONAGEM (jogador ou NPC com ficha própria) direto no Firebase:
// Vida, Fadiga dinâmica do golpe e o último elemento recebido (que alimenta a Resistência/Domínio
// elemental do alvo). Usado pelo Dano Rápido do Mestre e pelo Ataque contra um alvo-personagem.
// ==========================================
import useStore from '../stores/useStore';
import { aplicarDanoDireto, aplicarFadigaDireta, aplicarElementoDireto, aplicarElementoNivelDireto, salvarCamposPersonagem } from './firebase-sync';
import { absorverDano, descreverAbsorcao } from '../core/escudos';
import { coletarGatilhos } from '../core/gatilhos';
import { temImunidadeTotal, camposParaGravar } from '../core/gatilhosAplicar';
import { aplicarDanoNaVidaDaFicha } from './danoVida';
import { FATOR_EXIBICAO_VITAIS, danoExibidoParaBruto } from '../core/vitals';
import { calcularGanhoFadigaDinamico } from '../core/fadiga';
import { zenkaiAposRegistrar, registrarDanoZenkai, camposZenkaiAlterados } from '../core/zenkai';
import { getVidaMaxBrutaNpc } from '../core/gavetaNpc';
import { paraBarra } from '../core/vidaCombate';
import { fatorDaFicha } from './vidaCombate';
import { avisarIlusoesDoDano } from './ilusoes';
import { perderCargasComDano } from '../core/duracaoEstados';

// 😴 Dormindo e afins (core/duracaoEstados.js) perdem 1 stack com o dano: { textos, campos } a gravar (null apaga), ou null se nada muda.
export function cargasPerdidasComDano(ficha, nome = '') {
    const { condicoes, duracaoEstados } = ficha || {};
    const tmp = { condicoes, ...(duracaoEstados ? { duracaoEstados } : {}) };
    const r = perderCargasComDano(tmp, nome);
    if (!r.mudou) return null;
    return { textos: r.textos, campos: { condicoes: tmp.condicoes || null, ...(duracaoEstados ? { duracaoEstados: tmp.duracaoEstados || null } : {}) } };
}

// 🛡️ Escudos e Vida Temporária (core/escudos.js) de OUTRO personagem: tira do escudo dele o que der do Dano FINAL (escala exibida) e grava só
// o campo `escudos` (null apaga). Usa a ficha mais recente do store. Devolve { restante, absorvido, texto }; sem escudos, nada é gravado.
export function absorverEmPersonagem(nome, ficha, danoExibido, nomeNoFeed = '', fixa = false) {
    // `fixa` (reusos de golpe): usa a ficha dada (com os escudos já consumidos pelo laço), sem reler o store.
    const fresca = fixa ? ficha : ((useStore.getState().personagens || {})[nome] || ficha);
    // 🛡️ Imunidade total (God Mode): nada é absorvido nem consumido; o dano que sobra é 0.
    if (temImunidadeTotal(fresca) && Number(danoExibido) > 0) return { restante: 0, absorvido: 0, texto: `${nomeNoFeed || nome} está com Imunidade total: nenhum dano foi sofrido`, imune: true };
    const r = absorverDano(fresca, danoExibido);
    if (!(r.absorvido > 0)) return { restante: Math.max(0, Number(danoExibido) || 0), absorvido: 0, texto: '' };
    salvarCamposPersonagem(nome, { escudos: r.escudosNovos.length > 0 ? r.escudosNovos : null });
    // escudosNovos: a lista que ficou gravada (o store ainda tem a antiga); gravarDanoEmPersonagem a aplica no clone antes dos gatilhos.
    return { restante: r.restante, absorvido: r.absorvido, texto: descreverAbsorcao(nomeNoFeed || nome, r), escudosNovos: r.escudosNovos };
}

// 🔔 Quem golpeou, para os gatilhos do alvo que agem no atacante (só personagem com ficha, e nunca o próprio alvo).
function atacanteComFicha(nomeAtacante, nomeAlvo) {
    const st = useStore.getState();
    if (!nomeAtacante || nomeAtacante === nomeAlvo || !(nomeAtacante === st.meuNome || (st.personagens || {})[nomeAtacante])) return {};
    return { atacante: { nome: nomeAtacante } };
}

// `ficha` = ficha ATUAL do alvo; `vidaFinalBruta` = Vida já reduzida, na escala bruta gravada (já com a Vida de Combate aplicada por quem chamou,
// que informa em `pontos` o dano do golpe depois do escudo, para os gatilhos verem o número em pontos e não o da barra). `golpeou`: houve dano, mesmo que o escudo
// tenha absorvido tudo; `semAcordar`: quem chamou já cuidou dos estados que se desfazem com dano.
export function gravarDanoEmPersonagem(nome, ficha, vidaFinalBruta, { elemento = null, nivelOverride = null, nomeNoFeed = '', escudosNovos, eventoId, golpe, autoInfligido = false, fichaFixa = false, pontos, semAcordar = false, golpeou = false } = {}) {
    // 🔔 Alvo com Imunidade total ou gatilhos: quem grava o dano executa os gatilhos dele, sobre a ficha mais fresca, e grava só os campos tocados.
    const fresca = fichaFixa ? ficha : ((useStore.getState().personagens || {})[nome] || ficha);
    const danoBruto = (Number(fresca && fresca.vida && fresca.vida.atual) || 0) - Math.max(0, vidaFinalBruta);
    if (fresca && fresca.vida && danoBruto > 0 && (temImunidadeTotal(fresca) || coletarGatilhos(fresca).length > 0)) {
        const clone = JSON.parse(JSON.stringify(fresca));
        // A absorção já foi gravada à parte: o clone parte da lista de escudos PÓS-absorção, para o escudo de um gatilho somar a ela (e não desfazê-la).
        if (Array.isArray(escudosNovos)) { if (escudosNovos.length > 0) clone.escudos = JSON.parse(JSON.stringify(escudosNovos)); else delete clone.escudos; }
        // O escudo já foi consumido antes (absorverEmPersonagem): aqui só o dano que sobrou, em escala exibida.
        const r = aplicarDanoNaVidaDaFicha(clone, danoBruto / FATOR_EXIBICAO_VITAIS, { nome: nomeNoFeed || nome, jaAbsorvido: true, fatorVida: 1, ...atacanteComFicha(golpe && golpe.atacante, nome), danoRecebido: pontos ?? danoBruto / FATOR_EXIBICAO_VITAIS, ...(eventoId ? { eventoId } : {}), ...(golpe ? { golpe: { elemento, ...golpe } } : {}), ...(autoInfligido ? { autoInfligido: true } : {}), ...(semAcordar ? { semAcordar: true } : {}) });
        // 💥 Zenkai: só os campos alterados da telemetria (não o nó inteiro).
        const campos = camposParaGravar(clone, r.caminhos.filter(c => c !== 'vida/atual' && c !== 'combate/zenkai'));
        if (r.caminhos.includes('combate/zenkai')) Object.assign(campos, camposZenkaiAlterados(fresca.combate && fresca.combate.zenkai, clone.combate && clone.combate.zenkai));
        if (Object.keys(campos).length > 0) salvarCamposPersonagem(nome, campos);
        gravarEfeitosDoDano(nome, clone, clone.vida.atual, { elemento, nivelOverride, vidaBase: Number(fresca.vida.atual) || 0, fadigaBase: Math.max(0, Number(fresca.combate && fresca.combate.fadigaExtra) || 0) });
        return { textos: r.textos, vidaFinalBruta: clone.vida.atual, anulado: r.anulado, ...(r.externos ? { externos: r.externos } : {}) };
    }
    const acordou = !semAcordar && !autoInfligido && (danoBruto > 0 || golpeou) && !temImunidadeTotal(fresca) ? cargasPerdidasComDano(fresca, nomeNoFeed || nome) : null;
    if (acordou) salvarCamposPersonagem(nome, acordou.campos);
    // 💥 Zenkai do alvo (sem gatilhos o dano não passa por aplicarDanoNaVida): grava só `combate/zenkai`, calculado numa cópia da ficha mais fresca.
    if (danoBruto > 0 && !autoInfligido) {
        const z = zenkaiAposRegistrar(fresca, (c) => { if (!c.vida) return false; c.vida.atual = Math.max(0, vidaFinalBruta); return registrarDanoZenkai(c, danoBruto, getVidaMaxBrutaNpc(c)); });
        if (z) salvarCamposPersonagem(nome, z); // campos aninhados combate/zenkai/<campo>
    }
    gravarEfeitosDoDano(nome, ficha, vidaFinalBruta, { elemento, nivelOverride, vidaBase: Number(ficha && ficha.vida && ficha.vida.atual) || 0, fadigaBase: Math.max(0, Number(ficha && ficha.combate && ficha.combate.fadigaExtra) || 0) });
    return { textos: acordou ? acordou.textos : [], vidaFinalBruta: Math.max(0, vidaFinalBruta) };
}

// Grava a Vida, a Fadiga dinâmica e o elemento recebido (o miolo de sempre; `ficha` = ficha atual do alvo).
// vidaBase/fadigaBase = os valores que este cliente conhecia ANTES do golpe: a Vida e a Fadiga são gravadas como DELTA transacional
// (dois golpes simultâneos de clientes diferentes se somam, em vez de um sobrescrever o outro). O teto da Vida é o máximo do alvo.
function gravarEfeitosDoDano(nome, ficha, vidaFinalBruta, { elemento = null, nivelOverride = null, vidaBase, fadigaBase } = {}) {
    const fichaAlvo = ficha || {};
    const novaVida = Math.max(0, vidaFinalBruta);
    // Ficha "simulada" com a Vida já reduzida (e o elemento/nível deste golpe já registrados), só pra
    // calcular o ganho de Fadiga deste golpe com o dado mais atual — nunca é gravada.
    const fichaSimulada = {
        ...fichaAlvo,
        vida: { ...(fichaAlvo.vida || {}), atual: novaVida },
        combate: { ...(fichaAlvo.combate || {}), ultimoElementoRecebido: elemento || null, ultimoElementoRecebidoNivel: nivelOverride }
    };
    const fadigaExtraAtual = Math.max(0, Number(fichaAlvo.combate && fichaAlvo.combate.fadigaExtra) || 0);
    const novaFadigaExtra = fadigaExtraAtual + calcularGanhoFadigaDinamico(fichaSimulada);

    const vidaMax = getVidaMaxBrutaNpc(fichaAlvo);
    aplicarDanoDireto(nome, novaVida, Number.isFinite(vidaBase) ? { base: vidaBase, ...(vidaMax > 0 ? { max: vidaMax } : {}) } : undefined);
    // 🌀 Quem estava sob ilusão e tem detecção "após Dano" (core/ilusoes.js) percebe agora que algo está errado.
    if (Number.isFinite(vidaBase) && vidaBase - novaVida > 0) avisarIlusoesDoDano(nome);
    aplicarFadigaDireta(nome, novaFadigaExtra, Number.isFinite(fadigaBase) ? { base: fadigaBase } : undefined);
    aplicarElementoDireto(nome, elemento || null);
    aplicarElementoNivelDireto(nome, nivelOverride);
}

// Dano Rápido do Mestre em OUTRO jogador: escudo -> gatilhos -> Vida. Devolve { texto (escudo), textos (gatilhos) }.
// Sem gatilhos nem Imunidade total faz EXATAMENTE o de sempre (absorverEmPersonagem + gravarDanoEmPersonagem).
export function aplicarDanoEmPersonagem(nome, ficha, danoExibido, valorRaw, { elemento = null, nivelOverride = null, golpe, autoInfligido = false } = {}) {
    const abs = absorverEmPersonagem(nome, ficha, danoExibido, nome);
    const fatorVida = fatorDaFicha((useStore.getState().personagens || {})[nome] || ficha);
    const semFator = abs.absorvido > 0 ? danoExibidoParaBruto(abs.restante) : (abs.imune ? 0 : valorRaw);
    const sobra = abs.absorvido > 0 ? abs.restante : (abs.imune ? 0 : Math.max(0, Number(danoExibido) || 0));
    const naBarra = paraBarra(sobra, fatorVida);
    const rawFinal = fatorVida === 1 ? semFator : danoExibidoParaBruto(naBarra);
    const g = gravarDanoEmPersonagem(nome, ficha, Math.max(0, ((ficha && ficha.vida && ficha.vida.atual) || 0) - rawFinal), { elemento, nivelOverride, nomeNoFeed: nome, escudosNovos: abs.escudosNovos, golpe, autoInfligido, ...(abs.absorvido > 0 ? { golpeou: true } : {}), ...(naBarra !== sobra && { pontos: sobra }) });
    return { texto: abs.texto, textos: g.textos, escudosNovos: abs.escudosNovos, sobra, naBarra, anulado: g.anulado === true, vidaFinalBruta: g.vidaFinalBruta };
}

// Grava a Vida do alvo de um Ataque (personagem: gravarDanoEmPersonagem). Devolve { textos } dos gatilhos do alvo.
export function gravarVidaDoAlvo(idAlvo, alvo, novoHpBruto, { elemento = null, golpe, pontos } = {}) {
    if (!alvo) return { textos: [] };
    if (alvo.isPersonagem) {
        return gravarDanoEmPersonagem(alvo.personagemNome, alvo.ficha, novoHpBruto, { elemento, nomeNoFeed: alvo.nome, escudosNovos: alvo.escudosNovos, golpe, fichaFixa: alvo.fichaFixa === true, pontos, ...(alvo.semAcordar ? { semAcordar: true } : {}) });
    }
    return { textos: [], vidaFinalBruta: Math.max(0, novoHpBruto) };
}
