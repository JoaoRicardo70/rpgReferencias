import { ocultoPara } from '../../core/invocacao';
import { inicioDeTurnoDosNervos, ligacoesDoDono } from '../../core/sistemaNervoso';
import { expirarAnulacoesNoTurno, itemAnulado } from '../../core/anulacao';
import React, { createContext, useContext, useState, useMemo, useRef, useEffect, useCallback } from 'react';
import { vooNaMesmaCasa } from '../../core/altitudeNoMapa';
import useStore, { sanitizarNome } from '../../stores/useStore';
import { acertoGarantidoPorExpansao, sanitizar as chaveDoNome } from '../../core/expansaoDominio';
import { barreiraNoCaminho } from '../../core/barreiraExpansao';
import { salvarFichaSilencioso, salvarFirebaseImediato, enviarParaFeed, salvarCenarioCompleto, zerarIniciativaGlobal, aplicarDanoDireto, aplicarFadigaDireta, aplicarElementoDireto, aplicarElementoNivelDireto, salvarCamposPersonagem } from '../../services/firebase-sync';
import { imagemParaCenario } from '../../services/imagemFicha';
import { calcularAcerto, calcularEficaciaCura, somarBonusBase } from '../../core/engine';
import { montarContextoDeCombate } from '../../core/efeitosCondicionais';
import { classificarRolagem } from '../../core/rolagemDado';
import { montarContextoAdaptacao, aplicarAdaptacaoNoTurno, aplicarZenkaiNoTurno } from '../../core/adaptacaoTurno';
import { abrirTurnoZenkai, iniciarZenkai, novaTelemetriaZenkai, zenkaiLigado, CAMINHOS_ZENKAI } from '../../core/zenkai';
import { registrarGastoDeEnergia } from '../../core/zenkaiMedicao';
import { CAMINHOS_ADAPTACAO } from '../../core/adaptacao';
import { getRacas } from '../../core/racas';
import { salvarRacasDaMesa, definirRacaDoPersonagemDireto } from '../../services/racasMesa';
import { getEquipes, getRelacoes, equipeDe, moverParaEquipe, textoMudancaDeLado, ladoEstaOculto, alvoNoFiltro, sanitizarEquipes, sanitizarRelacoes, comoCombatente, patchLadoOculto } from '../../core/lados';
import { normalizarDecisoes, aprovarGanhosPermanentesLigado, cenarioComAprovacao, calcularPendencias, fotografarGanhos, lerGanhosPermanentes, CAMINHO_FOTO_GANHOS } from '../../core/aprovacaoPermanente';
import AprovacaoGanhosPermanentes from '../mestre/AprovacaoGanhosPermanentes';
import { zerarDanoDaLuta } from '../../core/danoDaLuta';
import { combateAtivo as combateAtivoNoCenario, getRodada, iniciarCombateNoCenario, encerrarCombateNoCenario, avancarRodadaSeVoltou, marcarQueAgiu } from '../../core/combateEstado';
import { aplicarCoresDado, lerCoresDado } from '../../core/coresDado';
import { getConfigDado } from '../../core/configuracoes';
import { alternarPresencaNaTaverna, naCallNesteAparelho } from '../../core/chats';
import { idDesteAparelho } from '../../services/aparelho';
import { podeAcessarCena, cenarioComAcessoDaCena } from '../../core/cenasRegiao';
import { infoAvatarDaFicha, fichaVisualDoToken } from '../../core/avatar';
import { assinarFalhasDeImagem } from '../../core/imagemVerificada';
import { escalarEfeitosPorEstagio } from '../../core/estagios';
import { efeitosAtivosDoItem } from '../../core/efeitosItem';
import { escalarDanoPelaVida, getVidaMaxExibidaFicha, getPontosVidaTotal } from '../../core/danoProporcional';
import { golpeEquipado, limitePoderDoGolpe } from '../../core/classesMecanicas';
import { poderMuitoSuperior } from '../../core/forcaBruta';
import { alternarAcao, restaurarAcoes } from '../../core/acoes';
import { ehNpc } from '../../core/tipoPersonagem';
import { normalizarFundo, tamanhoDaCena, tamanhoValido, TAMANHO_CENARIO } from '../../core/cenariosGerados';
import { camposDoClima } from '../../core/clima3D';
import { camposPosicaoNaCena } from '../../core/gavetaNpc';
import { aplicarVisaoEnganada } from '../../core/ilusoes';
import useCegueira from '../shared/useCegueira';
import { posicionarEfeitoPorClique } from '../../services/ilusoes';
import { getPoderParaDisputa, getPoderDoAlvo, getPoderDeEntidade, calcularDisputaPoder, aplicarDisputaAoDano, descreverDisputa, resolverAcertoNoAlvo } from '../../core/disputaPoder';
import { aplicarRegeneracaoDeTurno, descansarCompleto, VITAIS_REGENERAVEIS, FATOR_EXIBICAO_VITAIS, danoExibidoParaBruto, getTetoExibidoComFator } from '../../core/vitals';
import { calcularGanhoFadigaDinamico } from '../../core/fadiga';
import { caminhosDoEquipado, fotoDoEquipado, guardadasDesde } from '../../core/contratoArma';
import { cobrarContrato, aplicarCustosPorTurno, fotoDosPoderes, camposDePoderesAlterados, camposDeTecnicasAlteradas } from '../../core/custoPorTurno';
import { passarTurnoDasRecargas } from '../../core/recargaPoder';
import { danoDeEstadosNoTurno, descreverDanoDeEstados } from '../../core/condicoes';
import { passarTurnoDosEstados } from '../../core/duracaoEstados';
import { passarTurnoDosBuffs, curaPassivaDoTurno, curaEnergiasPassivaDoTurno } from '../../core/suporte';
import { getVidaMaxBrutaNpc } from '../../core/gavetaNpc';
import { getNivelDominio, calcularReducaoDanoElemental } from '../../core/dominios';
import { resolverAtorCombate } from '../../core/atorCombate';
import { aplicarDanoRapidoNaMesa } from '../../services/danoRapidoMesa';
import { arremessarNaMesa } from '../../services/arremesso';
import { getPosicaoEntidade, getAlcanceMaximo, verificarAlvoNoAlcance } from '../../core/alcance';
import { aplicarDanoEmPersonagem } from '../../services/danoAlvo';
import { aplicarDanoNaVidaDaFicha, textoDosGatilhos, cenaAtualDaMesa, perguntarGatilhosDeDano, criarEscolhaDoDono } from '../../services/danoVida';
import { paraBarra, paraPontos, vidaMaxEmPontos, textoNaBarra } from '../../core/vidaCombate';
import { fatorDaFicha } from '../../services/vidaCombate';
import { aplicarAurasNoTurno } from '../../services/auraTurno';
import { passarTurnoDaImunidadeTotal, camposDeGatilhosAlterados, camposParaGravar, dispararEventoNaFicha } from '../../core/gatilhosAplicar';
import { zerarAtaquesNoTurno, CAMINHO_ATAQUES_NO_TURNO } from '../../core/ataquesNoTurno';
import { cobrarDanosAdiados, CAMINHO_DANOS_ADIADOS } from '../../core/danoAdiado';
import { assinaturaDoGolpe, desvantagemPorRepetir } from '../../core/golpeRepetido';
import { registrarMovimento, zerarQuadradosNoTurno, CAMINHO_QUADRADOS_NO_TURNO } from '../../core/movimentoNoTurno';
import { dispararEventoMeu, dispararEventoEmPersonagem, dispararResultadoDoAcerto } from '../../services/gatilhosEventos';
import { abrirPedidoDeDefesa } from '../../services/escolhaDefesa';
import { gastarAjudas, gastarBracoMorto } from '../../services/ajudar';
import { resolverAlvoCombate, idAlvoPersonagem, ehAlvoPersonagem, defesaEfetivaDoAlvo, chavesDePlanosAbertosDaMesa } from '../../core/alvoCombate';
import { emPlanosDiferentes } from '../../core/planoExpansao';
import { ordenarOrdemTurno, chaveEntidadeTurno, moverChaveNaOrdem, recalcularIndiceTurno, indiceDaVez, camposDaVez } from '../../core/turnos';
import { rolarIniciativaDaFicha, textoDaRolagem, npcsSemIniciativaNaCena } from '../../core/iniciativaRolagem';
import { visaoDoMapaParaSexta, chaveDaVisao } from '../../core/sextaFeiraAcoes';
import { enviarPing } from '../../services/ping';
import { passarTurnoDosStacks } from '../../core/marcadoresCena';
import { passarTurnoDaAdaptacaoInfinita } from '../../core/adaptacaoInfinitaTurno';

// 🎯 O Dano Rápido do Mestre conta como GOLPE (nível normal): dispara o evento `atingido` dos gatilhos de quem o sofre.

export const MAP_SIZE = 30;
export const PALETA = ['#ff003c', '#0088ff', '#00ff88', '#ffcc00', '#ff00ff', '#00ffff', '#ff8800', '#88ff00'];

export function urlSeguraParaCss(url) {
    if (!url || typeof url !== 'string') return '';
    const trimmed = url.trim();
    if (!/^https?:\/\//i.test(trimmed) && !/^data:image\//i.test(trimmed)) return '';
    return `url("${trimmed.replace(/["\\]/g, '').replace(/\)/g, '%29')}")`;
}

const DADO_FECHADO = { ativo: false, numero: 20, finalResult: null, cor: '#00ffcc', nivel: 'normal', quemRolou: '' };

// 🎲 Começa a animação do dado conforme o que o jogador escolheu em ⚙️ Configurações (core/configuracoes.js > getConfigDado):
//   desligado = nada (o resultado já está no Feed); simples = o arremesso de sempre; física = o dado cai, quica e rola
//   (components/mapa/MapaCombate.jsx > MapaDadoAnimado; quem avisa que pousou é o próprio dado 3D).
export function iniciarAnimacaoDado(setDadoAnim, { rawRoll, quemRolou, resultadoRolagem, souQuemRolou = false, forcar = false }) {
    const cfg = getConfigDado();
    if (cfg.modo === 'desligado') return;
    if (cfg.modo === 'fisica') {
        // Até o dado pousar ele usa a cor de uma rolagem comum: a cor do resultado (crítico, fatal, falha) só aparece junto com o número.
        const neutra = aplicarCoresDado(classificarRolagem({ valor: 10, tipo: 'acerto' }), lerCoresDado());
        setDadoAnim({
            corNeutra: neutra.cor, corTextoNeutra: neutra.corTexto,
            ativo: true, id: `${Date.now()}-${Math.random().toString(36).slice(2, 7)}`, fisica: true, numero: rawRoll, finalResult: rawRoll,
            pousou: false, segurando: cfg.mao && souQuemRolou, efeitos: cfg.efeitos, cor: resultadoRolagem.cor, corTexto: resultadoRolagem.corTexto,
            nivel: resultadoRolagem.nivel, duracaoMs: resultadoRolagem.duracaoMs, quemRolou, forcar
        });
        return;
    }
    setDadoAnim({ ativo: true, numero: Math.floor(Math.random() * 20) + 1, finalResult: null, cor: '#00ffcc', nivel: 'normal', quemRolou, forcar });
    let intervalos = 0;
    const tempoGiro = setInterval(() => {
        setDadoAnim(prev => ({ ...prev, numero: Math.floor(Math.random() * 20) + 1 }));
        intervalos++;
        if (intervalos > 15) {
            clearInterval(tempoGiro);
            setDadoAnim({ ativo: true, numero: rawRoll, finalResult: rawRoll, cor: resultadoRolagem.cor, corTexto: resultadoRolagem.corTexto, nivel: resultadoRolagem.nivel, quemRolou, forcar, efeitos: cfg.efeitos });
            setTimeout(() => { setDadoAnim(DADO_FECHADO); }, resultadoRolagem.duracaoMs);
        }
    }, 80);
}

// 🔥 Início de turno (reset de Ações + Fadiga de Combate dinâmica + Regeneração automática) — a
// MESMA conta pra qualquer personagem (jogador ou NPC), usada por avancarTurno tanto pro
// caminho "sou eu mesmo" (updateFicha local) quanto pro caminho "é outro jogador" (escrita direta
// no Firebase via salvarCamposPersonagem, ver firebase-sync.js). Muta o rascunho recebido (draft
// Immer OU um clone solto, tanto faz). A ordem importa: calcularGanhoFadigaDinamico precisa rodar
// ANTES de aplicarRegeneracaoDeTurno, senão a cura já aplicada no mesmo tick esconderia o quão
// gasto o personagem estava entrando neste turno.
// 👻 Nome no anúncio "É a vez de X agir!" do Feed: quem o Mestre deixou oculto (cenario.tokensOcultos) aparece como "alguém".
export function nomeNoAnuncioDaVez(nome, cenario) {
    const ocultos = cenario && Array.isArray(cenario.tokensOcultos) ? cenario.tokensOcultos : [];
    return ocultos.includes(nome) ? 'alguém' : nome;
}

// `contextoAdaptacao` (opcional, só jogadores): { oponente: { nome, poder } | null, divisorPoderMesa } — ver montarContextoAdaptacao. Devolve também `adaptacao` (texto do Feed, '' sem ganho registrado).
export function aplicarInicioDeTurno(ficha, nome = '', contextoAdaptacao = null) {
    // Estados como Paralisado/Atordoado/Apavorado tiram Ações do turno (core/condicoes.js > acoesPerdidas).
    restaurarAcoes(ficha, { comEstados: true });
    const equipadoAntes = fotoDoEquipado(ficha);
    // 🔔 A Imunidade total (core/gatilhosAplicar.js) perde 1 turno no começo do turno do dono, antes de qualquer dano deste turno.
    passarTurnoDaImunidadeTotal(ficha);
    // 🚫 O que alguém anulou neste personagem (core/anulacao.js) dura até o começo do próximo turno dele.
    const textoAnulacao = expirarAnulacoesNoTurno(ficha);

    if (!ficha.combate) ficha.combate = {};
    // ⚔️ Contador de ataques do turno (core/ataquesNoTurno.js): zera SEMPRE no início do turno do portador (alimenta "primeiro ataque do turno").
    zerarAtaquesNoTurno(ficha); zerarQuadradosNoTurno(ficha); // 👣 quadrados percorridos (core/movimentoNoTurno.js) também zeram
    // 💥 Zenkai (core/zenkai.js): fecha o gasto de Energia do turno anterior (ou abre a telemetria no 1º turno / de quem entrou depois). Só com Zenkai ligado e combate ativo
    // (contextoAdaptacao != null). Um erro aqui nunca impede o turno.
    if (contextoAdaptacao) { try { abrirTurnoZenkai(ficha, { reiniciar: contextoAdaptacao.zenkaiReiniciar === true }); } catch (e) { console.error('Zenkai: abertura do turno falhou', e); } }
    // 🧬 Adaptação (core/adaptacao.js): no INÍCIO do turno do portador, mede a diferença de Poder para o oponente mais forte da cena e compõe o ganho no fator de combate.
    // Medida ANTES de qualquer outra mudança do turno (Fadiga/regeneração). Um erro aqui nunca impede o turno (aplicarAdaptacaoNoTurno não lança).
    const resAdaptacao = aplicarAdaptacaoNoTurno(ficha, contextoAdaptacao);
    ficha.combate.fadigaTurnos = Math.max(0, (Number(ficha.combate.fadigaTurnos) || 0) + 1);
    // incluirEsforcoPoder: lutar acima do limiar de Poder cansa mesmo com Vida/Energias cheias.
    const ganhoDinamicoDoTurno = calcularGanhoFadigaDinamico(ficha, { incluirEsforcoPoder: true });
    ficha.combate.fadigaExtra = Math.max(0, (Number(ficha.combate.fadigaExtra) || 0) + ganhoDinamicoDoTurno);

    aplicarRegeneracaoDeTurno(ficha, ganhoDinamicoDoTurno);
    // ✨ Buffs temporários de Suporte (core/suporte.js) perdem 1 turno no começo do turno do dono; os que acabam saem.
    if (Array.isArray(ficha.buffsTemporarios) && ficha.buffsTemporarios.length > 0) ficha.buffsTemporarios = passarTurnoDosBuffs(ficha).lista;
    const cura = aplicarCuraPassivaNoTurno(ficha);
    // 🔋 Poderes ligados com custo por turno pagam a energia (ou desligam sem ela) e ⏳ as recargas em turnos perdem 1 (core/custoPorTurno.js, core/recargaPoder.js).
    // As recargas (e os bloqueios pós-uso, core/bloqueioDepois.js) contam ANTES dos custos: quem desligar agora por falta de energia começa a contar no próximo turno.
    const recargasMudaram = passarTurnoDasRecargas(ficha);
    const custos = aplicarCustosPorTurno(ficha);
    // 💥 Zenkai: a energia que os Poderes com custo por turno pagaram entra no gasto do turno que começa.
    if (custos.gastos && contextoAdaptacao) registrarGastoDeEnergia(ficha, { drenos: custos.gastos });
    const estados = aplicarDanoDeEstadosNoTurno(ficha, nome);
    // 💥 Zenkai: conta o turno do portador (Fadiga, Forma ativa, Vida mínima, razão do oponente). Depois do dano dos estados (que se registra sozinho).
    aplicarZenkaiNoTurno(ficha, contextoAdaptacao);
    // 🔔 Gatilhos de turno (core/gatilhos.js): poderDesligou (Poder desligado por falta de energia) e turnoInicio do dono. Os usos 'por turno' voltam aqui.
    const gatilhos = { textos: textoAnulacao ? [textoAnulacao] : [], caminhos: [] };
    // ⚔️ Stacks por Turno (core/marcadoresCena.js): os aprovados ganham 1 + o nível do Acumulativo. Um erro aqui nunca impede o turno.
    try { const textoStacks = passarTurnoDosStacks(ficha); if (textoStacks) gatilhos.textos.push(textoStacks); } catch (e) { console.error('Stacks por Turno falharam', e); }
    const cenaId = cenaAtualDaMesa();
    const juntar = (r) => { r.textos.forEach(t => gatilhos.textos.push(t)); r.caminhos.forEach(c => { if (!gatilhos.caminhos.includes(c)) gatilhos.caminhos.push(c); }); };
    // ♾️ Adaptação Infinita (core/adaptacaoInfinitaTurno.js): +8 de Acerto, +8 de Resistência se foi atingido e o dano contínuo que vence em 2 turnos.
    // Depois do dano dos estados deste turno. Nunca lança.
    juntar(passarTurnoDaAdaptacaoInfinita(ficha));
    // turnoInicio PRIMEIRO (ele devolve os usos 'por turno'); depois os poderDesligou, para não apagarem o uso que acabaram de gastar.
    // Um gatilho que falha nunca impede o turno de começar.
    try {
        juntar(dispararEventoNaFicha(ficha, { tipo: 'turnoInicio' }, { cenaId, nome }));
        (custos.ids || []).forEach(id => juntar(dispararEventoNaFicha(ficha, { tipo: 'poderDesligou', poderId: String(id) }, { cenaId, nome })));
    } catch (e) { console.error('Gatilhos do início do turno falharam', e); }
    // 🧠 Sistema Nervoso (core/sistemaNervoso.js): Ações travadas, Aura dos Nervos e o preço de quem copiou a Forma sem controle.
    try {
        const ligacoes = ficha.combate.sistemaNervoso ? ligacoesDoDono(useStore.getState().personagens, nome).filter(l => l.n > 0) : [];
        juntar(inicioDeTurnoDosNervos(ficha, { ligacoes, causarDano: (f, bruto) => aplicarDanoNaVidaDaFicha(f, Math.floor(bruto / FATOR_EXIBICAO_VITAIS / (fatorDaFicha(f) || 1)), { nome, nomeEscudo: 'Escudo', autoInfligido: true }).caminhos }));
    } catch (e) { console.error('Sistema Nervoso: o início do turno falhou', e); }
    // 📜 Acabou neste turno o que suspendia o contrato da Arma Espiritual (core/contratoArma.js): a arma comum sai da mão.
    try {
        cobrarContrato(ficha);
        const guardadas = guardadasDesde(equipadoAntes, ficha);
        if (guardadas.length > 0) gatilhos.textos.push(`o contrato voltou a valer: guardou ${guardadas.join(', ')}`);
        caminhosDoEquipado(equipadoAntes, ficha).forEach(c => { if (!gatilhos.caminhos.includes(c)) gatilhos.caminhos.push(c); });
    } catch (e) { console.error('Contrato da Arma Espiritual falhou', e); }
    return { estados, cura, custos: custos.textos, gatilhos, adaptacao: resAdaptacao ? resAdaptacao.texto : '', poderesAlterados: custos.desligados > 0 || recargasMudaram > 0 };
}

// ⏳ Fim do turno de `quem` (item da ordem de iniciativa): os estados com prazo perdem 1 turno e saem ao chegar a 0. Dois caminhos, como no início do turno:
// eu (updateFicha + debounce) e outro jogador (só os caminhos tocados). Devolve as frases para o Feed.
export function encerrarDuracaoDeEstados(quem, storeState, { updateFicha }) {
    if (quem.nome === storeState.meuNome) {
        if (!storeState.minhaFicha || !storeState.minhaFicha.duracaoEstados) return [];
        let textos = [];
        updateFicha((f) => { textos = passarTurnoDosEstados(f).textos; });
        salvarFichaSilencioso();
        return textos;
    }
    const fresca = storeState.personagens && storeState.personagens[quem.nome];
    if (!fresca || !fresca.duracaoEstados) return [];
    const clone = JSON.parse(JSON.stringify(fresca));
    const r = passarTurnoDosEstados(clone);
    if (r.mudou) salvarCamposPersonagem(quem.nome, camposDeGatilhosAlterados(fresca, clone));
    return r.textos;
}

// ✨ Suporte passivo (core/suporte.js): a Cura de Poderes/Técnicas/Itens/Arma sempre ligados cai na Vida no começo do turno do dono,
// já com os cortes de cura dos estados. Nunca baixa a Vida de quem está acima do teto. Devolve o texto para o Feed ('' sem cura).
function aplicarCuraPassivaNoTurno(ficha) {
    const textos = [];
    const vida = aplicarCuraPassivaDaVida(ficha);
    if (vida) textos.push(vida);
    const energias = aplicarCuraPassivaDeEnergias(ficha);
    if (energias) textos.push(energias);
    return textos.join(' | ');
}

function aplicarCuraPassivaDaVida(ficha) {
    if (!ficha.vida) return '';
    const maxBruto = getVidaMaxBrutaNpc(ficha);
    const atual = Number(ficha.vida.atual);
    if (!(maxBruto > 0) || !Number.isFinite(atual)) return '';
    // ❤️‍🔥 Vida de Combate: a cura é contada em pontos de golpe e entra na barra pelo fator (a parte em % continua a mesma fração).
    const fatorVida = fatorDaFicha(ficha);
    const r = curaPassivaDoTurno(ficha, { vidaMaxExibida: vidaMaxEmPontos(maxBruto / FATOR_EXIBICAO_VITAIS, fatorVida) });
    if (r.total <= 0) return '';
    const total = Math.floor(r.total * calcularEficaciaCura(ficha));
    if (total <= 0) return '';
    ficha.vida.atual = Math.max(atual, Math.min(maxBruto, atual + danoExibidoParaBruto(paraBarra(total, fatorVida))));
    return r.partes.map(p => p.nome).join(', ') + ': +' + total.toLocaleString('pt-BR');
}

// Energias do suporte passivo: % do teto de cada uma por turno (mesmo teto da regeneração), sem corte de Eficácia de Cura;
// nunca passa do teto nem baixa quem está acima dele.
function aplicarCuraPassivaDeEnergias(ficha) {
    const { porEnergia } = curaEnergiasPassivaDoTurno(ficha);
    const partes = [];
    Object.keys(porEnergia).forEach((k) => {
        try {
            if (!ficha[k]) return;
            const teto = getTetoExibidoComFator(k, ficha);
            const atual = Number(ficha[k].atual) || 0;
            if (!(teto > 0) || atual >= teto) return;
            const novo = Math.max(atual, Math.min(teto, atual + teto * (porEnergia[k].pct / 100)));
            ficha[k].atual = novo;
            const ganho = Math.floor((novo - atual) / FATOR_EXIBICAO_VITAIS);
            if (ganho > 0) partes.push(`${k} +${ganho.toLocaleString('pt-BR')} (${porEnergia[k].fontes.map(f => f.nome).join(', ')})`);
        } catch (e) { /* pula só esta energia */ }
    });
    return partes.join(', ');
}

// 🩸 Estados negativos (core/condicoes.js): Queimado/Sangrando/Criogenia causam dano por stack no começo do turno de quem está
// afetado. Dano direto (sem Reduções): tira da Vida bruta da ficha (vida.atual). Devolve o texto para o feed ('' sem dano).
// ⏱️ O dano que um golpe deixou para este turno (core/danoAdiado.js) entra junto.
export function aplicarDanoDeEstadosNoTurno(ficha, nome = '') {
    const r = danoDeEstadosNoTurno(ficha);
    const adiado = cobrarDanosAdiados(ficha);
    if (r.total + adiado.total <= 0) return '';
    let extra = '';
    if (ficha.vida) {
        // 🛡️ Escudos/Vida temporária absorvem o dano dos estados (sem Reduções).
        // 🔔 Ponto único de dano na Vida (core/danoVida.js): Imunidade total, escudo e gatilhos.
        const vr = aplicarDanoNaVidaDaFicha(ficha, r.total + adiado.total, { nome, nomeEscudo: 'Escudo' });
        // Imunidade total: o dano dos estados não foi sofrido, então o texto não lista dano.
        if (vr.imune) return vr.textos.join(' | ');
        if (vr.textoEscudo) extra = ` | 🛡️ ${vr.textoEscudo}`;
        if (vr.textos.length > 0) extra += ` | ${textoDosGatilhos(vr)}`;
    } else return '';
    return [r.total > 0 ? descreverDanoDeEstados(r) : '', adiado.texto].filter(Boolean).join(' | ') + extra;
}

// 🔥 Recorta de uma ficha só os campos que aplicarInicioDeTurno pode ter mudado, no formato de
// caminhos relativos que salvarCamposPersonagem espera — usado pra escrever DIRETO no Firebase de
// OUTRO jogador (nunca a ficha inteira, só o que realmente mudou aqui). Usa a MESMA lista
// VITAIS_REGENERAVEIS de core/vitals.js (inclui pv/pm, não só os 5 vitais principais) — listar os
// vitais aqui à mão de novo já causou, numa rodada anterior desta correção, o mesmo bug que ela
// tentava consertar (pv/pm regenerando na hora só pra depois nunca serem escritos no Firebase de
// outro jogador).
function camposDeInicioDeTurno(ficha, camposPoderes = {}, escudosMudaram = false) {
    const campos = {};
    VITAIS_REGENERAVEIS.forEach((k) => {
        if (ficha[k] && ficha[k].atual !== undefined) campos[`${k}/atual`] = ficha[k].atual;
    });
    if (ficha.combate) {
        if (ficha.combate.fadigaTurnos !== undefined) campos['combate/fadigaTurnos'] = ficha.combate.fadigaTurnos;
        if (ficha.combate.ataquesNoTurno !== undefined) campos[CAMINHO_ATAQUES_NO_TURNO] = ficha.combate.ataquesNoTurno;
        if (ficha.combate.quadradosNoTurno !== undefined) campos[CAMINHO_QUADRADOS_NO_TURNO] = ficha.combate.quadradosNoTurno;
        if (ficha.combate.fadigaExtra !== undefined) campos['combate/fadigaExtra'] = ficha.combate.fadigaExtra;
        // 🧬 Adaptação (core/adaptacao.js): só os campos que o início do turno mexe.
        if (ficha.combate.adaptacaoLigada === true) CAMINHOS_ADAPTACAO.forEach((c) => { const v = ficha.combate[c.split('/')[1]]; if (v !== undefined) campos[c] = v; });
        // 💥 Zenkai (core/zenkai.js): a telemetria do combate inteira (um nó só).
        if (zenkaiLigado(ficha) && ficha.combate.zenkai !== undefined) CAMINHOS_ZENKAI.forEach((c) => { campos[c] = ficha.combate[c.split('/')[1]]; });
        // ⏳ Ações seguradas expiram no começo do turno de quem segurou (core/acoes.js > restaurarAcoes).
        if (ficha.combate.acoesSeguradas !== undefined) campos['combate/acoesSeguradas'] = ficha.combate.acoesSeguradas;
        if (ficha.combate.escudoEnergia !== undefined) campos['combate/escudoEnergia'] = ficha.combate.escudoEnergia; // 🔋 acaba no começo do turno
        if (ficha.combate.acaoSeguradaCredito !== undefined) campos['combate/acaoSeguradaCredito'] = ficha.combate.acaoSeguradaCredito;
        // ⚡ Recargas das Habilidades dentro do Poder (core/habilidadesPoder.js).
        if (ficha.combate.recargasHab !== undefined) campos['combate/recargasHab'] = ficha.combate.recargasHab;
        if (ficha.combate.danosAdiados !== undefined) campos[CAMINHO_DANOS_ADIADOS] = ficha.combate.danosAdiados;
        // 🤝 Ajudas recebidas (core/ajudar.js).
        if (ficha.combate.ajudas !== undefined) campos['combate/ajudas'] = ficha.combate.ajudas;
        // ⛔ Bloqueios pós-uso (core/bloqueioDepois.js).
        if (ficha.combate.bloqueios !== undefined) campos['combate/bloqueios'] = ficha.combate.bloqueios;
    }
    if (ficha.buffsTemporarios !== undefined) campos.buffsTemporarios = ficha.buffsTemporarios;
    // 🛡️ Poder desligado por falta de energia leva o escudo dele junto (null apaga a chave no Firebase).
    if (escudosMudaram) campos.escudos = ficha.escudos === undefined ? null : ficha.escudos;
    // ⏳🔋 Poderes: só os caminhos poderes/{i}/campo que mudaram (core/custoPorTurno.js > camposDePoderesAlterados), nunca o array inteiro.
    Object.assign(campos, camposPoderes);
    if (ficha.acoes) {
        ['padrao', 'bonus', 'reacao'].forEach((t) => {
            if (!ficha.acoes[t]) return;
            campos[`acoes/${t}/max`] = ficha.acoes[t].max;
            campos[`acoes/${t}/atual`] = ficha.acoes[t].atual;
        });
    }
    return campos;
}

const MapaFormContext = createContext(null);

// 🛡️ Zonas: o filtro 'inimigos'/'aliados' é RELATIVO ao conjurador (core/lados.js > alvoNoFiltro). Sem equipes configuradas = o comportamento de sempre
// (jogador = aliado; NPC = inimigo). Conjurador sem ficha achada é tratado como um jogador. `st` = useStore.getState().
function alvoDaZonaPassa(zona, alvo, st) {
    if (zona.alvosFiltro !== 'inimigos' && zona.alvosFiltro !== 'aliados') return true;
    const c = zona.conjurador;
    const fichaC = c ? (c === st.meuNome ? st.minhaFicha : (st.personagens || {})[c]) : null;
    return alvoNoFiltro(st.cenario, fichaC ? comoCombatente(fichaC) : null, alvo, zona.alvosFiltro);
}

export function useMapaForm() {
    const ctx = useContext(MapaFormContext);
    if (!ctx) return null;
    return ctx;
}

export function MapaFormProvider({ children }) {
    const minhaFicha = useStore(s => s.minhaFicha);
    const meuNome = useStore(s => s.meuNome);
    const personagens = useStore(s => s.personagens);
    const updateFicha = useStore(s => s.updateFicha);
    const feedCombate = useStore(s => s.feedCombate) || [];
    const isMestre = useStore(s => s.isMestre);
    const mesaCriador = useStore(s => s.mesaCriador);
    const modoJogador = useStore(s => s.modoJogador);
    // Em Modo Jogador o Criador também enxerga a mesa como jogador (sem as Cenas "só do Criador").
    const souCriador = !!meuNome && meuNome === mesaCriador && !modoJogador;
    const entidadeInspecionada = useStore(s => s.entidadeInspecionada);
    const setEntidadeInspecionada = useStore(s => s.setEntidadeInspecionada);
    const alvoSelecionado = useStore(s => s.alvoSelecionado);
    const cenario = useStore(s => s.cenario);
    const abaAtiva = useStore(s => s.abaAtiva);
    
    const fichaSegura = minhaFicha || {};

    const [modo3D, setModo3D] = useState(false);
    const [tamanhoCelula, setTamanhoCelula] = useState(35);
    const [iniciativaInput, setIniciativaInput] = useState(() => fichaSegura.iniciativa || 0);
    const [altitudeInput, setAltitudeInput] = useState(0);
    
    // (turnoAtualIndex: de quem é a vez, resolvido pela chave gravada logo depois de ordemIniciativa — core/turnos.js > indiceDaVez)
    const [feedIndexTurnoAtual, setFeedIndexTurnoAtual] = useState(0);
    const [jogadorHistory, setJogadorHistory] = useState(null);

    const [mapQD, setMapQD] = useState(1);
    const [mapFD, setMapFD] = useState(20);
    const [mapBonus, setMapBonus] = useState(0);
    const [mapStat, setMapStat] = useState('destreza');
    
    const [mapUsarProf, setMapUsarProf] = useState(false);
    const profGlobal = parseInt(fichaSegura.proficienciaBase) || 0;
    
    const [mapVantagens, setMapVantagens] = useState(() => fichaSegura.ataqueConfig?.vantagens || 0);
    const [mapSemDefesa, setMapSemDefesa] = useState({}); // 🎯 Indesviável/Imbloqueável só do golpe da vez (core/semDefesa.js)
    const [mapDesvantagens, setMapDesvantagens] = useState(() => fichaSegura.ataqueConfig?.desvantagens || 0);
    
    const [novaCenaNome, setNovaCenaNome] = useState('');
    const [novaCenaEscala, setNovaCenaEscala] = useState(1.5);
    // 🗺️ Tamanho do mapa da nova cena (30, 45 ou 60 casas por lado; core/cenariosGerados.js > TAMANHOS_MAPA).
    const [novaCenaTamanho, setNovaCenaTamanho] = useState(TAMANHO_CENARIO);
    const [novaCenaUnidade, setNovaCenaUnidade] = useState('m');
    const [novaCenaApenasCriador, setNovaCenaApenasCriador] = useState(false);
    const [uploadingMap, setUploadingMap] = useState(false);

    const [dadoAnim, setDadoAnim] = useState({ ativo: false, numero: 20, finalResult: null, cor: '#00ffcc', quemRolou: '' });
    // Posição no feed = descartados (podados do store) + tamanho atual: continua crescendo mesmo com o feed limitado.
    const feedDescartados = useStore(s => s.feedDescartados) || 0;
    const feedTotal = feedCombate.length + feedDescartados;
    const prevFeedLen = useRef(feedTotal);

    const [cenaVisualizadaId, setCenaVisualizadaId] = useState(null);
    const cenaAtivaIdGlobal = cenario?.ativa || 'default';

    // 🔥 Se a Cena publicada pra mesa toda mudar (alguém deu "Publicar para Todos" ou entrou num
    // mapa novo pelo Mapa Mundi), solta qualquer "Ver Cena Oculta" que o Mestre tivesse fixado
    // antes — senão ele ficava travado olhando pra uma prévia antiga pra sempre, e a Cena nova
    // nunca aparecia sozinha pra ele (só descobria abrindo o Gerenciador de Cenas manualmente).
    const cenaAtivaIdGlobalRef = useRef(cenaAtivaIdGlobal);
    useEffect(() => {
        if (cenaAtivaIdGlobalRef.current !== cenaAtivaIdGlobal) {
            cenaAtivaIdGlobalRef.current = cenaAtivaIdGlobal;
            setCenaVisualizadaId(null);
        }
    }, [cenaAtivaIdGlobal]);

    // Mestre/Co-Mestre pode olhar qualquer Cena em segredo; jogador só abre (pelo menu da região do Mapa) uma Cena
    // que existe e que ele tem acesso — se ela for apagada ou o acesso for retirado, volta pra Cena publicada.
    const jogadorPodeVerVisualizada = !!cenaVisualizadaId && podeAcessarCena(cenario?.lista?.[cenaVisualizadaId], cenaVisualizadaId, { ehMestre: false, souCriador, meuNome, ativaId: cenaAtivaIdGlobal });
    const cenaRenderId = (cenaVisualizadaId && (isMestre || jogadorPodeVerVisualizada)) ? cenaVisualizadaId : cenaAtivaIdGlobal;

    // 🎭 Ator de combate (core/atorCombate.js): o NPC em que o Mestre está atuando, ou null (= eu mesmo).
    const atorCombateSel = useStore(s => s.atorCombate);
    const atorAtivo = useMemo(
        () => resolverAtorCombate(atorCombateSel, { personagens, isMestre, cenaId: cenaRenderId }),
        [atorCombateSel, personagens, isMestre, cenaRenderId]
    );
    // 🎯 Trocou quem age: as caixas do golpe da vez não passam para o outro.
    const nomeDoAtor = atorAtivo?.nomeFicha || '';
    useEffect(() => { setMapSemDefesa({}); }, [nomeDoAtor]);

    const cenaAtual = cenario?.lista?.[cenaRenderId] || { nome: 'Desconhecido', img: '', escala: 1.5, unidade: 'm' };

    const isModoRP = cenario?.modoRP === true;
    const [mestreVendoRP, setMestreVendoRP] = useState(false);
    
    const tavernaAtivos = Array.isArray(cenario?.tavernaAtivos) ? cenario.tavernaAtivos : [];
    // Na call POR ESTE aparelho (o PC e o celular da mesma conta são aparelhos diferentes).
    const isPresenteNaTaverna = naCallNesteAparelho(cenario, meuNome, idDesteAparelho());

    // Atualiza a altitude baseada na cena atual!
    // (O campo Z volta para a altura salva de quem se move: ver o efeito logo depois de posNaCena, mais abaixo.)

    const toggleModoRP = useCallback(() => {
        const novoCenario = JSON.parse(JSON.stringify(cenario || {}));
        novoCenario.modoRP = !novoCenario.modoRP;
        if (!novoCenario.modoRP) { novoCenario.tavernaAtivos = []; delete novoCenario.tavernaAparelhos; }
        salvarCenarioCompleto(novoCenario);
        enviarParaFeed({ 
            tipo: 'sistema', 
            nome: 'SISTEMA', 
            texto: novoCenario.modoRP 
                ? '🍻 A Party entrou na Sala de Espera! O Mestre está a moldar a realidade...' 
                : '🌍 O VÉU FOI LEVANTADO! A REALIDADE É REVELADA!' 
        });
    }, [cenario]);

    const togglePresencaTaverna = useCallback(() => {
        salvarCenarioCompleto(alternarPresencaNaTaverna(cenario, meuNome, idDesteAparelho()));
    }, [cenario, meuNome]);

    // 🔥 CORREÇÃO: este useMemo lia só o PRIMEIRO personagem (por ordem de chaves) que tivesse
    // QUALQUER coisa em compendioOverrides -- como toda ficha tem `compendioOverrides: {}` por
    // padrão (um objeto VAZIO, mas ainda assim "truthy"), isso na prática travava sempre no
    // primeiro personagem da lista (ou na própria ficha do Mestre, sempre truthy), nunca mesclando
    // overrides de vários personagens/Mestres diferentes -- Grands/candidatos/ícones de classe
    // customizados salvos por OUTRO Mestre/jogador podiam nunca aparecer no Mapa, dependendo de
    // quem estivesse vendo. `CompendioFormContext.jsx` (fonte real do Compêndio) já resolvia isso
    // com uma mesclagem completa via Object.assign -- replicado aqui, exatamente igual.
    const overridesCompendio = useMemo(() => {
        let globais = { classes: {}, grands: {}, condicoes: {}, elementos: {}, regras: {} };

        if (personagens) {
            Object.values(personagens).forEach(p => {
                if (p && p.compendioOverrides) {
                    if (p.compendioOverrides.classes) Object.assign(globais.classes, p.compendioOverrides.classes);
                    if (p.compendioOverrides.grands) Object.assign(globais.grands, p.compendioOverrides.grands);
                    if (p.compendioOverrides.condicoes) Object.assign(globais.condicoes, p.compendioOverrides.condicoes);
                    if (p.compendioOverrides.elementos) Object.assign(globais.elementos, p.compendioOverrides.elementos);
                    if (p.compendioOverrides.regras) Object.assign(globais.regras, p.compendioOverrides.regras);
                }
            });
        }

        if (minhaFicha && minhaFicha.compendioOverrides) {
            if (minhaFicha.compendioOverrides.classes) Object.assign(globais.classes, minhaFicha.compendioOverrides.classes);
            if (minhaFicha.compendioOverrides.grands) Object.assign(globais.grands, minhaFicha.compendioOverrides.grands);
            if (minhaFicha.compendioOverrides.condicoes) Object.assign(globais.condicoes, minhaFicha.compendioOverrides.condicoes);
            if (minhaFicha.compendioOverrides.elementos) Object.assign(globais.elementos, minhaFicha.compendioOverrides.elementos);
            if (minhaFicha.compendioOverrides.regras) Object.assign(globais.regras, minhaFicha.compendioOverrides.regras);
        }

        return globais;
    }, [minhaFicha, personagens]);

    const toggleActionDot = useCallback((tipo, isAvailable, entidadeNome) => {
        if (entidadeNome === meuNome) {
            updateFicha(f => {
                alternarAcao(f, tipo, isAvailable);
            });
            salvarFichaSilencioso();
        } else if (isMestre) {
            // O Mestre mexe nas Ações de um NPC (ficha de outro personagem): grava só o campo `acoes` dele.
            const fichaNpc = useStore.getState().personagens[entidadeNome];
            if (!fichaNpc || !ehNpc(fichaNpc)) return;
            const copia = JSON.parse(JSON.stringify(fichaNpc));
            alternarAcao(copia, tipo, isAvailable);
            salvarCamposPersonagem(entidadeNome, { acoes: copia.acoes });
        }
    }, [meuNome, isMestre, updateFicha]);

    // 🎲 Botão "Testar" da tela de Configurações: rola um dado de mentira (nível: normal, critico, fatal ou falha) em qualquer aba.
    useEffect(() => {
        const aoTestar = (e) => {
            const nivel = (e && e.detail && e.detail.nivel) || 'normal';
            const valor = { normal: 13, critico: 19, fatal: 20, falha: 1 }[nivel] || 13;
            const resultado = aplicarCoresDado(classificarRolagem({ valor, tipo: 'acerto' }), lerCoresDado());
            iniciarAnimacaoDado(setDadoAnim, { rawRoll: valor, quemRolou: meuNome || 'Você', resultadoRolagem: resultado, souQuemRolou: true, forcar: true });
        };
        window.addEventListener('rpg-testar-dado', aoTestar);
        return () => window.removeEventListener('rpg-testar-dado', aoTestar);
    }, [meuNome]);

    useEffect(() => {
        if (feedTotal > prevFeedLen.current) {
            const newItem = feedCombate[feedCombate.length - 1];
            if (newItem && newItem.rolagem && (newItem.tipo === 'acerto' || newItem.tipo === 'dano')) {
                const painelMapa = document.querySelector('.mapa-panel');
                const mapaVisivel = painelMapa && (painelMapa.offsetWidth > 0 || painelMapa.offsetHeight > 0);
                const isAbaMapa = String(abaAtiva || '').toLowerCase().includes('map');

                if (mapaVisivel || isAbaMapa) {
                    let rawRoll = 0;
                    let regexStrong = /<strong>(\d+)<\/strong>/g;
                    let match;
                    while ((match = regexStrong.exec(newItem.rolagem)) !== null) {
                        let v = parseInt(match[1]);
                        if (v > rawRoll) rawRoll = v;
                    }
                    if (rawRoll === 0) { 
                        let regexArr = /\[(.*?)\]/;
                        let mArr = regexArr.exec(newItem.rolagem);
                        if (mArr) {
                            let clean = mArr[1].replace(/<[^>]*>?/gm, ''); 
                            let nums = clean.split(',').map(n => parseInt(n.trim(), 10)).filter(n => !isNaN(n));
                            if (nums.length > 0) rawRoll = Math.max(...nums);
                        }
                    }
                    if (rawRoll > 0) {
                        const resultadoRolagem = aplicarCoresDado(classificarRolagem({ valor: rawRoll, tipo: newItem.tipo, armaStr: newItem.armaStr }), lerCoresDado());
                        const corFinal = resultadoRolagem.cor;
                        iniciarAnimacaoDado(setDadoAnim, { rawRoll, quemRolou: newItem.nome, resultadoRolagem, souQuemRolou: newItem.nome === meuNome });
                    }
                }
            }
        }
        prevFeedLen.current = feedTotal;
    }, [feedCombate, feedTotal, abaAtiva, meuNome]);

    useEffect(() => {
        setMapVantagens(fichaSegura.ataqueConfig?.vantagens || 0);
        setMapDesvantagens(fichaSegura.ataqueConfig?.desvantagens || 0);
    }, [fichaSegura.ataqueConfig?.vantagens, fichaSegura.ataqueConfig?.desvantagens]);

    const changeVantagem = useCallback((e) => {
        const val = parseInt(e.target.value) || 0;
        setMapVantagens(val);
        updateFicha(f => { if(!f.ataqueConfig) f.ataqueConfig = {}; f.ataqueConfig.vantagens = val; });
        salvarFichaSilencioso();
    }, [updateFicha]);

    const changeDesvantagem = useCallback((e) => {
        const val = parseInt(e.target.value) || 0;
        setMapDesvantagens(val);
        updateFicha(f => { if(!f.ataqueConfig) f.ataqueConfig = {}; f.ataqueConfig.desvantagens = val; });
        salvarFichaSilencioso();
    }, [updateFicha]);

    // 🏞️ Cena com um cenário pronto (core/cenariosGerados.js): sem imagem enviada, só { bioma, semente, detalhe } em `fundo`.
    const criarCenaComCenario = useCallback((fundoBruto) => {
        if (!isMestre) return false;
        const fundo = normalizarFundo(fundoBruto);
        if (!fundo) return false;
        if (!novaCenaNome.trim()) { alert('Por favor, dê um nome à cena antes de escolher o cenário!'); return false; }
        const novaCenaId = 'cena_' + Date.now();
        const novoCenario = JSON.parse(JSON.stringify(cenario || {}));
        if (!novoCenario.lista) novoCenario.lista = {};
        novoCenario.lista[novaCenaId] = {
            nome: novaCenaNome.trim(), img: '', fundo, escala: parseFloat(novaCenaEscala) || 1.5, unidade: novaCenaUnidade,
            ...(tamanhoValido(novaCenaTamanho) !== TAMANHO_CENARIO ? { tamanho: tamanhoValido(novaCenaTamanho) } : {}),
            ...(souCriador && novaCenaApenasCriador ? { apenasCriador: true } : {})
        };
        salvarCenarioCompleto(novoCenario);
        setCenaVisualizadaId(novaCenaId);
        if (!(souCriador && novaCenaApenasCriador)) {
            enviarParaFeed({ tipo: 'sistema', nome: 'SISTEMA', texto: `🗺️ O Mestre começou a preparar uma área desconhecida...` });
        }
        setNovaCenaNome('');
        setNovaCenaApenasCriador(false);
        return true;
    }, [isMestre, cenario, novaCenaNome, novaCenaEscala, novaCenaTamanho, novaCenaUnidade, souCriador, novaCenaApenasCriador]);

    const handleUploadNovaCena = useCallback(async (e) => {
        if (!isMestre) return;
        const file = e.target.files[0];
        if (!file) return;
        if (!novaCenaNome.trim()) return alert('Por favor, dê um nome à cena antes de anexar o mapa!');
        setUploadingMap(true);
        try {
            const urlPermanente = await imagemParaCenario(file);
            const novaCenaId = 'cena_' + Date.now();
            const novoCenario = JSON.parse(JSON.stringify(cenario));
            if (!novoCenario.lista) novoCenario.lista = {};
            novoCenario.lista[novaCenaId] = {
                nome: novaCenaNome, img: urlPermanente, escala: parseFloat(novaCenaEscala) || 1.5, unidade: novaCenaUnidade,
                ...(tamanhoValido(novaCenaTamanho) !== TAMANHO_CENARIO ? { tamanho: tamanhoValido(novaCenaTamanho) } : {}),
                // 🔥 Só o Mestre Supremo (souCriador) pode criar uma Cena que nem os Co-Mestres veem
                // no Gerenciador — enquanto ela não for publicada pra mesa toda.
                ...(souCriador && novaCenaApenasCriador ? { apenasCriador: true } : {})
            };
            // Com a imagem dentro do cenário a gravação é maior: se falhar, o Mestre precisa saber.
            Promise.resolve(salvarCenarioCompleto(novoCenario)).then((ok) => {
                if (ok === false) alert('⚠️ Não foi possível salvar a cena no servidor — ela pode não aparecer para os outros jogadores. Verifique sua conexão e tente de novo.');
            });
            setCenaVisualizadaId(novaCenaId);
            // Cena "só o Mestre Supremo vê" não avisa ninguém no feed — senão entregaria que algo
            // está sendo preparado escondido.
            if (!(souCriador && novaCenaApenasCriador)) {
                enviarParaFeed({ tipo: 'sistema', nome: 'SISTEMA', texto: `🗺️ O Mestre começou a preparar uma área desconhecida...` });
            }
            setNovaCenaNome('');
            setNovaCenaApenasCriador(false);
        } catch (err) {
            alert(err?.paraJogador ? err.message : 'Erro ao enviar a imagem para o Mapa. Verifique sua conexão ou tente uma imagem menor.');
        } finally {
            setUploadingMap(false);
        }
    }, [novaCenaNome, novaCenaEscala, novaCenaTamanho, novaCenaUnidade, novaCenaApenasCriador, souCriador, cenario, isMestre]);

    // 🏞️ Troca o cenário pronto de uma cena JÁ criada (ou, com `null`, volta à imagem enviada). Só o fundo muda: tokens, zonas e acesso ficam.
    const definirFundoDaCena = useCallback((cenaId, fundoBruto) => {
        if (!isMestre) return false;
        const cena = cenario && cenario.lista ? cenario.lista[cenaId] : null;
        if (!cena) return false;
        const novoCenario = JSON.parse(JSON.stringify(cenario));
        if (fundoBruto === null) {
            if (!cena.img) { alert('Esta cena não tem uma imagem enviada para voltar. Escolha um cenário pronto ou anexe uma imagem.'); return false; }
            delete novoCenario.lista[cenaId].fundo;
        } else {
            const fundo = normalizarFundo(fundoBruto);
            if (!fundo) return false;
            novoCenario.lista[cenaId].fundo = fundo;
        }
        salvarCenarioCompleto(novoCenario);
        return true;
    }, [isMestre, cenario]);

    // 🌦️ Hora do dia e clima de uma cena (só o 3D muda: céu, luz, chuva/neve). Dia e limpo não são gravados.
    const definirClimaDaCena = useCallback((cenaId, hora, clima) => {
        if (!isMestre) return false;
        const cena = cenario && cenario.lista ? cenario.lista[cenaId] : null;
        if (!cena) return false;
        const campos = camposDoClima(hora, clima);
        const novoCenario = JSON.parse(JSON.stringify(cenario));
        ['hora', 'clima'].forEach(k => {
            if (campos[k]) novoCenario.lista[cenaId][k] = campos[k];
            else delete novoCenario.lista[cenaId][k];
        });
        salvarCenarioCompleto(novoCenario);
        return true;
    }, [isMestre, cenario]);

    const deletarCena = useCallback((id) => {
        if(id === 'default') return alert("A cena inicial não pode ser apagada.");
        if(!window.confirm("Tem certeza que deseja apagar esta cena?")) return;
        const novoCenario = JSON.parse(JSON.stringify(cenario));
        delete novoCenario.lista[id];
        // Um combate esquecido numa cena apagada manteria a Vida de Combate ('só com combate') ligada sem ter como encerrar.
        if (novoCenario.combates) delete novoCenario.combates[id];
        if(novoCenario.ativa === id) novoCenario.ativa = 'default';
        salvarCenarioCompleto(novoCenario);
        if(cenaVisualizadaId === id) setCenaVisualizadaId(null);
    }, [cenario, cenaVisualizadaId]);

    // Quem entra na Cena: nomes = null libera todos; uma lista restringe a esses personagens (Mestre/Co-Mestre sempre entram).
    const definirAcessoCena = useCallback((id, nomes) => {
        if (!isMestre) return;
        salvarCenarioCompleto(cenarioComAcessoDaCena(JSON.parse(JSON.stringify(cenario)), id, nomes));
    }, [cenario, isMestre]);

    const coresJogadoresRef = useRef({});
    const corIndexRef = useRef(0);
    const corDoJogador = useCallback((nome) => {
        if (!coresJogadoresRef.current[nome]) {
            coresJogadoresRef.current[nome] = PALETA[corIndexRef.current % PALETA.length];
            corIndexRef.current++;
        }
        return coresJogadoresRef.current[nome];
    }, []);

    const deletarZona = useCallback((idZona) => {
        if(!window.confirm("O fluxo do tempo dissipa esta magia. Apagar a Zona de Efeito do mapa?")) return;
        const novoCenario = JSON.parse(JSON.stringify(cenario));
        novoCenario.zonas = (novoCenario.zonas || []).filter(z => z.id !== idZona);
        salvarCenarioCompleto(novoCenario);
    }, [cenario]);

    // Quando uma imagem de Forma/poder é descoberta como quebrada, redesenha para cair na próxima (não ficar preto).
    const [versaoImagensQuebradas, setVersaoImagensQuebradas] = useState(0);
    useEffect(() => assinarFalhasDeImagem(() => setVersaoImagensQuebradas(v => v + 1)), []);
    // eslint-disable-next-line react-hooks/exhaustive-deps -- a versão só serve para renovar a função (e o contexto)
    // Token de NPC da Gaveta: a imagem vem da ficha de origem (fichaVisualDoToken).
    const getAvatarInfo = useCallback((ficha) => infoAvatarDaFicha(fichaVisualDoToken(ficha, personagens)), [versaoImagensQuebradas, personagens]);

    const fmt = useCallback((n) => Number(n || 0).toLocaleString('pt-BR'), []);

    // 🗺️ O lado do mapa da cena aberta (30 nas cenas de sempre; 45/60 nas criadas maiores).
    const tamanhoMapa = tamanhoDaCena(cenaAtual);
    const cells = useMemo(() => {
        const arr = [];
        for (let y = 0; y < tamanhoMapa; y++) {
            for (let x = 0; x < tamanhoMapa; x++) { arr.push({ x, y }); }
        }
        return arr;
    }, [tamanhoMapa]);

    // 🔥 COLETA TODOS OS JOGADORES NA SALA (O Filtro de Cena é feito no TokenMap!) 🔥
    const jogadoresReais = useMemo(() => {
        const result = {};
        if (meuNome && minhaFicha) result[meuNome] = minhaFicha;
        if (personagens) {
            const nomes = Object.keys(personagens);
            for (let i = 0; i < nomes.length; i++) {
                if (nomes[i] !== meuNome) result[nomes[i]] = personagens[nomes[i]];
            }
        }
        return result;
    }, [meuNome, minhaFicha, personagens]);

    // 🌀 Quem está sob uma ilusão (core/ilusoes.js) vê o Mapa alterado: personagens escondidos, deslocados ou figuras que não existem.
    const jogadores = useMemo(() => aplicarVisaoEnganada(jogadoresReais, { ilusoes: cenario?.ilusoes, meuNome, cenaId: cenaRenderId, personagens, isMestre }), [jogadoresReais, cenario?.ilusoes, meuNome, cenaRenderId, personagens, isMestre]);

    // 🕶️ Personagem Cego (core/percepcaoCega.js): null = enxerga; 0 = nada, 1 = vultos, 2 = distingue. Só mexe no que se VÊ.
    const cegueira = useCegueira();
    const naoDistingue = cegueira !== null && cegueira < 2;
    // Quem aparece no tabuleiro: sem perceber nada, só o próprio personagem.
    const jogadoresPercebidos = useMemo(() => (cegueira === 0 ? (jogadores[meuNome] ? { [meuNome]: jogadores[meuNome] } : {}) : jogadores), [cegueira, jogadores, meuNome]);

    // 👁️ Personagem inspecionado (clique no token ou na Ordem de Turno) já resolvido pra uma entidade
    // viva desta cena. Some sozinho se o token for removido, sair da cena ou o Mestre o ocultar de
    // quem não é Mestre — a moldura volta ao normal, nunca mostra um personagem que o jogador não vê.
    const inspecao = useMemo(() => {
        if (!entidadeInspecionada) return null;
        const { tipo, id } = entidadeInspecionada;
        if (ocultoPara({ nome: id, ficha: jogadores?.[id], tokensOcultos: cenario?.tokensOcultos, isMestre, meuNome })) return null;
        if (naoDistingue && id !== meuNome) return null;
        const f = jogadores?.[id];
        if (!f) return null;
        // Mesma regra da Ordem de Turno: só quem está nesta cena (posição nova ou legada).
        const naCena = !!(f.posicoes && f.posicoes[cenaRenderId]) || !!(f.posicao && (f.posicao.cenaId || 'default') === cenaRenderId);
        if (!naCena) return null;
        return { id, nome: id, ficha: f };
    }, [entidadeInspecionada, isMestre, cenario, jogadores, cenaRenderId, naoDistingue, meuNome]);

    // Clicar de novo no mesmo personagem fecha a inspeção.
    const inspecionar = useCallback((tipo, id) => {
        const atual = useStore.getState().entidadeInspecionada;
        setEntidadeInspecionada(atual && atual.tipo === tipo && atual.id === id ? null : { tipo, id });
    }, [setEntidadeInspecionada]);
    const limparInspecao = useCallback(() => setEntidadeInspecionada(null), [setEntidadeInspecionada]);

    const playersNaTaverna = useMemo(() => {
        return tavernaAtivos.map(nome => {
            const f = (nome === meuNome) ? minhaFicha : personagens?.[nome];
            return [nome, f];
        }).filter(([n, f]) => f != null);
    }, [tavernaAtivos, meuNome, minhaFicha, personagens]);

    // 🔥 MAPA DE TOKENS INDEPENDENTES POR CENA 🔥
    const tokenMap = useMemo(() => {
        const map = {};
        const nomes = Object.keys(jogadoresPercebidos);
        for (let i = 0; i < nomes.length; i++) {
            const nome = nomes[i];
            const ficha = jogadoresPercebidos[nome];
            
            // Puxa a posição ESPECÍFICA DESTA CENA
            let pos = ficha.posicoes ? ficha.posicoes[cenaRenderId] : null;
            
            // Fallback para personagens antigos que ainda não se moveram no novo sistema
            if (!pos && ficha.posicao && (ficha.posicao.cenaId || 'default') === cenaRenderId) {
                pos = ficha.posicao;
            }

            if (pos && pos.x !== undefined) {
                const key = `${pos.x},${pos.y}`;
                if (!map[key]) map[key] = [];
                map[key].push({ nome, ficha });
            }
        }
        return map;
    }, [jogadoresPercebidos, cenaRenderId]);


    const tokens3D = useMemo(() => {
        return Object.entries(jogadoresPercebidos)
            .map(([nome, ficha]) => {
                let pos = ficha.posicoes ? ficha.posicoes[cenaRenderId] : null;
                if (!pos && ficha.posicao && (ficha.posicao.cenaId || 'default') === cenaRenderId) pos = ficha.posicao;
                return { nome, pos, ficha };
            })
            // 👥 Oculto: o Mestre vê tudo e o dono vê as próprias cópias invisíveis (core/invocacao.js).
            .filter(tk => tk.pos && tk.pos.x !== undefined && !ocultoPara({ nome: tk.nome, ficha: tk.ficha, tokensOcultos: cenario?.tokensOcultos, isMestre, meuNome }))
            .map(tk => {
                const vulto = naoDistingue && tk.nome !== meuNome;
                // 🪧 img: a mesma imagem do token do 2D (Forma ativa, ficha de origem...), para o standee do 3D. Vulto não tem.
                const img = vulto ? '' : (getAvatarInfo(tk.ficha)?.img || '');
                return { nome: tk.nome, x: tk.pos.x || 0, y: tk.pos.y || 0, z: vulto ? 0 : (tk.pos.z || 0), cor: vulto ? '#444444' : corDoJogador(tk.nome), ...(img ? { img } : {}), ...(vulto ? { vulto: true } : {}) };
            });
    }, [jogadoresPercebidos, cenaRenderId, corDoJogador, naoDistingue, meuNome, isMestre, cenario?.tokensOcultos, getAvatarInfo]);

    const ordemIniciativa = useMemo(() => {
        const lista = [];
        // O turno é MECÂNICA REAL: usa as fichas de verdade, nunca a visão enganada de uma ilusão (ela só mexe no que se vê no Mapa).
        if (jogadoresReais) {
            const nomes = Object.keys(jogadoresReais);
            for (let i = 0; i < nomes.length; i++) {
                const n = nomes[i];
                const f = jogadoresReais[n];
                
                let pos = f.posicoes ? f.posicoes[cenaRenderId] : null;
                if (!pos && f.posicao && (f.posicao.cenaId || 'default') === cenaRenderId) pos = f.posicao;

                // Só aparece na iniciativa se estiver NA CENA ATUAL!
                if (f && f.iniciativa !== undefined && f.iniciativa > 0 && pos) {
                    lista.push({ id: n, nome: n, ficha: f, iniciativa: f.iniciativa });
                }
            }
        }
        
        // 🔀 Ordem arrumada à mão pelo Mestre (cenario.ordemTurnoManual) — core/turnos.js.
        return ordenarOrdemTurno(lista, cenario?.ordemTurnoManual?.[cenaRenderId]);
    }, [jogadoresReais, cenaRenderId, cenario?.ordemTurnoManual]);

    // 🎯 De quem é a vez: pela chave gravada em cenario.vezAtualChave (a vez não pula quando alguém entra/sai da ordem no meio da
    // rodada); sem ela, o índice gravado, como antes (core/turnos.js > indiceDaVez).
    const turnoAtualIndex = useMemo(() => indiceDaVez(ordemIniciativa, cenario?.turnoAtualIndex || 0,
        { chave: cenario?.vezAtualChave, indice: cenario?.vezAtualIndice, ordem: cenario?.vezAtualOrdem }),
        [ordemIniciativa, cenario?.turnoAtualIndex, cenario?.vezAtualChave, cenario?.vezAtualIndice, cenario?.vezAtualOrdem]);

    // ⚖️ Sem Multiplicadores de Dano (agora só no Poder Calculado): a Zona acompanha só o que
    // muda o dano PURO do conjurador (Status, Dano Bruto, Letalidade). O Poder dele vai junto pra
    // Disputa de Poder contra cada alvo atingido (aplicarDisputaDaZona abaixo).
    const getDanoDinamicoZona = useCallback((zona) => {
        const storeState = useStore.getState();
        const fichaCaster = (zona.conjurador === storeState.meuNome) ? storeState.minhaFicha : storeState.personagens?.[zona.conjurador];
        const golpeDaZona = fichaCaster ? { conjuracao: true, textos: golpeEquipado(fichaCaster).textos } : null;
        const poderConjurador = fichaCaster ? getPoderParaDisputa(fichaCaster, storeState.divisorPoderMesa, golpeDaZona) : null;
        const limitePoder = fichaCaster ? limitePoderDoGolpe(fichaCaster, golpeDaZona) : null;
        let baseResult = { dano: zona.danoOriginal || zona.danoAplicado || 0, letalidade: zona.letalidadeOriginal || 0, poderConjurador, limitePoder };
        if (!fichaCaster) return baseResult;

        let danoBrutoAtual = 0; let letalidadeAtual = 0;

        const scan = (efs) => {
            (efs || []).forEach(e => {
                if (!e) return;
                const prop = (e.propriedade || '').toLowerCase().trim();
                if (prop === 'dano_bruto' || prop === 'dano_verdadeiro') danoBrutoAtual += parseFloat(e.valor) || 0;
                if (prop === 'letalidade') letalidadeAtual += parseFloat(e.valor) || 0;
            });
        };
        
        (fichaCaster.poderes || []).forEach(p => { if (!p || itemAnulado(fichaCaster, 'poderes', p.id)) return; if (p.ativa) scan(escalarEfeitosPorEstagio(p.efeitos, p)); scan(p.efeitosPassivos); });
        (fichaCaster.inventario || []).forEach(i => { if (i.equipado) { scan(efeitosAtivosDoItem(i)); scan(i.efeitosPassivos); } });
        (fichaCaster.passivas || []).forEach(p => scan(p.efeitos));
        
        // Zonas antigas guardavam o dano já multiplicado (multiplicadorOriginal): divide pra voltar
        // ao dano puro. Zonas novas gravam multiplicadorOriginal = 1.
        const baseMulti = zona.multiplicadorOriginal || 1;
        
        let somaStatusAtual = 0;
        (zona.statusKeys || []).forEach(k => {
            const str = String(fichaCaster[k]?.base || '').replace(/[^0-9]/g, '');
            somaStatusAtual += parseInt(str.substring(0, 2), 10) || 0;
        });
        
        const diffStatus = somaStatusAtual - (zona.somaStatusOriginal || somaStatusAtual);
        const diffBruto = danoBrutoAtual - (zona.danoBrutoOriginal || danoBrutoAtual);
        const diffLetalidade = letalidadeAtual - (zona.letalidadeOriginalBuffs || letalidadeAtual);
        
        const novoDano = Math.floor((zona.danoOriginal / baseMulti) + diffStatus + diffBruto);

        return { dano: novoDano > 0 ? novoDano : zona.danoOriginal, letalidade: (zona.letalidadeOriginal || 0) + diffLetalidade, poderConjurador, limitePoder };
    }, []);

    // Dano da Zona contra UM alvo, com a Disputa de Poder (conjurador vs. alvo).
    // 🎲 Zona que nasceu de um golpe de dado (zona.danoDeDados): o dano vira proporcional à Vida máxima
    // do alvo ANTES da Disputa de Poder (core/danoProporcional.js). Zona criada à mão pelo Mestre
    // (sem a marca) continua com o dano exato que ele digitou.
    const aplicarDisputaDaZona = useCallback((din, poderAlvo, vidaAlvo, proporcional, fichaAlvo) => {
        const disputa = calcularDisputaPoder(din.poderConjurador, poderAlvo, din.limitePoder);
        // ❤️‍🔥 Dado proporcional à Vida vira pontos de golpe aqui; a barra recebe a mesma fração pelo caminho normal.
        const base = proporcional ? paraPontos(escalarDanoPelaVida(din.dano, vidaAlvo, getPontosVidaTotal(useStore.getState().cenario)), fatorDaFicha(fichaAlvo)) : din.dano;
        return { dano: aplicarDisputaAoDano(base, disputa), disputa, escalado: !!proporcional };
    }, []);

    const dispararEfeitoDaZona = useCallback((zona) => {
        const cenaAtivaId = cenario?.ativa || 'default';
        const escala = cenario?.lista?.[cenaAtivaId]?.escala || 1.5;
        const din = getDanoDinamicoZona(zona);
        const danoAtual = din.dano;
        const letalAtual = din.letalidade;
        let hitLog = [];
        const hitLogMestre = [];
        let houveDisputa = false;

        const storeAtual = useStore.getState();
        // `fichaOutro` = ficha (do store) de OUTRO jogador dentro da zona; ele toma o dano pelo caminho de dano em outra ficha (escudo/imunidade/gatilhos, por delta).
        const checkHit = (pos, nome, fichaOutro = null) => {
            if (!pos || pos.x === undefined) return;
            const cenaDaEntidade = pos.cenaId || 'default';
            if (cenaDaEntidade !== (zona.cenaId || 'default')) return;
            if (!alvoDaZonaPassa(zona, comoCombatente(fichaOutro || storeAtual.minhaFicha), storeAtual)) return;

            const dX = Math.abs(pos.x - zona.x);
            const dY = Math.abs(pos.y - zona.y);
            const dZ = Math.floor(Math.abs((pos.z || 0) - (zona.z || 0)) / escala);
            
            if (Math.max(dX, dY, dZ) <= zona.raio) {
                if (nome === meuNome) {
                    const { dano, disputa, escalado } = aplicarDisputaDaZona(din, getPoderParaDisputa(minhaFicha, useStore.getState().divisorPoderMesa), getVidaMaxExibidaFicha(minhaFicha), zona.danoDeDados, minhaFicha);
                    if (disputa.ativa || escalado) houveDisputa = true;
                    hitLog.push(nome);
                    if (disputa.ativa || escalado) hitLogMestre.push(`${nome}: ${dano.toLocaleString('pt-BR')}`);
                    let textoEscudoZona = ''; let textoGatilhosZona = '';
                    const ctxZona = { nome, nomeEscudo: nome };
                    const decisoesZona = perguntarGatilhosDeDano(useStore.getState().minhaFicha, dano, ctxZona);
                    const escolhaDoDono = criarEscolhaDoDono();
                    updateFicha(f => { if (f.vida) { const r = aplicarDanoNaVidaDaFicha(f, dano, { ...ctxZona, decisoes: decisoesZona, escolher: escolhaDoDono }); textoEscudoZona = r.textoEscudo; textoGatilhosZona = textoDosGatilhos(r); } });
                    salvarFichaSilencioso();
                    if (textoEscudoZona) enviarParaFeed({ tipo: 'sistema', nome: 'SISTEMA', texto: `🛡️ ${textoEscudoZona}` });
                    if (textoGatilhosZona) enviarParaFeed({ tipo: 'sistema', nome: 'SISTEMA', texto: textoGatilhosZona });
                } else if (fichaOutro && fichaOutro.vida) {
                    const divisorZona = useStore.getState().divisorPoderMesa;
                    const { dano, disputa, escalado } = aplicarDisputaDaZona(din, getPoderParaDisputa(fichaOutro, divisorZona), getVidaMaxExibidaFicha(fichaOutro), zona.danoDeDados, fichaOutro);
                    if (disputa.ativa || escalado) houveDisputa = true;
                    hitLog.push(nome);
                    if (disputa.ativa || escalado) hitLogMestre.push(`${nome}: ${dano.toLocaleString('pt-BR')}`);
                    const r = aplicarDanoEmPersonagem(nome, fichaOutro, dano, danoExibidoParaBruto(dano), {});
                    if (r.texto) enviarParaFeed({ tipo: 'sistema', nome: 'SISTEMA', texto: `🛡️ ${r.texto}` });
                    if (r.textos && r.textos.length > 0) enviarParaFeed({ tipo: 'sistema', nome: 'SISTEMA', texto: `🔔 ${r.textos.join(' · ')}` });
                } else {
                    hitLog.push(nome);
                }
            }
        };

        // 🌪️ Os OUTROS jogadores dentro da zona também sofrem.
        Object.entries(storeAtual.personagens || {}).forEach(([nomeP, fichaP]) => {
            if (!fichaP || nomeP === meuNome) return;
            const posP = fichaP.posicoes ? fichaP.posicoes[cenaAtivaId] : fichaP.posicao;
            if (posP) checkHit(posP, nomeP, fichaP);
        });
        
        let myPos = minhaFicha?.posicoes ? minhaFicha.posicoes[cenaAtivaId] : minhaFicha?.posicao;
        if (myPos) checkHit(myPos, meuNome);
        
        if (hitLog.length > 0) {
            const letalStr = letalAtual > 0 ? ` (+${letalAtual} Letalidade)` : '';
            // Quanto cada um realmente sofreu (Disputa de Poder) é só do Mestre: vai em textoMestre.
            enviarParaFeed({ tipo: 'sistema', nome: 'SISTEMA', texto: `🌪️ A Zona [${zona.nome}] castigou ${hitLog.join(', ')} com ${danoAtual} de Dano${letalStr}!`, ...(houveDisputa ? { textoMestre: `⚖️ Dano após a Disputa de Poder: ${hitLogMestre.join(' · ')}` } : {}) });
        }
    }, [cenario, getDanoDinamicoZona, aplicarDisputaDaZona, minhaFicha, meuNome, updateFicha]);

    const processarEntradaNaZona = useCallback((oldPos, newX, newY, newZ, entidadeNome) => {
        const cenaAtivaId = cenario?.ativa || 'default';
        const escala = cenario?.lista?.[cenaAtivaId]?.escala || 1.5;
        const zonasCena = (cenario?.zonas || []).filter(zo => (zo.cenaId || 'default') === cenaRenderId && zo.danoOriginal);
        
        zonasCena.forEach(zona => {
            const stZona = useStore.getState();
            const fichaDoAlvo = entidadeNome === stZona.meuNome ? stZona.minhaFicha : (stZona.personagens || {})[entidadeNome];
            const alvoComoCombatente = comoCombatente(fichaDoAlvo);
            if (!alvoDaZonaPassa(zona, alvoComoCombatente, stZona)) return;

            let estavaDentro = false;
            if (oldPos && oldPos.x !== undefined) {
                const oldDX = Math.abs(oldPos.x - zona.x);
                const oldDY = Math.abs(oldPos.y - zona.y);
                const oldDZ = Math.floor(Math.abs((oldPos.z || 0) - (zona.z || 0)) / escala);
                estavaDentro = Math.max(oldDX, oldDY, oldDZ) <= zona.raio;
            }

            const dX = Math.abs(newX - zona.x);
            const dY = Math.abs(newY - zona.y);
            const dZ = Math.floor(Math.abs(newZ - (zona.z || 0)) / escala);
            const estaDentro = Math.max(dX, dY, dZ) <= zona.raio;

            if (!estavaDentro && estaDentro) {
                const din = getDanoDinamicoZona(zona);
                const poderAlvo = entidadeNome === meuNome ? getPoderParaDisputa(useStore.getState().minhaFicha, useStore.getState().divisorPoderMesa) : null;
                const vidaAlvoZona = entidadeNome === meuNome ? getVidaMaxExibidaFicha(useStore.getState().minhaFicha) : null;
                const { dano: danoAtual, disputa, escalado } = aplicarDisputaDaZona(din, poderAlvo, vidaAlvoZona, zona.danoDeDados, entidadeNome === meuNome ? useStore.getState().minhaFicha : null);
                const letalAtual = din.letalidade;
                const letalStr = letalAtual > 0 ? ` (+${letalAtual} Letalidade)` : '';
                const textoDisputa = disputa.ativa ? ` | ${descreverDisputa(disputa)}` : '';

                enviarParaFeed({ tipo: 'sistema', nome: 'SISTEMA', texto: `⚠️ ${entidadeNome} pisou na área de [${zona.nome}] e sofreu ${danoAtual} de Dano${letalStr} imediatamente!`, ...((disputa.ativa || escalado) ? { textoMestre: descreverDisputa(disputa) } : {}) });

                if (entidadeNome === meuNome) {
                    let textoEscudoPisar = ''; let textoGatilhosPisar = '';
                    const ctxPisar = { nome: entidadeNome, nomeEscudo: entidadeNome };
                    const decisoesPisar = perguntarGatilhosDeDano(useStore.getState().minhaFicha, danoAtual, ctxPisar);
                    const escolhaDoDono = criarEscolhaDoDono();
                    updateFicha(f => { if (f.vida) { const r = aplicarDanoNaVidaDaFicha(f, danoAtual, { ...ctxPisar, decisoes: decisoesPisar, escolher: escolhaDoDono }); textoEscudoPisar = r.textoEscudo; textoGatilhosPisar = textoDosGatilhos(r); } });
                    salvarFichaSilencioso();
                    if (textoEscudoPisar) enviarParaFeed({ tipo: 'sistema', nome: 'SISTEMA', texto: `🛡️ ${textoEscudoPisar}` });
                    if (textoGatilhosPisar) enviarParaFeed({ tipo: 'sistema', nome: 'SISTEMA', texto: textoGatilhosPisar });
                }
            }
        });
    }, [cenario, cenaRenderId, meuNome, updateFicha, getDanoDinamicoZona, aplicarDisputaDaZona]);

    // 🔥 SALVAMENTO ISOLADO DE POSIÇÕES POR CENA 🔥
    // `zForcado` (metros): o teclado do 3D já diz a altura do passo; sem ele vale o campo Z.
    const avisoBarreiraEm = useRef(0);
    const handleCellClick = useCallback((x, y, zForcado) => {
        const z = Number.isFinite(zForcado) ? Math.round(zForcado) : (parseInt(altitudeInput) || 0);

        // 🧱 Barreira de uma Expansão de Domínio: atravessar a borda só pelo teste (painel da Expansão) ou com a liberação do Mestre.
        // O token do próprio Mestre passa livre; o NPC que ele controla obedece à barreira.
        if (!(isMestre && !atorAtivo)) {
            const st = useStore.getState();
            const nomeMover = atorAtivo ? atorAtivo.nomeFicha : meuNome;
            const fichaMover = atorAtivo ? atorAtivo.ficha : minhaFicha;
            const de = fichaMover?.posicoes?.[cenaRenderId] || (fichaMover?.posicao && (fichaMover.posicao.cenaId || 'default') === cenaRenderId ? fichaMover.posicao : null);
            const todas = { ...(st.personagens || {}), ...(meuNome && minhaFicha ? { [chaveDoNome(meuNome)]: minhaFicha } : {}) };
            const bloqueio = barreiraNoCaminho(todas, nomeMover, de, { x, y, z }, cenario, cenaRenderId);
            if (bloqueio) {
                const agora = Date.now();
                if (agora - avisoBarreiraEm.current > 3000) {
                    avisoBarreiraEm.current = agora;
                    st.adicionarAviso?.(`🧱 A barreira da Expansão ${bloqueio.exp.poder.nome} impede ${bloqueio.sentido === 'sair' ? 'a saída' : 'a entrada'}. Use o painel 🌀 Expansões no Mapa para tentar atravessar.`, 'alerta');
                }
                return false; // não moveu (o teclado do 3D usa isso para não desenhar o passo)
            }
        }
        // 🎭 Atuando como um NPC: o clique move a ficha DELE (só os campos de posição), não a do Mestre.
        if (atorAtivo) {
            // 👣 Os quadrados do turno dele também contam (core/movimentoNoTurno.js), como os de um jogador.
            const fichaNpc = useStore.getState().personagens?.[atorAtivo.nomeFicha];
            const deNpc = getPosicaoEntidade(fichaNpc, cenaRenderId);
            const contagem = { iniciativa: fichaNpc?.iniciativa, combate: { quadradosNoTurno: fichaNpc?.combate?.quadradosNoTurno } };
            const andou = deNpc && cenaRenderId === ((cenario && cenario.ativa) || 'default') ? registrarMovimento(contagem, deNpc, { x, y, z, cenaId: cenaRenderId }, cenario?.lista?.[cenaRenderId]?.escala || 1.5) : 0;
            salvarCamposPersonagem(atorAtivo.nomeFicha, { ...camposPosicaoNaCena(cenaRenderId, { x, y, z }), ...(andou > 0 ? { [CAMINHO_QUADRADOS_NO_TURNO]: contagem.combate.quadradosNoTurno } : {}) });
            return;
        }
        const oldPos = minhaFicha?.posicoes ? minhaFicha.posicoes[cenaRenderId] : (minhaFicha?.posicao?.cenaId === cenaRenderId ? minhaFicha.posicao : null);

        {
            const escalaDaCena = cenario?.lista?.[cenaRenderId]?.escala || 1.5;
            updateFicha((ficha) => {
                // 👣 Conta os quadrados percorridos no turno (core/movimentoNoTurno.js): só em combate e na mesma cena; teleporte tem teto por movimento.
                if (oldPos && cenaRenderId === ((cenario && cenario.ativa) || 'default')) registrarMovimento(ficha, { ...oldPos, cenaId: cenaRenderId }, { x, y, z, cenaId: cenaRenderId }, escalaDaCena);
                // Guarda na nova estrutura independente
                if (!ficha.posicoes) ficha.posicoes = {};
                ficha.posicoes[cenaRenderId] = { x, y, z, cenaId: cenaRenderId };
                
                // Mantém o antigo só para segurança de outras páginas
                if (!ficha.posicao) ficha.posicao = {};
                ficha.posicao.x = x;
                ficha.posicao.y = y;
                ficha.posicao.z = z;
                ficha.posicao.cenaId = cenaRenderId; 
            });
            salvarFichaSilencioso();
            processarEntradaNaZona(oldPos, x, y, z, meuNome);
        }
    }, [atorAtivo, cenaRenderId, altitudeInput, updateFicha, processarEntradaNaZona, meuNome, minhaFicha, cenario, isMestre]);

    // 📍 Mover o PRÓPRIO personagem pede confirmação: um clique na casa só marca o destino e o jogador
    // escolhe "Ir para lá" ou "Ficar" — assim clicar perto de outro token (ou sem querer) não teleporta
    // ninguém.
    const [movimentoPendente, setMovimentoPendente] = useState(null);
    const pedirMovimento = useCallback((x, y) => {
        // 📍 O Mestre escolhendo a casa de um efeito de ilusão: o clique vale como escolha, não como movimento.
        const escolha = useStore.getState().escolhendoCasa;
        if (escolha && isMestre) {
            useStore.getState().setEscolhendoCasa(null);
            posicionarEfeitoPorClique(escolha, x, y, cenaRenderId);
            return;
        }
        const fichaMov = atorAtivo ? atorAtivo.ficha : minhaFicha;
        const pos = fichaMov?.posicoes?.[cenaRenderId] || ((fichaMov?.posicao && (fichaMov.posicao.cenaId || 'default') === cenaRenderId) ? fichaMov.posicao : null);
        // Mesma casa e mesma altitude: nada a confirmar (mudar só a altitude Z continua valendo como movimento).
        if (pos && pos.x === x && pos.y === y && (pos.z || 0) === (parseInt(altitudeInput) || 0)) { setMovimentoPendente(null); return; }
        setMovimentoPendente({ x, y });
    }, [atorAtivo, minhaFicha, cenaRenderId, handleCellClick, altitudeInput, isMestre]);
    const confirmarMovimento = useCallback(() => {
        if (movimentoPendente) handleCellClick(movimentoPendente.x, movimentoPendente.y);
        setMovimentoPendente(null);
    }, [movimentoPendente, handleCellClick]);
    const cancelarMovimento = useCallback(() => setMovimentoPendente(null), []);
    // ⌨️ Passo pelo teclado do 3D (WASD/Espaço/Shift, core/teclado3D.js): é deliberado, uma casa por vez, então vai direto,
    // sem a barra "Ir para lá" (que existe para um clique sem querer não teleportar ninguém). Conta como movimento normal.
    // A própria ficha só vai para o servidor 500 ms depois do ÚLTIMO passo (debounce): andando sem parar, os outros só veriam
    // o fim. Então, andando, grava também no máximo 1 vez por segundo (só o que mudou: a posição). NPC grava direto a cada passo.
    // Devolve false quando o passo não foi aceito (o 3D já desenha o passo na hora e precisa saber para não desenhá-lo).
    const ultimaGravacaoDoTeclado = useRef(0);
    const moverPorTeclado = useCallback((x, y, z) => {
        if (!Number.isFinite(x) || !Number.isFinite(y)) return false;
        // O Mestre escolhendo a casa de uma ilusão: o teclado não mexe em ninguém.
        if (isMestre && useStore.getState().escolhendoCasa) return false;
        setMovimentoPendente(null);
        if (handleCellClick(x, y, Number.isFinite(z) ? z : 0) === false) return false;
        if (!atorAtivo) {
            const agora = Date.now();
            if (agora - ultimaGravacaoDoTeclado.current >= 1000) {
                ultimaGravacaoDoTeclado.current = agora;
                salvarFirebaseImediato().catch(() => {}); // se falhar, o salvamento normal (debounce) tenta de novo
            }
        }
        return true;
    }, [handleCellClick, isMestre, atorAtivo]);

    // 🚪 Tirar um token de JOGADOR do Mapa (só desta cena): o Mestre tira qualquer um; cada jogador
    // tira só o próprio (e volta clicando numa casa). 
    // Só conta se tem casa de verdade (a iniciativa pode criar posicoes[cena] só com cenaId, sem x/y).
    // Quem se move é o ator (NPC em que o Mestre atua) ou eu mesmo.
    const nomeMovimento = atorAtivo ? atorAtivo.nomeFicha : meuNome;
    const fichaMovimento = atorAtivo ? atorAtivo.ficha : minhaFicha;
    const posNaCena = fichaMovimento?.posicoes?.[cenaRenderId] || ((fichaMovimento?.posicao && (fichaMovimento.posicao.cenaId || 'default') === cenaRenderId) ? fichaMovimento.posicao : null);
    const estouNoMapa = !!(posNaCena && posNaCena.x !== undefined);
    // O campo Z volta para a altura salva de quem se move (eu, ou o NPC em que o Mestre atua) só quando ELA, a cena ou quem
    // se move mudam: antes dependia da ficha inteira, e qualquer mudança na ficha (vida, iniciativa, a própria sincronização)
    // apagava o Z que o jogador tinha acabado de digitar, e ele se movia a 0 m.
    const altitudeSalva = posNaCena?.z || 0;
    useEffect(() => {
        setAltitudeInput(altitudeSalva);
    }, [altitudeSalva, cenaRenderId, nomeMovimento]);
    // 🕊️ Subir/descer sem sair da casa: o campo Z pede outra altura e o botão "Voar aqui" pede a confirmação na própria casa
    // (no 3D o próprio token cobre a casa, e clicar nele abre o resumo em vez de mover).
    // Memorizado pelos números (posNaCena é um objeto novo a cada leitura da ficha): senão o contexto inteiro mudaria a cada render.
    const vooAqui = useMemo(
        () => vooNaMesmaCasa(posNaCena, altitudeInput),
        [posNaCena?.x, posNaCena?.y, posNaCena?.z, altitudeInput] // eslint-disable-line react-hooks/exhaustive-deps
    );
    const voarAqui = useCallback(() => {
        if (vooAqui) setMovimentoPendente({ x: vooAqui.x, y: vooAqui.y });
    }, [vooAqui]);
    const removerTokenDoMapa = useCallback((nome) => {
        if (!nome) return;
        const ehMeu = nome === meuNome;
        if (!ehMeu && !isMestre) return;
        if (!window.confirm(ehMeu ? 'Retirar o seu personagem do Mapa? Para voltar, clique numa casa.' : `Remover ${nome} do Mapa?`)) return;
        const campos = { [`posicoes/${cenaRenderId}`]: null };
        if (ehMeu) {
            updateFicha((ficha) => {
                if (ficha.posicoes) delete ficha.posicoes[cenaRenderId];
                if (ficha.posicao && (ficha.posicao.cenaId || 'default') === cenaRenderId) delete ficha.posicao;
            });
            salvarFichaSilencioso();
        }
        const ficha = ehMeu ? minhaFicha : (jogadores[nome] || personagens[nome]);
        if (ficha?.posicao && (ficha.posicao.cenaId || 'default') === cenaRenderId) campos.posicao = null;
        salvarCamposPersonagem(nome, campos);
        setMovimentoPendente(null);
        const atual = useStore.getState().entidadeInspecionada;
        if (atual && atual.tipo === 'jogador' && atual.id === nome) setEntidadeInspecionada(null);
    }, [isMestre, meuNome, cenaRenderId, minhaFicha, jogadores, personagens, updateFicha, setEntidadeInspecionada]);
    // Trocar de cena (ou de alvo do Mestre) invalida o destino marcado.
    useEffect(() => { setMovimentoPendente(null); }, [cenaRenderId, alvoSelecionado]);

    const alterarZoom = useCallback((direcao) => {
        setTamanhoCelula(prev => {
            let novo = prev + (direcao > 0 ? 5 : -5);
            if (novo < 15) novo = 15;
            if (novo > 80) novo = 80;
            return novo;
        });
    }, []);

    const setMinhaIniciativa = useCallback(() => {
        const val = parseInt(iniciativaInput) || 0;
        updateFicha((ficha) => {
            ficha.iniciativa = val;
            if (!ficha.posicoes) ficha.posicoes = {};
            ficha.posicoes[cenaRenderId] = { ...ficha.posicoes[cenaRenderId], cenaId: cenaRenderId }; 
        });
        salvarFichaSilencioso();
        setFeedIndexTurnoAtual(feedTotal); 
    }, [iniciativaInput, cenaRenderId, updateFicha, feedTotal]);

    // 🎲 Rola a Iniciativa: 1d20 + SÓ os bônus de efeitos INICIATIVA (atributo, Proficiência e outros bônus não entram). Mínimo 1,
    // porque iniciativa 0 significa "fora de combate". Grava como a Iniciativa digitada e avisa no feed.
    const rolarMinhaIniciativa = useCallback(() => {
        const bonus = Math.floor(somarBonusBase(minhaFicha, 'iniciativa', { ...montarContextoDeCombate(minhaFicha), emCombate: true }));
        const dado = Math.floor(Math.random() * 20) + 1;
        const total = Math.max(1, dado + bonus);
        updateFicha((ficha) => {
            ficha.iniciativa = total;
            if (!ficha.posicoes) ficha.posicoes = {};
            ficha.posicoes[cenaRenderId] = { ...ficha.posicoes[cenaRenderId], cenaId: cenaRenderId };
        });
        setIniciativaInput(total);
        salvarFichaSilencioso();
        setFeedIndexTurnoAtual(feedTotal);
        enviarParaFeed({ tipo: 'sistema', nome: meuNome, texto: `🎲 ${meuNome} rolou Iniciativa: d20 (${dado})${bonus ? ` ${bonus > 0 ? '+' : '-'} ${Math.abs(bonus)}` : ''} = ${total}` });
    }, [minhaFicha, meuNome, cenaRenderId, updateFicha, feedTotal]);

    // 🎲 Mestre/Co-Mestre: rola de uma vez a iniciativa (1d20 + bônus) dos NPCs da cena que ainda estão fora da ordem de turno.
    // Só grava o campo `iniciativa` de cada um (salvarCamposPersonagem); a vez de quem está jogando não pula (cenario.vezAtualChave).
    const rolarIniciativaDosNpcs = useCallback(() => {
        if (!isMestre) return 0;
        const lista = npcsSemIniciativaNaCena(useStore.getState().personagens, cenaRenderId);
        if (lista.length === 0) { enviarParaFeed({ tipo: 'sistema', nome: 'SISTEMA', texto: '🎲 Nenhum NPC da cena está sem iniciativa.' }); return 0; }
        // 👻 Os ocultos rolam também, mas o nome deles nunca vai para o Feed (os jogadores leriam).
        const ocultos = useStore.getState().cenario?.tokensOcultos || [];
        const textos = [];
        let escondidos = 0;
        lista.forEach(([nome, ficha]) => {
            const r = rolarIniciativaDaFicha(ficha);
            salvarCamposPersonagem(nome, { iniciativa: r.total });
            if (Array.isArray(ocultos) && ocultos.includes(nome)) escondidos += 1; else textos.push(textoDaRolagem(nome, r));
        });
        if (textos.length > 0) enviarParaFeed({ tipo: 'sistema', nome: 'SISTEMA', texto: `🎲 Iniciativa dos NPCs: ${textos.join(' · ')}` });
        if (escondidos > 0) useStore.getState().adicionarAviso?.(`🎲 ${escondidos} NPC(s) oculto(s) também rolaram (fora do Feed).`, 'info');
        return lista.length;
    }, [isMestre, cenaRenderId]);

    // 🔥 Trava contra duplo-clique: "Passar Turno" agora aplica ações/fadiga/regeneração de forma
    // SÍNCRONA aqui dentro (ver comentário mais abaixo), não mais só reativamente num efeito
    // protegido por uma transição de índice já observada — sem essa trava, dois cliques rápidos no
    // botão antes do `cenario.turnoAtualIndex` fechar o round-trip com o Firebase calculariam o
    // MESMO nextIndex/nextPlayer duas vezes e aplicariam a conta de início de turno em dobro no
    // mesmo personagem. Libera de novo assim que a escrita do Cenário for confirmada.
    const avancandoTurnoRef = useRef(false);

    // 💖 Aplica o INÍCIO DE TURNO de `nextPlayer` (item da ordem): Ações, Fadiga, Regeneração, estados, custos, gatilhos turnoInicio e Adaptação.
    // Usado por avancarTurno (próximo da vez) e por iniciarCombate (o primeiro da ordem). `exigirCombateAtivo`: a Adaptação só mede com combate ativo na cena.
    const iniciarTurnoDe = useCallback((nextPlayer, storeState, exigirCombateAtivo) => {
        // `inicioDeCombate`: o primeiro turno (iniciarCombate) reinicia a telemetria do Zenkai.
        const estadoAdaptacao = exigirCombateAtivo ? { ...storeState, cenaIdCombate: cenaRenderId } : { ...storeState, inicioDeCombate: true };
        if (nextPlayer.nome === storeState.meuNome) {
            // Sou eu mesmo quem começa o turno: aplica local (fonte de verdade imediata, sem
            // esperar o Firebase) e deixa o debounce de sempre sincronizar.
            let textoEstados = '';
            let textoCura = '';
            let textosCustos = [];
            let textosGatilhosTurno = [];
            let textoAdaptacao = '';
            // 🧬 Oponente mais forte da cena (só medido com a Adaptação ligada), calculado fora do produtor Immer.
            const contextoAdaptacao = montarContextoAdaptacao(storeState.minhaFicha, nextPlayer.nome, ordemIniciativa, estadoAdaptacao);
            updateFicha(f => { const r = aplicarInicioDeTurno(f, nextPlayer.nome, contextoAdaptacao); textoEstados = r.estados; textoCura = r.cura; textosCustos = r.custos; textosGatilhosTurno = r.gatilhos.textos; textoAdaptacao = r.adaptacao; });
            salvarFichaSilencioso();
            if (textoAdaptacao) enviarParaFeed({ tipo: 'sistema', nome: 'SISTEMA', texto: `🧬 ${nextPlayer.nome}: ${textoAdaptacao}` });
            if (textoEstados) enviarParaFeed({ tipo: 'sistema', nome: 'SISTEMA', texto: `🩸 ${nextPlayer.nome} sofre dos estados negativos: ${textoEstados}` });
            if (textoCura) enviarParaFeed({ tipo: 'sistema', nome: 'SISTEMA', texto: `✨ ${nextPlayer.nome} se cura (passivo): ${textoCura}` });
            textosCustos.forEach(t => enviarParaFeed({ tipo: 'sistema', nome: 'SISTEMA', texto: `🔋 ${t}` }));
            if (textosGatilhosTurno.length > 0) enviarParaFeed({ tipo: 'sistema', nome: 'SISTEMA', texto: `🔔 ${nextPlayer.nome}: ${textosGatilhosTurno.join(' · ')}` });
        } else {
            // Outro jogador começa o turno: nunca posso mutar a ficha dele localmente
            // (`updateFicha` só mexe na MINHA), então calculo em cima da cópia mais recente que
            // este cliente já tem (`personagens`, espelho completo sincronizado via Firebase) e
            // escrevo só os campos que mudaram direto no nó dele.
            //
            // ⚠️ Mesma limitação já aceita em aplicarDanoDireto/aplicarFadigaDireta acima: sem
            // transação, se o `personagens[nome]` espelhado neste cliente ainda estiver um pouco
            // atrasado em relação ao Firebase (ex: o próprio dono levou um dano que ainda não
            // chegou aqui), este write pode sobrescrever esse valor mais novo com uma conta feita
            // em cima do estado antigo. Aceitável pro uso real (só os campos regeneráveis são
            // escritos, nunca a ficha inteira, e o próximo save do dono corrige o resto), mas
            // documentado aqui porque, diferente de aplicarDanoDireto (1 clique manual do Mestre),
            // este caminho dispara automaticamente a CADA avanço de turno.
            const fichaAlvo = storeState.personagens?.[nextPlayer.nome];
            if (fichaAlvo) {
                const rascunho = JSON.parse(JSON.stringify(fichaAlvo));
                const fotoAntes = fotoDosPoderes(rascunho);
                const contextoAdaptacao = montarContextoAdaptacao(rascunho, nextPlayer.nome, ordemIniciativa, estadoAdaptacao);
                const { estados: textoEstados, cura: textoCura, custos: textosCustos, gatilhos: gatilhosTurno, adaptacao: textoAdaptacao } = aplicarInicioDeTurno(rascunho, nextPlayer.nome, contextoAdaptacao);
                // Poderes: só os campos tocados, com o índice achado pelo id na ficha mais fresca (nunca o array inteiro).
                const frescos = useStore.getState().personagens?.[nextPlayer.nome]?.poderes || fichaAlvo.poderes;
                salvarCamposPersonagem(nextPlayer.nome, { ...(fichaAlvo.anulacoes && !rascunho.anulacoes ? { anulacoes: null } : {}), ...camposDeInicioDeTurno(rascunho, camposDePoderesAlterados(fotoAntes, fotoDosPoderes(rascunho), frescos), JSON.stringify(rascunho.escudos) !== JSON.stringify(fichaAlvo.escudos)), ...camposDeGatilhosAlterados(fichaAlvo, rascunho), ...camposParaGravar(rascunho, gatilhosTurno.caminhos), ...camposDeTecnicasAlteradas(fichaAlvo.ataquesElementais, rascunho.ataquesElementais, useStore.getState().personagens?.[nextPlayer.nome]?.ataquesElementais || fichaAlvo.ataquesElementais) });
                if (textoAdaptacao) enviarParaFeed({ tipo: 'sistema', nome: 'SISTEMA', texto: `🧬 ${nextPlayer.nome}: ${textoAdaptacao}` });
                if (gatilhosTurno.textos.length > 0) enviarParaFeed({ tipo: 'sistema', nome: 'SISTEMA', texto: `🔔 ${nextPlayer.nome}: ${gatilhosTurno.textos.join(' · ')}` });
                textosCustos.forEach(t => enviarParaFeed({ tipo: 'sistema', nome: 'SISTEMA', texto: `🔋 ${t}` }));
                if (textoEstados) enviarParaFeed({ tipo: 'sistema', nome: 'SISTEMA', texto: `🩸 ${nextPlayer.nome} sofre dos estados negativos: ${textoEstados}` });
                if (textoCura) enviarParaFeed({ tipo: 'sistema', nome: 'SISTEMA', texto: `✨ ${nextPlayer.nome} se cura (passivo): ${textoCura}` });
            }
        }
        // 🌩️ Auras de outros que alcançam quem começa o turno (core/auraTurno.js). Um erro aqui nunca impede o turno.
        try { aplicarAurasNoTurno(nextPlayer.nome, cenaRenderId); } catch (e) { console.error('Aura por turno falhou', e); }
    }, [ordemIniciativa, isMestre, updateFicha, cenaRenderId]);

    const avancarTurno = useCallback(() => {
        if (ordemIniciativa.length === 0 || avancandoTurnoRef.current) return;
        // ⚔️ Sem combate iniciado (fase de preparação) nada de turnos, Adaptação nem gatilhos de turno: o Mestre/Co-Mestre precisa iniciar o combate.
        if (!combateAtivoNoCenario(useStore.getState().cenario, cenaRenderId)) {
            enviarParaFeed({ tipo: 'sistema', nome: 'SISTEMA', texto: '⚠️ Inicie o combate primeiro' });
            return;
        }
        avancandoTurnoRef.current = true;
        const storeStateAntes = useStore.getState();

        // Parte de quem está na vez DE VERDADE (pela chave gravada), não só do índice: alguém pode ter entrado/saído da ordem.
        const indiceAgora = turnoAtualIndex;
        let nextIndex = indiceAgora + 1;
        if (nextIndex >= ordemIniciativa.length) nextIndex = 0;
        // 🚪 Quem estava na vez SAIU da ordem (Sair, token removido): o herdeiro (indiceAgora) começa o turno AGORA, em vez de ser pulado.
        // A rodada sobe se o herdeiro vinha antes de quem saiu na ordem gravada (deu a volta).
        const cenAntes = storeStateAntes.cenario || {};
        const chaveSaiu = cenAntes.vezAtualChave;
        const ordemGravada = Array.isArray(cenAntes.vezAtualOrdem) ? cenAntes.vezAtualOrdem : [];
        const vezSaiu = !!chaveSaiu && Math.floor(Number(cenAntes.vezAtualIndice)) === (cenAntes.turnoAtualIndex || 0)
            && ordemGravada.includes(chaveSaiu) && !ordemIniciativa.some(e => chaveEntidadeTurno(e) === chaveSaiu);
        let deuAVolta = nextIndex === 0;
        if (vezSaiu) {
            nextIndex = indiceAgora;
            const posHerdeiro = ordemGravada.indexOf(chaveEntidadeTurno(ordemIniciativa[indiceAgora]));
            deuAVolta = posHerdeiro !== -1 && posHerdeiro < ordemGravada.indexOf(chaveSaiu);
        }

        const nextPlayer = ordemIniciativa[nextIndex];

        // 🔔 Gatilhos `turnoFim` de quem ACABA o turno (core/gatilhos.js): na ficha dele (a minha, ou a de outro jogador por caminhos).
        // Quem saiu da ordem não "acaba" o turno aqui (o herdeiro ainda nem começou).
        const quemAcaba = vezSaiu ? null : ordemIniciativa[indiceAgora % ordemIniciativa.length];
        if (quemAcaba && quemAcaba.nome) {
            // Um gatilho NUNCA pode impedir a passagem de turno: qualquer erro é só registrado.
            let fim = { textos: [] };
            try { fim = dispararEventoEmPersonagem(quemAcaba.nome, { tipo: 'turnoFim' }); } catch (e) { console.error('Gatilho turnoFim falhou', e); }
            if (fim.textos.length > 0) enviarParaFeed({ tipo: 'sistema', nome: 'SISTEMA', texto: `🔔 ${quemAcaba.nome}: ${fim.textos.join(' · ')}` });
        }

        // ⏳ Duração dos estados (core/duracaoEstados.js): conta no FIM do turno do portador (depois dos gatilhos turnoFim), então um estado
        // aplicado fora do turno dele ainda age no turno seguinte inteiro; ao chegar a 0 sai por completo. Um erro aqui nunca impede a passagem de turno.
        if (quemAcaba && quemAcaba.nome) {
            try {
                const terminaram = encerrarDuracaoDeEstados(quemAcaba, useStore.getState(), { updateFicha });
                if (terminaram.length > 0) enviarParaFeed({ tipo: 'sistema', nome: 'SISTEMA', texto: `⏳ ${quemAcaba.nome}: ${terminaram.join(' · ')}` });
            } catch (e) { console.error('Duração dos estados falhou', e); }
        }

        setFeedIndexTurnoAtual(feedTotal);
        setJogadorHistory(null);

        // 👻 Oculto: o Feed (que todos leem) não diz o nome.
        enviarParaFeed({ tipo: 'sistema', nome: 'SISTEMA', texto: `🔄 É a vez de ${nomeNoAnuncioDaVez(nextPlayer.nome, storeStateAntes.cenario)} agir!` });

        const storeState = useStore.getState();
        // 🔁 A rodada sobe quando o índice do turno dá a volta (do último para o primeiro).
        // 🗡️ Quem começa o turno passa a contar como "já agiu" (condição alvo_nao_agiu), no mesmo write do turno.
        const novoCenario = marcarQueAgiu(avancarRodadaSeVoltou(storeState.cenario || {}, cenaRenderId, deuAVolta ? 0 : -1, deuAVolta ? 0 : 1, ordemIniciativa.length), cenaRenderId, nextPlayer.nome);
        novoCenario.turnoAtualIndex = nextIndex;
        Object.assign(novoCenario, camposDaVez(ordemIniciativa, nextIndex));
        const rodadaNova = getRodada(novoCenario, cenaRenderId);
        if (rodadaNova > getRodada(storeState.cenario, cenaRenderId)) enviarParaFeed({ tipo: 'sistema', nome: 'SISTEMA', texto: `🔁 RODADA ${rodadaNova}` });

        if (novoCenario.zonas && novoCenario.zonas.length > 0) {
            novoCenario.zonas = novoCenario.zonas.filter(z => {
                if (z.conjurador === nextPlayer.nome) {
                    z.duracao -= 1;
                    // Idempotência: a zona só castiga uma vez por rodada+turno (dois cliques / dois clientes não aplicam duas vezes).
                    // ⚠️ Limitação residual: a marca `ultimoTick` é lida do store local; dois clientes que passam o turno ANTES de o cenário do outro
                    // chegar ainda podem aplicar duas vezes. Restringir ao Mestre perderia o dano quando um jogador passa o turno com o Mestre online;
                    // o fechamento definitivo exige reivindicar o tick por transação no Firebase (não feito aqui).
                    const chaveTick = `${rodadaNova}:${nextIndex}`;
                    const zonaNoStore = ((storeState.cenario && storeState.cenario.zonas) || []).find(zz => zz.id === z.id);
                    const jaAplicada = z.id !== undefined && zonaNoStore && zonaNoStore.ultimoTick === chaveTick;
                    if (z.duracao > 0 && z.danoOriginal && !jaAplicada) { z.ultimoTick = chaveTick; dispararEfeitoDaZona(z); }
                    return z.duracao > 0;
                }
                return true;
            });
        }

        Promise.resolve(salvarCenarioCompleto(novoCenario)).finally(() => { avancandoTurnoRef.current = false; });

        // 💖 Início de turno (reset de Ações + Fadiga dinâmica + Regeneração automática) do
        // personagem cujo turno está começando — aplicado AQUI, direto por quem clicou "Passar
        // Turno" (Mestre ou outro jogador), em vez de depender de um efeito que só roda no
        // navegador do PRÓPRIO dono daquela ficha. Antes, a Regeneração de um jogador real só
        // acontecia se a aba DELE estivesse aberta bem no instante em que o turno dele chegasse —
        // se não estivesse, aquele round de Regeneração simplesmente nunca acontecia, mesmo com os
        // turnos continuando a passar normalmente pra todo mundo (bug relatado: "os Rounds passam,
        // mas a Vida e Energias não recuperam"). Ver aplicarInicioDeTurno/camposDeInicioDeTurno
        // acima e salvarCamposPersonagem em firebase-sync.js.
        iniciarTurnoDe(nextPlayer, storeState, true);
    }, [ordemIniciativa, turnoAtualIndex, cenario, cenaRenderId, feedTotal, dispararEfeitoDaZona, isMestre, updateFicha, iniciarTurnoDe]);

    const sairDoCombate = useCallback(() => {
        updateFicha(ficha => { ficha.iniciativa = 0; zerarDanoDaLuta(ficha); });
        setIniciativaInput(0);
        salvarFichaSilencioso();
        setJogadorHistory(null);
    }, [updateFicha]);

    // 💖 Descansar: mesma ação do botão "Descansar" da Ficha (cura tudo + zera Fadiga; a Adaptação
    // vira Poder permanente no fimDeLuta), só que direto do Mapa — pra o jogador não precisar voltar pra Ficha só pra
    // encerrar o desgaste acumulado de uma luta antes da próxima. Só mexe na PRÓPRIA ficha (mesma
    // limitação de toda mutação no Mapa: cada cliente só grava a si mesmo no Firebase).
    const descansar = useCallback(() => {
        if (!window.confirm('Recuperar toda a Vida/Energias e zerar a Fadiga acumulada? (A Adaptação acumulada vira Poder permanente.)')) return;
        updateFicha(f => { descansarCompleto(f); });
        salvarFichaSilencioso();
        // 🔔 Descansar também encerra a luta: contadores 'cena' zeram e gatilhos fimDeLuta disparam.
        const fimDescanso = dispararEventoMeu({ tipo: 'fimDeLuta' }, { nome: meuNome });
        if (fimDescanso.textos.length > 0) enviarParaFeed({ tipo: 'sistema', nome: 'SISTEMA', texto: `🔔 ${meuNome}: ${fimDescanso.textos.join(' · ')}` });
        if ((fimDescanso.partes || []).length > 0) enviarParaFeed({ tipo: 'sistema', nome: 'SISTEMA', texto: `🔔 ${meuNome}: ${fimDescanso.partes.join(' · ')}` }); // uma parte por fonte (Adaptação/Zenkai/Derivados)
        enviarParaFeed({ tipo: 'sistema', nome: 'SISTEMA', texto: `💖 ${meuNome} descansou e recuperou as forças!` });
    }, [updateFicha, meuNome]);

    // Dano Rápido do Mestre: o cálculo e a gravação vivem em services/danoRapidoMesa.js.
    const aplicarDanoRapido = useCallback((...args) => {
        if (!isMestre) return;
        aplicarDanoRapidoNaMesa({ meuNome, minhaFicha, updateFicha }, ...args);
    }, [isMestre, meuNome, updateFicha, minhaFicha]);

    // 💥 Arremesso manual: leva o token, quebra o que foi atravessado e aplica o Dano de impacto (services/arremesso.js).
    const arremessarPersonagem = useCallback((nome, resultado, pct, detalhes) => {
        if (!isMestre) return false;
        const ficha = nome === meuNome ? minhaFicha : jogadores[nome];
        return arremessarNaMesa({ nome, ficha, resultado, pct, cenaId: cenaRenderId, detalhes });
    }, [isMestre, meuNome, minhaFicha, jogadores, cenaRenderId]);

    // ⚔️ INICIAR O COMBATE da cena que está na tela (só Mestre/Co-Mestre). Precisa de ≥ 1 na ordem de iniciativa. Rodada 1; dispara o gatilho
    // `inicioDeLuta` em todo jogador/NPC com ficha da ordem; o primeiro da ordem começa o turno (mesmo início de turno de avancarTurno).
    // A duração das Zonas do primeiro NÃO desce aqui (só nos turnos seguintes). Devolve true se iniciou.
    // Mutex próprio: dois cliques seguidos chegam antes de o cenário voltar do Firebase (combateAtivo ainda falso) e iniciariam duas vezes.
    // Liberado quando a gravação do cenário termina (ou em qualquer saída antecipada/erro).
    const iniciandoCombateRef = useRef(false);
    const iniciarCombate = useCallback(() => {
        if (!isMestre || iniciandoCombateRef.current) return false;
        const storeState = useStore.getState();
        if (combateAtivoNoCenario(storeState.cenario, cenaRenderId)) return false;
        if (ordemIniciativa.length === 0) {
            enviarParaFeed({ tipo: 'sistema', nome: 'SISTEMA', texto: '⚠️ Ninguém está na ordem de iniciativa: não dá para iniciar o combate.' });
            return false;
        }
        iniciandoCombateRef.current = true;
        try {
        avancandoTurnoRef.current = false;
        const novoCenario = marcarQueAgiu(iniciarCombateNoCenario(storeState.cenario || {}, cenaRenderId, Date.now()), cenaRenderId, ordemIniciativa[0].nome);
        Object.assign(novoCenario, camposDaVez(ordemIniciativa, 0));
        Promise.resolve(salvarCenarioCompleto(novoCenario)).finally(() => { iniciandoCombateRef.current = false; });
        setJogadorHistory(null);
        setFeedIndexTurnoAtual(feedTotal);
        enviarParaFeed({ tipo: 'sistema', nome: 'SISTEMA', texto: '⚔️ COMBATE INICIADO — Rodada 1' });
        // 🔔 inicioDeLuta: um erro de gatilho nunca impede o combate de começar. Roda ANTES do início do turno do primeiro (o gatilho de
        // "início do combate" vem antes da regeneração/custos do turno). Limitação conhecida: se o primeiro é OUTRO jogador, os dois passos
        // gravam na mesma ficha a partir do espelho local, que pode ainda não ter o primeiro write (mesma limitação do avancarTurno).
        // 📸 Foto dos ganhos permanentes ANTES do combate (e antes dos gatilhos de início): a recusa do Mestre ao encerrar volta a ela (core/aprovacaoPermanente.js).
        // Quem entra na ordem depois do início não tem foto (nesse caso só a Adaptação é recusável).
        ordemIniciativa.filter(j => j.nome).forEach((j) => {
            try {
                // 💥 Zenkai: a telemetria do combate nasce zerada em quem tem Zenkai ligado.
                if (j.nome === storeState.meuNome) { updateFicha((f) => { fotografarGanhos(f); iniciarZenkai(f); }); salvarFichaSilencioso(); }
                else if (storeState.personagens?.[j.nome]) salvarCamposPersonagem(j.nome, { [CAMINHO_FOTO_GANHOS]: lerGanhosPermanentes(storeState.personagens[j.nome]), ...(zenkaiLigado(storeState.personagens[j.nome]) ? { [CAMINHOS_ZENKAI[0]]: novaTelemetriaZenkai() } : {}) });
            } catch (e) { console.error('Foto dos ganhos permanentes falhou', e); }
        });
        ordemIniciativa.filter(j => j.nome).forEach((j) => {
            try {
                const r = dispararEventoEmPersonagem(j.nome, { tipo: 'inicioDeLuta' });
                if (r.textos.length > 0) enviarParaFeed({ tipo: 'sistema', nome: 'SISTEMA', texto: `🔔 ${j.nome}: ${r.textos.join(' · ')}` });
            } catch (e) { console.error('Gatilho inicioDeLuta falhou', e); }
        });
        const primeiro = ordemIniciativa[0];
        enviarParaFeed({ tipo: 'sistema', nome: 'SISTEMA', texto: `🔄 É a vez de ${nomeNoAnuncioDaVez(primeiro.nome, useStore.getState().cenario)} agir!` });
        try { iniciarTurnoDe(primeiro, useStore.getState(), false); } catch (e) { console.error('Início do turno do primeiro falhou', e); }
        return true;
        } catch (e) {
            iniciandoCombateRef.current = false;
            console.error('Iniciar combate falhou', e);
            return false;
        }
    }, [isMestre, cenaRenderId, ordemIniciativa, feedTotal, iniciarTurnoDe, updateFicha]);

    // 🛡️ LADOS / EQUIPES (core/lados.js). Só Mestre/Co-Mestre escrevem. `entidade` = item { id, nome } (ordem, foraDaOrdem, token) —
    // a ficha é buscada FRESCA no store. Jogador: eu = updateFicha + debounce; outro jogador = salvarCamposPersonagem (combate/equipe, combate/ladoOculto);
    // Equipes/relações vão em cenario.equipes / cenario.relacoes (salvarCenarioCompleto).
    const equipes = useMemo(() => getEquipes(cenario), [cenario]);
    const relacoes = useMemo(() => getRelacoes(cenario), [cenario]);

    const lerEntidadeFresca = useCallback((entidade) => {
        if (!entidade) return null;
        const st = useStore.getState();
        const nome = entidade.id || entidade.nome;
        const f = nome === st.meuNome ? st.minhaFicha : (st.personagens || {})[nome];
        return f ? { dados: f, combatente: comoCombatente(f), nome } : null;
    }, []);

    const gravarNaEntidade = useCallback((entidade, alvo, patchFicha) => {
        const st = useStore.getState();
        if (alvo.nome === st.meuNome) {
            updateFicha((f) => { if (!f.combate) f.combate = {}; Object.keys(patchFicha).forEach((k) => { f.combate[k.replace('combate/', '')] = patchFicha[k]; }); });
            salvarFichaSilencioso();
        } else {
            salvarCamposPersonagem(alvo.nome, patchFicha);
        }
    }, [updateFicha]);

    const definirEquipeDe = useCallback((entidade, equipeId) => {
        if (!isMestre) return false;
        const alvo = lerEntidadeFresca(entidade);
        if (!alvo) return false;
        const mov = moverParaEquipe(useStore.getState().cenario, alvo.combatente, equipeId);
        if (!mov || !mov.mudou) return false;
        gravarNaEntidade(entidade, alvo, mov.patch);
        if (mov.anunciar) enviarParaFeed({ tipo: 'sistema', nome: 'SISTEMA', texto: textoMudancaDeLado(useStore.getState().cenario, alvo.nome, mov.de, mov.para) });
        return true;
    }, [isMestre, lerEntidadeFresca, gravarNaEntidade]);

    // Revela/oculta o lado. Ocultar não anuncia; REVELAR anuncia no Feed qual é o lado. Devolve o novo valor de ladoOculto (ou null se nada foi feito).
    const alternarLadoOculto = useCallback((entidade) => {
        if (!isMestre) return null;
        const alvo = lerEntidadeFresca(entidade);
        if (!alvo) return null;
        const novoOculto = !ladoEstaOculto(alvo.combatente);
        const patch = patchLadoOculto(novoOculto);
        gravarNaEntidade(entidade, alvo, patch);
        if (!novoOculto) {
            // O combatente em mãos ainda é o antigo (oculto): o rótulo é montado direto da equipe real.
            const cen = useStore.getState().cenario;
            const eq = getEquipes(cen).find(e => e.id === equipeDe(alvo.combatente, cen));
            enviarParaFeed({ tipo: 'sistema', nome: 'SISTEMA', texto: `👁️ O lado de ${alvo.nome} foi revelado: ${eq ? `${eq.icone || ''} ${eq.nome}`.trim() : equipeDe(alvo.combatente, cen)}` });
        }
        return novoOculto;
    }, [isMestre, lerEntidadeFresca, gravarNaEntidade]);

    // Salva a lista de equipes (saneada; vazia = volta ao padrão virtual) e poda relações de equipes que sumiram. Devolve a lista salva.
    const salvarEquipes = useCallback((lista) => {
        if (!isMestre) return null;
        const limpa = sanitizarEquipes(lista);
        const novoCenario = JSON.parse(JSON.stringify(useStore.getState().cenario || {}));
        if (limpa.length === 0) { delete novoCenario.equipes; delete novoCenario.relacoes; }
        else {
            novoCenario.equipes = limpa;
            const rel = sanitizarRelacoes(novoCenario.relacoes, limpa);
            if (Object.keys(rel).length > 0) novoCenario.relacoes = rel; else delete novoCenario.relacoes;
        }
        salvarCenarioCompleto(novoCenario);
        return limpa;
    }, [isMestre]);

    // Salva o mapa de relações { "idA|idB": 'aliada'|'neutra'|'hostil' } (só pares de equipes existentes). Devolve o mapa salvo.
    const salvarRelacoes = useCallback((mapa) => {
        if (!isMestre) return null;
        const novoCenario = JSON.parse(JSON.stringify(useStore.getState().cenario || {}));
        const limpa = sanitizarRelacoes(mapa, getEquipes(novoCenario));
        if (Object.keys(limpa).length > 0) novoCenario.relacoes = limpa; else delete novoCenario.relacoes;
        salvarCenarioCompleto(novoCenario);
        return limpa;
    }, [isMestre]);

    // 🧬 RAÇAS DA MESA (core/racas.js): catálogo em cenario.racas (só Mestre/Co-Mestre gravam, via salvarCenarioCompleto).
    const racas = useMemo(() => getRacas(cenario), [cenario]);

    // Gravação das Raças: única cópia da regra em services/racasMesa.js (também usada pelo catálogo da aba Mestre, sem depender do Mapa).
    const salvarRacas = useCallback((lista) => salvarRacasDaMesa(lista), []);
    const definirRacaDoPersonagem = useCallback((entidade, racaId) => definirRacaDoPersonagemDireto(entidade, racaId), []);

    // 🔔 Fim do combate de UMA cena (usado por encerrarCombate e pela troca de cena ativa): termina a
    // Imunidade total e dispara fimDeLuta (core/gatilhos.js) em quem estava na cena. "Quem estava na
    // cena" = mesma regra da ordemIniciativa aplicada à cena `cenaId`: jogadores com iniciativa > 0 e
    // posição nessa cena (posicoes[cenaId] ou posicao legada).
    // Escrita em outros personagens só pelos helpers do Mestre (salvarCamposPersonagem / dispararEventoEmPersonagem).
    // `decisoes` ({ nome: 'liberar'|'recusar' }, vindo do diálogo de aprovação) vale quando a opção do Mestre está LIGADA: cada fimDeLuta recebe
    // ctx.permanente (quem não está no mapa = 'liberar'). Sem `decisoes` (opção desligada) o fimDeLuta converte a Adaptação sozinho, como sempre.
    const nomesDaCena = useCallback((cenaId) => Object.keys(jogadores || {}).filter((n) => {
        const f = jogadores[n];
        if (!f || !(f.iniciativa > 0)) return false;
        return !!(f.posicoes && f.posicoes[cenaId]) || !!(f.posicao && (f.posicao.cenaId || 'default') === cenaId);
    }), [jogadores]);

    // ✅ Pendências de ganho permanente (Adaptação + derivados) de quem está em `nomes`. [] com a opção desligada. Os derivados incluem o que os gatilhos
    // de fimDeLuta (ex.: Verg) ainda vão ganhar: simula-se o fimDeLuta numa cópia (modo 'adiar', sem escolhas ao dono) e mede-se contra a foto.
    const coletarPendenciasPermanentes = useCallback((nomes, cenaId) => {
        const st = useStore.getState();
        if (!aprovarGanhosPermanentesLigado(st.cenario)) return [];
        const itens = [];
        (nomes || []).forEach((nome) => {
            const ficha = nome === st.meuNome ? st.minhaFicha : st.personagens?.[nome];
            if (!ficha) return;
            let pendencias;
            try {
                const copia = JSON.parse(JSON.stringify(ficha));
                dispararEventoNaFicha(copia, { tipo: 'fimDeLuta' }, { cenaId, nome, permanente: 'adiar' });
                pendencias = calcularPendencias(copia);
            } catch (e) { pendencias = calcularPendencias(ficha); }
            if (pendencias.temPendencia) itens.push({ nome, pendencias });
        });
        return itens;
    }, []);

    // `ajustes` ({ nome: pct }, do diálogo): valor FINAL do Zenkai que o Mestre digitou para cada personagem (só vale com 'liberar').
    const encerrarCombateDaCena = useCallback((cenaId, nomesFornecidos, decisoes, ajustes) => {
        const storeState = useStore.getState();
        const nomes = nomesFornecidos || nomesDaCena(cenaId);
        // Cada cena conta como um combate: a Imunidade total (core/gatilhosAplicar.js) termina com ele, em mim e nos jogadores que a têm.
        nomes.forEach((n) => { if (n !== meuNome && storeState.personagens?.[n]?.combate?.imunidadeTotal) salvarCamposPersonagem(n, { 'combate/imunidadeTotal': null }); });
        if (nomes.includes(meuNome)) { updateFicha(ficha => { if (ficha.combate) delete ficha.combate.imunidadeTotal; }); salvarFichaSilencioso(); }
        // 🔔 fimDeLuta: zera contadores com reset 'cena' e dispara os gatilhos de quem estava na cena.
        nomes.forEach((n) => {
            // Decisão POR FONTE (Adaptação / Zenkai / Derivados): decisoes[n] = 'liberar'|'recusar' (tudo) ou { adaptacao, zenkai, derivados }.
            const fontes = decisoes ? normalizarDecisoes(decisoes[n]) : null;
            const histCtx = { rodada: getRodada(storeState.cenario, cenaId) || undefined, cenaNome: String(storeState.cenario?.lista?.[cenaId]?.nome || cenaId) };
            const fim = decisoes
                ? dispararEventoEmPersonagem(n, { tipo: 'fimDeLuta' }, { permanente: Object.values(fontes).every(v => v === 'recusar') ? 'recusar' : 'liberar', fontes, ...histCtx, ...(ajustes && ajustes[n] !== undefined ? { zenkaiPct: ajustes[n] } : {}) })
                : dispararEventoEmPersonagem(n, { tipo: 'fimDeLuta' }, histCtx);
            if (fim.textos.length > 0) enviarParaFeed({ tipo: 'sistema', nome: 'SISTEMA', texto: `🔔 ${n}: ${fim.textos.join(' · ')}` });
            // 🏆 Uma linha com UMA parte por fonte: "🔔 X: ✅ Adaptação +a% · 🔥 Zenkai +z% (...) · ❌ Derivados recusados".
            if ((fim.partes || []).length > 0) enviarParaFeed({ tipo: 'sistema', nome: 'SISTEMA', texto: `🔔 ${n}: ${fim.partes.join(' · ')}` });
        });
        return nomes;
    }, [nomesDaCena, meuNome, updateFicha]);

    // ✅ Diálogo de aprovação em andamento ({ itens, titulo, aoConfirmar, aoCancelar }) ou null. Só abre/confirma com isMestre efetivo (Mestre ou Co-Mestre; Modo Jogador não).
    const [aprovacao, setAprovacao] = useState(null);
    const aprovandoRef = useRef(false);
    useEffect(() => { if (!isMestre) { setAprovacao(null); aprovandoRef.current = false; } }, [isMestre]);
    // Roda `executar(decisoes)` já, se não há nada a aprovar, ou depois de o Mestre decidir no diálogo. Opção desligada: executar(undefined). Ligada sem pendências: executar({}).
    // Mutex próprio (aprovandoRef, como iniciandoCombateRef): impede abrir o diálogo duas vezes e Confirmar duplo. Libera ao cancelar, ao concluir
    // (depois de salvarCenarioCompleto, que `executar` devolve) e em erro síncrono.
    const aprovarEExecutar = useCallback((nomes, cenaId, titulo, executar) => {
        if (aprovandoRef.current) return;
        aprovandoRef.current = true;
        const liberar = () => { aprovandoRef.current = false; };
        const rodar = (decisoes, ajustes) => {
            try { Promise.resolve(executar(decisoes, ajustes)).finally(liberar); } catch (e) { liberar(); console.error('Encerramento falhou', e); }
        };
        try {
            if (!aprovarGanhosPermanentesLigado(useStore.getState().cenario)) { rodar(undefined); return; }
            const itens = coletarPendenciasPermanentes(nomes, cenaId);
            if (itens.length === 0) { rodar({}); return; }
            let usado = false;
            setAprovacao({
                itens, titulo,
                aoConfirmar: (decisoes, ajustes) => { if (usado) return; usado = true; setAprovacao(null); if (useStore.getState().isMestre) rodar(decisoes, ajustes); else liberar(); },
                aoCancelar: () => { setAprovacao(null); liberar(); },
            });
        } catch (e) { liberar(); console.error('Aprovação falhou', e); }
    }, [coletarPendenciasPermanentes]);

    // 🔘 Interruptor do Mestre/Co-Mestre (aba Mestre): pergunta antes de liberar ganhos permanentes ao encerrar o combate. Ausente = ligado.
    const definirAprovarGanhos = useCallback((ligado) => {
        if (!isMestre) return false;
        salvarCenarioCompleto(cenarioComAprovacao(useStore.getState().cenario, !!ligado));
        return true;
    }, [isMestre]);

    const trocarCena = useCallback((id, idAnterior, decisoes, ajustes) => {
        if (!isMestre) return;
        let novoCenario = JSON.parse(JSON.stringify(useStore.getState().cenario || cenario));
        novoCenario.ativa = id;
        // ⚔️ O estado do combate da cena que sai também acaba (sem mexer no turnoAtualIndex, como antes).
        const tinhaCombate = id !== idAnterior && combateAtivoNoCenario(novoCenario, idAnterior);
        if (id !== idAnterior) novoCenario = encerrarCombateNoCenario(novoCenario, idAnterior, { resetarTurno: false });
        const salvo = salvarCenarioCompleto(novoCenario);
        setCenaVisualizadaId(null);
        if (tinhaCombate) enviarParaFeed({ tipo: 'sistema', nome: 'SISTEMA', texto: `⚔️ O combate em ${String(cenario?.lista?.[idAnterior]?.nome || idAnterior).toUpperCase()} foi encerrado pela troca de cena.` });
        enviarParaFeed({ tipo: 'sistema', nome: 'SISTEMA', texto: `🗺️ O cenário mudou para: ${novoCenario.lista?.[id]?.nome || id}!` });
        // Cada cena conta como um combate: trocar a cena ATIVA encerra o da que está saindo.
        // Iniciativa e ordem manual NÃO são mexidas (como já era).
        if (id !== idAnterior) encerrarCombateDaCena(idAnterior, undefined, decisoes, ajustes);
        return salvo;
    }, [isMestre, cenario, encerrarCombateDaCena]);

    const ativarCena = useCallback((id) => {
        if (!isMestre) return;
        const idAnterior = cenario?.ativa || 'default';
        if (aprovandoRef.current) return;
        // Trocar a cena encerra o combate da que sai: se há ganhos permanentes a aprovar, o Mestre decide antes (Cancelar = a cena NÃO muda).
        if (id !== idAnterior) { aprovarEExecutar(nomesDaCena(idAnterior), idAnterior, 'Trocar de cena', (decisoes, ajustes) => trocarCena(id, idAnterior, decisoes, ajustes)); return; }
        trocarCena(id, idAnterior, undefined);
    }, [isMestre, cenario, aprovarEExecutar, nomesDaCena, trocarCena]);

    const finalizarEncerramento = useCallback((nomeCena, nomesNaCena, decisoes, ajustes) => {
        if (!isMestre) return;
        enviarParaFeed({ tipo: 'sistema', nome: 'SISTEMA', texto: `⚔️ O COMBATE EM ${nomeCena.toUpperCase()} FOI ENCERRADO PELO MESTRE! ⚔️` });

        if (nomesNaCena.length > 0) zerarIniciativaGlobal(nomesNaCena);

        const storeState = useStore.getState();

        updateFicha(ficha => { ficha.iniciativa = 0; if (ficha.combate) delete ficha.combate.imunidadeTotal; });
        setIniciativaInput(0);
        salvarFichaSilencioso();
        setJogadorHistory(null);
        // Imunidade total acaba nos outros e fimDeLuta dispara em quem estava na cena (cada cena conta como um combate).
        encerrarCombateDaCena(cenaRenderId, nomesNaCena, decisoes, ajustes);

        // ⚔️ Limpa o estado do combate da cena (rodada, ativo) e volta o turno ao início: fica em preparação/sem combate.
        const novoCenario = encerrarCombateNoCenario(storeState.cenario || {}, cenaRenderId);
        // 🔀 Combate novo começa pela iniciativa de novo, sem a ordem manual deste.
        if (novoCenario.ordemTurnoManual?.[cenaRenderId]) novoCenario.ordemTurnoManual[cenaRenderId] = null;
        return salvarCenarioCompleto(novoCenario);

    }, [isMestre, ordemIniciativa, updateFicha, cenaRenderId, encerrarCombateDaCena]);

    const encerrarCombate = useCallback(() => {
        if (!isMestre || aprovandoRef.current) return;
        const nomeCena = String(cenaAtual.nome || cenaRenderId);
        if (!window.confirm(`Tem a certeza que deseja ZERAR A INICIATIVA DE TODOS OS JOGADORES E ENTIDADES presentes na cena "${nomeCena}"?`)) return;
        const nomesNaCena = ordemIniciativa.map(j => j.nome);
        // ✅ Ganhos permanentes pendentes (Adaptação / Verg e derivados): o Mestre libera ou recusa no diálogo; Cancelar NÃO encerra o combate.
        aprovarEExecutar(nomesNaCena, cenaRenderId, `Encerrar combate em ${nomeCena}`, (decisoes, ajustes) => finalizarEncerramento(nomeCena, nomesNaCena, decisoes, ajustes));
    }, [isMestre, cenaAtual.nome, ordemIniciativa, cenaRenderId, aprovarEExecutar, finalizarEncerramento]);

    // 🔀 ORDEM DE TURNO MANUAL (Mestre/Co-Mestre, pela aba Mestre — MestreControleTurno.jsx):
    // grava a nova ordem em cenario.ordemTurnoManual[cena] e corrige turnoAtualIndex no MESMO
    // write, pra a vez continuar com quem já estava jogando (core/turnos.js). Entrar/sair continua
    // sendo a iniciativa da ficha (> 0 = na ordem), igual ao Mapa: quem entra ganha iniciativa 1
    // (se não tinha) e presença na cena; quem sai fica com iniciativa 0, como "Sair do Combate".
    const gravarOrdemTurno = useCallback((novasChaves, chavesAntes) => {
        const storeState = useStore.getState();
        const novoCenario = JSON.parse(JSON.stringify(storeState.cenario || {}));
        if (!novoCenario.ordemTurnoManual) novoCenario.ordemTurnoManual = {};
        novoCenario.ordemTurnoManual[cenaRenderId] = novasChaves;
        const entidadesAntes = chavesAntes.map(c => ({ id: c.slice(2) }));
        const indiceGravado = novoCenario.turnoAtualIndex || 0;
        const vezGravadaValida = !!novoCenario.vezAtualChave && Math.floor(Number(novoCenario.vezAtualIndice)) === indiceGravado;
        const indiceAntes = indiceDaVez(entidadesAntes, indiceGravado, { chave: novoCenario.vezAtualChave, indice: novoCenario.vezAtualIndice, ordem: novoCenario.vezAtualOrdem });
        const chaveDaVez = vezGravadaValida ? novoCenario.vezAtualChave : chavesAntes[indiceAntes];
        if (chaveDaVez && !novasChaves.includes(chaveDaVez)) {
            // 🚪 Quem está na vez saiu da ordem: a vez gravada continua apontando para ele, então o herdeiro aparece na vez e COMEÇA o turno
            // no próximo "Passar Turno" (avancarTurno > vezSaiu), em vez de ser pulado.
            if (!vezGravadaValida) { novoCenario.turnoAtualIndex = indiceAntes; Object.assign(novoCenario, camposDaVez(entidadesAntes, indiceAntes)); }
        } else {
            novoCenario.turnoAtualIndex = recalcularIndiceTurno(chavesAntes, novasChaves, indiceAntes);
            delete novoCenario.vezAtualChave; delete novoCenario.vezAtualIndice; delete novoCenario.vezAtualOrdem;
            Object.assign(novoCenario, camposDaVez(novasChaves.map(c => ({ id: c.slice(2) })), novoCenario.turnoAtualIndex));
        }
        salvarCenarioCompleto(novoCenario);
    }, [cenaRenderId]);

    const reordenarTurno = useCallback((chave, novoIndice) => {
        if (!isMestre) return;
        const chavesAntes = ordemIniciativa.map(chaveEntidadeTurno);
        if (!chavesAntes.includes(chave)) return;
        const novasChaves = moverChaveNaOrdem(chavesAntes, chave, novoIndice);
        if (novasChaves.join('|') === chavesAntes.join('|')) return;
        gravarOrdemTurno(novasChaves, chavesAntes);
        const nome = ordemIniciativa.find(e => chaveEntidadeTurno(e) === chave)?.nome || '?';
        enviarParaFeed({ tipo: 'sistema', nome: 'SISTEMA', texto: `🔀 O Mestre moveu ${nome} para a ${novasChaves.indexOf(chave) + 1}ª posição da ordem de turno.` });
    }, [isMestre, ordemIniciativa, gravarOrdemTurno]);

    const adicionarAoTurno = useCallback((entidade, indice) => {
        if (!isMestre || !entidade?.id) return;
        const chave = chaveEntidadeTurno(entidade);
        const chavesAntes = ordemIniciativa.map(chaveEntidadeTurno);
        if (chavesAntes.includes(chave)) { reordenarTurno(chave, indice); return; }

        const storeState = useStore.getState();
        let nome = entidade.id;
        if (entidade.id === storeState.meuNome) {
            updateFicha((ficha) => {
                if (!(Number(ficha.iniciativa) > 0)) ficha.iniciativa = 1;
                if (!ficha.posicoes) ficha.posicoes = {};
                ficha.posicoes[cenaRenderId] = { ...ficha.posicoes[cenaRenderId], cenaId: cenaRenderId };
            });
            salvarFichaSilencioso();
        } else {
            const ficha = jogadores[entidade.id];
            if (!ficha) return;
            const campos = { [`posicoes/${cenaRenderId}/cenaId`]: cenaRenderId };
            if (!(Number(ficha.iniciativa) > 0)) campos.iniciativa = 1;
            salvarCamposPersonagem(entidade.id, campos);
        }

        gravarOrdemTurno(moverChaveNaOrdem(chavesAntes, chave, indice ?? chavesAntes.length), chavesAntes);
        enviarParaFeed({ tipo: 'sistema', nome: 'SISTEMA', texto: `⚔️ O Mestre colocou ${nome} na ordem de turno!` });
    }, [isMestre, ordemIniciativa, cenaRenderId, jogadores, updateFicha, gravarOrdemTurno, reordenarTurno]);

    const removerDoTurno = useCallback((entidade) => {
        if (!isMestre || !entidade?.id) return;
        const chave = chaveEntidadeTurno(entidade);
        const chavesAntes = ordemIniciativa.map(chaveEntidadeTurno);
        const alvo = ordemIniciativa.find(e => chaveEntidadeTurno(e) === chave);
        if (!alvo) return;

        const storeState = useStore.getState();
        if (entidade.id === storeState.meuNome) {
            updateFicha((ficha) => { ficha.iniciativa = 0; });
            setIniciativaInput(0);
            salvarFichaSilencioso();
        } else {
            zerarIniciativaGlobal([entidade.id]);
        }

        gravarOrdemTurno(chavesAntes.filter(c => c !== chave), chavesAntes);
        enviarParaFeed({ tipo: 'sistema', nome: 'SISTEMA', texto: `🚪 O Mestre tirou ${alvo.nome} da ordem de turno.` });
    }, [isMestre, ordemIniciativa, updateFicha, gravarOrdemTurno]);

    const rolarAcertoRapido = useCallback(() => {
        // Quem age: o NPC do Mestre (ficha dele) ou eu mesmo.
        const fichaAcerto = atorAtivo ? atorAtivo.ficha : fichaSegura;
        const nomeAcerto = atorAtivo ? atorAtivo.nomeExibido : meuNome;
        const qD = parseInt(mapQD) || 1;
        const fD = parseInt(mapFD) || 20;
        const bonus = parseInt(mapBonus) || 0;
        const prof = mapUsarProf ? profGlobal : 0;
        const sels = [mapStat]; 
        const itensEq = fichaAcerto?.inventario ? fichaAcerto.inventario.filter(i => i.equipado) : [];

        // O alvo é resolvido ANTES da rolagem: as condições dos efeitos (alvo com estado, vida abaixo de...) são checadas nele.
        const estadoAtual = useStore.getState();
        const alvoMapa = resolverAlvoCombate(alvoSelecionado, { personagens: estadoAtual.personagens, meuNome: atorAtivo ? atorAtivo.nomeFicha : meuNome, divisorPoderMesa: estadoAtual.divisorPoderMesa, fichaAtor: fichaAcerto, atorEhMestre: isMestre });
        // Área do golpe (maior entre armas, poderes e magias), calculada antes da rolagem: em área o d20 é um só, então a desvantagem imposta pelo alvo escolhido não vale.
        const armasEqArea = itensEq.filter(i => i.tipo === 'arma');
        const poderesAtivosArea = (fichaAcerto?.poderes || []).filter(p => p.ativa && !itemAnulado(fichaAcerto, 'poderes', p.id));
        const magiasEqArea = (fichaAcerto?.ataquesElementais || []).filter(m => m.equipado && !itemAnulado(fichaAcerto, 'ataquesElementais', m.id));
        const maxArea = Math.max(
            armasEqArea.length > 0 ? Math.max(...armasEqArea.map(a => a.areaQuad || a.area || 0)) : 0,
            poderesAtivosArea.length > 0 ? Math.max(...poderesAtivosArea.map(p => p.areaQuad || p.area || 0)) : 0,
            magiasEqArea.length > 0 ? Math.max(...magiasEqArea.map(m => m.areaQuad || 0)) : 0
        );
        // 🔂 Quem defende já conhece este golpe (core/golpeRepetido.js); em área o d20 é um só e não vale.
        const assinaturaGolpe = assinaturaDoGolpe(fichaAcerto);
        const repetido = alvoMapa && !(maxArea > 0) ? desvantagemPorRepetir({ fichaAlvo: alvoMapa.ficha, alvo: alvoMapa.nome, atacante: nomeAcerto, fichaAtacante: fichaAcerto, assinatura: assinaturaGolpe, feed: estadoAtual.feedCombate }) : 0;
        const result = calcularAcerto({ 
            qD, fD, prof, usarProf: mapUsarProf, bonus, sels, minhaFicha: fichaAcerto, itensEquipados: itensEq, 
            vantagens: mapVantagens, desvantagens: (parseInt(mapDesvantagens) || 0) + repetido, alvo: alvoMapa, semDefesa: mapSemDefesa, aplicarDesvantagemDoAlvo: !(maxArea > 0),
            atacanteMuitoSuperior: () => poderMuitoSuperior(fichaAcerto, alvoMapa, estadoAtual.divisorPoderMesa)
        });

        let alvosAtingidos = [];
        let poderDoAtacante = null;
        const nomeFichaAcerto = atorAtivo ? atorAtivo.nomeFicha : meuNome;

        // 🛡️ Regra de PvP (jogador x jogador só em combate) e 🗺️ cena/alcance (core/alcance.js). A checagem de alcance
        // só roda quando as DUAS posições são conhecidas e alguma arma/poder/magia declara alcance; sem esses
        // dados o golpe segue liberado, pra uma falha de detecção nunca travar o combate.
        if (alvoMapa && alvoMapa.bloqueado) { alert(alvoMapa.bloqueado); return; }
        if (alvoMapa) {
            const escalaCena = cenario?.lista?.[cenaRenderId]?.escala || 1.5;
            // Posição do atacante só conta se ele está de fato NESTA cena (ficha sem token aqui, ex.: o Mestre, não é verificada).
            const posAtorBruta = atorAtivo ? atorAtivo.posicao : getPosicaoEntidade(minhaFicha, cenaRenderId);
            const posAtor = posAtorBruta && posAtorBruta.cenaId === cenaRenderId ? posAtorBruta : null;
            const posAlvo = getPosicaoEntidade(alvoMapa.ficha, cenaRenderId);
            const verificacao = verificarAlvoNoAlcance({ posAtor, posAlvo, alcance: getAlcanceMaximo(fichaAcerto, { padrao: null }), escala: escalaCena });
            if (!verificacao.ok) { alert(verificacao.motivo); return; }
            if (!(maxArea > 0)) gastarAjudas(nomeFichaAcerto, fichaAcerto, alvoMapa.personagemNome);
        }
        gastarBracoMorto(nomeFichaAcerto, fichaAcerto);

        if (alvoMapa) {
            // ⚖️ A diferença de Poder soma ao Acerto por último (core/disputaPoder.js); mesmo Poder do dano, sem o custo do golpe.
            const poderAtacante = getPoderParaDisputa(fichaAcerto, estadoAtual.divisorPoderMesa, { ...golpeEquipado(fichaAcerto), vantagemLiquida: result.vantagemLiquida || 0, alvo: maxArea > 0 ? null : alvoMapa });
            poderDoAtacante = poderAtacante;
            const limitePoder = limitePoderDoGolpe(fichaAcerto);
            // O alvo escolhido usa o acerto automático dele ('quando' checado nele); os vizinhos de um golpe em área, só o que não depende de alvo.
            // 🌀 Expansão de Domínio aberta: quem está dentro dela é acertado automaticamente.
            const fichaDoNome = (n) => (chaveDoNome(n) === chaveDoNome(estadoAtual.meuNome || '') ? estadoAtual.minhaFicha : (estadoAtual.personagens || {})[n]);
            const resolverAlvo = (nome, defesa, poderAlvo, extras) => resolverAcertoNoAlvo({ nome, defesa, acertoTotal: result.acertoTotal, naturalD20: result.naturalD20 || null, acertoAutomatico: !!(extras && extras.alvoId === alvoSelecionado ? result.acertoAutomatico : result.acertoAutomaticoGeral) || acertoGarantidoPorExpansao(fichaAcerto, fichaDoNome(nome), estadoAtual.cenario), poderAtacante, limitePoder, poderAlvo, extras });

            // O alvo escolhido entra no golpe (em área ou não).
            alvosAtingidos.push(resolverAlvo(alvoMapa.nome, defesaEfetivaDoAlvo(alvoMapa), getPoderDoAlvo(alvoMapa), { alvoId: alvoSelecionado }));
            // Em área, os NPCs vizinhos (mesma cena, dentro do raio do alvo escolhido) entram junto.
            if (maxArea > 0) {
                const escalaArea = cenario?.lista?.[cenaRenderId]?.escala || 1.5;
                const posCentro = getPosicaoEntidade(alvoMapa.ficha, cenaRenderId);
                if (posCentro) {
                    Object.entries(estadoAtual.personagens || {}).forEach(([nomeNpc, fNpc]) => {
                        const idNpc = idAlvoPersonagem(nomeNpc);
                        if (idNpc === alvoSelecionado || !ehNpc(fNpc)) return;
                        // 🌀 Quem está em outro plano (Expansão Especial) não é atingido pela área.
                        if (!(isMestre && !ehNpc(fichaAcerto)) && emPlanosDiferentes(fichaAcerto, fNpc, chavesDePlanosAbertosDaMesa())) return;
                        const p = getPosicaoEntidade(fNpc, cenaRenderId);
                        if (!p || p.cenaId !== posCentro.cenaId) return;
                        const dX = Math.abs(p.x - posCentro.x);
                        const dY = Math.abs(p.y - posCentro.y);
                        const dZ = Math.floor(Math.abs((p.z || 0) - (posCentro.z || 0)) / escalaArea);
                        if (Math.max(dX, dY, dZ) > maxArea) return;
                        const alvoNpc = resolverAlvoCombate(idNpc, { personagens: estadoAtual.personagens, meuNome, divisorPoderMesa: estadoAtual.divisorPoderMesa });
                        if (alvoNpc) alvosAtingidos.push(resolverAlvo(alvoNpc.nome, defesaEfetivaDoAlvo(alvoNpc), getPoderDoAlvo(alvoNpc), { alvoId: idNpc }));
                    });
                }
            }
        }

        if (alvosAtingidos.length > 0) setMapSemDefesa({});
        const feedData = { tipo: 'acerto', ts: Date.now(), nome: nomeAcerto, ...result, alvosArea: alvosAtingidos, areaEf: maxArea, assinaturaGolpe };
        if (repetido > 0) enviarParaFeed({ tipo: 'sistema', nome: 'SISTEMA', texto: `🔂 ${alvoMapa.nome} já conhece este golpe: ${nomeAcerto} ataca com desvantagem.` });
        // 🛡️ Com alvo, o resultado espera cada um escolher Esquiva ou Bloqueio (services/escolhaDefesa.js).
        if (abrirPedidoDeDefesa({ feedData, itens: alvosAtingidos, fichaAtacante: fichaAcerto, poderAtacante: poderDoAtacante, atacanteSouEu: !atorAtivo, alvoPrincipal: alvoMapa, semDefesa: mapSemDefesa })) return;
        enviarParaFeed(feedData); 
        // 🔔 Gatilhos errou / inimigoErrou (core/gatilhos.js); o Mestre agindo por um NPC não dispara o `errou` na própria ficha.
        const textosErro = dispararResultadoDoAcerto(alvosAtingidos, { atacanteSouEu: !atorAtivo, nomeAtacante: nomeAcerto });
        if (textosErro.length > 0) enviarParaFeed({ tipo: 'sistema', nome: 'SISTEMA', texto: `🔔 ${textosErro.join(' · ')}` });
    }, [mapQD, mapFD, mapBonus, mapUsarProf, profGlobal, mapStat, fichaSegura, mapVantagens, mapDesvantagens, mapSemDefesa, alvoSelecionado, meuNome, cenario, atorAtivo, isMestre, cenaRenderId, minhaFicha]);

    const jogadorDaVez = ordemIniciativa.length > 0 ? ordemIniciativa[turnoAtualIndex % ordemIniciativa.length] : null;
    const infoDaVez = jogadorDaVez ? getAvatarInfo(jogadorDaVez.ficha) : null;

    // ⏭️ Passar Turno pela aba Mestre (ver resumoTurnoMapa/acaoAvancarTurnoMapa em useStore.js):
    // registra UMA função estável que sempre chama a versão mais recente de avancarTurno (via ref),
    // pra não reescrever a store a cada render; e publica o resumo da ordem só quando algo que a
    // aba Mestre mostra realmente muda (nome/iniciativa/turno/cena), não a cada update de ficha.
    const avancarTurnoAtualRef = useRef(avancarTurno);
    useEffect(() => { avancarTurnoAtualRef.current = avancarTurno; }, [avancarTurno]);

    // getState?.()/?. em tudo: este registro é só um atalho pra aba Mestre — nunca pode derrubar o
    // Mapa (ex.: store parcial/mocks sem estes campos).
    useEffect(() => {
        const acao = () => avancarTurnoAtualRef.current();
        useStore.getState?.()?.setAcaoAvancarTurnoMapa?.(acao);
        return () => {
            const estado = useStore.getState?.();
            if (estado?.acaoAvancarTurnoMapa === acao) estado.setAcaoAvancarTurnoMapa?.(null);
        };
    }, []);

    // 🔀 Ações de ordem manual pra aba Mestre — mesmo esquema estável (ref) do avancarTurno acima.
    // + combate e lados (iniciarCombate, encerrarCombate, definirEquipeDe, alternarLadoOculto, salvarEquipes, salvarRelacoes) para a UI da aba Mestre.
    const acoesOrdemTurnoRef = useRef({ reordenarTurno, adicionarAoTurno, removerDoTurno, iniciarCombate, encerrarCombate, definirEquipeDe, alternarLadoOculto, salvarEquipes, salvarRelacoes, salvarRacas, definirRacaDoPersonagem, definirAprovarGanhos });
    useEffect(() => { acoesOrdemTurnoRef.current = { reordenarTurno, adicionarAoTurno, removerDoTurno, iniciarCombate, encerrarCombate, definirEquipeDe, alternarLadoOculto, salvarEquipes, salvarRelacoes, salvarRacas, definirRacaDoPersonagem, definirAprovarGanhos }; }, [reordenarTurno, adicionarAoTurno, removerDoTurno, iniciarCombate, encerrarCombate, definirEquipeDe, alternarLadoOculto, salvarEquipes, salvarRelacoes, salvarRacas, definirRacaDoPersonagem, definirAprovarGanhos]);
    useEffect(() => {
        const acoes = {
            reordenar: (chave, indice) => acoesOrdemTurnoRef.current.reordenarTurno(chave, indice),
            adicionar: (entidade, indice) => acoesOrdemTurnoRef.current.adicionarAoTurno(entidade, indice),
            remover: (entidade) => acoesOrdemTurnoRef.current.removerDoTurno(entidade),
            iniciarCombate: () => acoesOrdemTurnoRef.current.iniciarCombate(),
            encerrarCombate: () => acoesOrdemTurnoRef.current.encerrarCombate(),
            definirEquipeDe: (entidade, equipeId) => acoesOrdemTurnoRef.current.definirEquipeDe(entidade, equipeId),
            alternarLadoOculto: (entidade) => acoesOrdemTurnoRef.current.alternarLadoOculto(entidade),
            salvarEquipes: (lista) => acoesOrdemTurnoRef.current.salvarEquipes(lista),
            salvarRelacoes: (mapa) => acoesOrdemTurnoRef.current.salvarRelacoes(mapa),
            // 🧬 Raças da mesa (core/racas.js): `racas` é sempre o catálogo atual (getter); salvarRacas só Mestre; definirRacaDoPersonagem Mestre ou o próprio jogador.
            get racas() { return getRacas(useStore.getState().cenario); },
            salvarRacas: (lista) => acoesOrdemTurnoRef.current.salvarRacas(lista),
            definirRacaDoPersonagem: (entidade, racaId) => acoesOrdemTurnoRef.current.definirRacaDoPersonagem(entidade, racaId),
            definirAprovarGanhos: (ligado) => acoesOrdemTurnoRef.current.definirAprovarGanhos(ligado),
        };
        useStore.getState?.()?.setAcoesOrdemTurnoMapa?.(acoes);
        return () => {
            const estado = useStore.getState?.();
            if (estado?.acoesOrdemTurnoMapa === acoes) estado.setAcoesOrdemTurnoMapa?.(null);
        };
    }, []);

    // Entidades que podem ENTRAR na ordem (lista do "adicionar" da aba Mestre): jogadores/NPCs
    // fora dela.
    const foraDaOrdem = useMemo(() => {
        const naOrdem = new Set(ordemIniciativa.map(chaveEntidadeTurno));
        const lista = [];
        Object.keys(jogadores || {}).forEach(n => { if (!naOrdem.has(`p:${n}`)) lista.push({ id: n, nome: n }); });
        return lista.sort((a, b) => String(a.nome).localeCompare(String(b.nome)));
    }, [jogadores, ordemIniciativa]);

    // ⚔️ Estado do combate da cena na tela (cenario.combates[cena]). `combateSemInicio`: há ordem de iniciativa mas o Mestre ainda não iniciou
    // (preparação, ou uma mesa que já estava em combate antes deste recurso) — a UI pode mostrar um aviso.
    const combateAtivo = combateAtivoNoCenario(cenario, cenaRenderId);
    const rodadaAtual = getRodada(cenario, cenaRenderId);
    const combateSemInicio = ordemIniciativa.length > 0 && !combateAtivo;

    const chaveResumoTurno = `${cenaRenderId}#${turnoAtualIndex}#${combateAtivo ? rodadaAtual : 0}#${ordemIniciativa.map(e => `${e.id}:${e.nome}:${e.iniciativa}`).join('|')}#${foraDaOrdem.map(e => `p:${e.id}:${e.nome}`).join('|')}`;
    useEffect(() => {
        useStore.getState?.()?.setResumoTurnoMapa?.({
            cenaId: cenaRenderId,
            ordem: ordemIniciativa.map(e => ({ id: e.id, nome: e.nome, iniciativa: e.iniciativa, chave: chaveEntidadeTurno(e) })),
            turnoAtualIndex,
            foraDaOrdem,
            combateAtivo,
            rodadaAtual,
            combateSemInicio,
        });
        // eslint-disable-next-line react-hooks/exhaustive-deps -- chaveResumoTurno já resume ordemIniciativa/turnoAtualIndex/cena/foraDaOrdem
    }, [chaveResumoTurno]);

    // 🤖 Sexta-Feira no Mapa (core/sextaFeiraAcoes.js): publica o que ESTA pessoa vê na cena exibida (tokens3D já sem
    // ocultos, com ilusões e cegueira aplicadas) só quando muda, e registra ações estáveis que leem a versão atual.
    const visaoSexta = useMemo(() => visaoDoMapaParaSexta({ tokens3D, meuNome, cenaId: cenaRenderId, cena: cenaAtual }), [tokens3D, meuNome, cenaRenderId, cenaAtual]);
    const chaveVisaoSexta = chaveDaVisao(visaoSexta);
    useEffect(() => {
        useStore.getState?.()?.setMapaSexta?.(visaoSexta);
        // eslint-disable-next-line react-hooks/exhaustive-deps -- chaveVisaoSexta resume visaoSexta
    }, [chaveVisaoSexta]);
    const acoesSextaRef = useRef({ cenaRenderId, definirClimaDaCena });
    useEffect(() => { acoesSextaRef.current = { cenaRenderId, definirClimaDaCena }; }, [cenaRenderId, definirClimaDaCena]);
    useEffect(() => {
        const acoes = {
            marcar: ({ x, y, z }) => enviarPing({ x, y, z, cenaId: acoesSextaRef.current.cenaRenderId }),
            definirClima: (cenaId, hora, clima) => acoesSextaRef.current.definirClimaDaCena(cenaId || acoesSextaRef.current.cenaRenderId, hora, clima),
        };
        useStore.getState?.()?.setAcoesSextaMapa?.(acoes);
        return () => {
            const estado = useStore.getState?.();
            if (estado?.acoesSextaMapa === acoes) estado.setAcoesSextaMapa?.(null);
            if (estado?.mapaSexta) estado.setMapaSexta?.(null);
        };
    }, []);

    const value = useMemo(() => ({
        minhaFicha, meuNome, personagens, feedCombate, isMestre, souCriador, alvoSelecionado, cenario, abaAtiva,
        fichaSegura, modo3D, setModo3D, tamanhoCelula, setTamanhoCelula,
        iniciativaInput, setIniciativaInput, altitudeInput, setAltitudeInput,
        turnoAtualIndex, feedIndexTurnoAtual, setFeedIndexTurnoAtual, feedDescartados,
        jogadorHistory, setJogadorHistory, mapQD, setMapQD, mapFD, setMapFD,
        mapBonus, setMapBonus, mapStat, setMapStat, mapUsarProf, setMapUsarProf,
        profGlobal, mapVantagens, setMapVantagens, mapDesvantagens, setMapDesvantagens, mapSemDefesa, setMapSemDefesa,
        novaCenaNome, setNovaCenaNome, novaCenaEscala, setNovaCenaEscala, novaCenaTamanho, setNovaCenaTamanho, tamanhoMapa,
        novaCenaUnidade, setNovaCenaUnidade, novaCenaApenasCriador, setNovaCenaApenasCriador,
        uploadingMap, setUploadingMap,
        dadoAnim, setDadoAnim, cenaVisualizadaId, setCenaVisualizadaId,
        cenaAtivaIdGlobal, cenaRenderId, cenaAtual, isModoRP, mestreVendoRP, setMestreVendoRP,
        tavernaAtivos, isPresenteNaTaverna, overridesCompendio,
        toggleModoRP, togglePresencaTaverna, changeVantagem, changeDesvantagem,
        handleUploadNovaCena, criarCenaComCenario, definirFundoDaCena, definirClimaDaCena, ativarCena, deletarCena, definirAcessoCena, corDoJogador, getAvatarInfo,
        cells, jogadores, cegueira, playersNaTaverna, ordemIniciativa, handleCellClick,
        alterarZoom, setMinhaIniciativa, rolarMinhaIniciativa, rolarIniciativaDosNpcs, avancarTurno, sairDoCombate, encerrarCombate, descansar, aplicarDanoRapido, arremessarPersonagem,
        combateAtivo, rodadaAtual, combateSemInicio, iniciarCombate, equipes, relacoes, definirEquipeDe, alternarLadoOculto, salvarEquipes, salvarRelacoes, racas, salvarRacas, definirRacaDoPersonagem,
        rolarAcertoRapido, tokenMap, tokens3D, jogadorDaVez, infoDaVez, fmt, deletarZona, toggleActionDot,
        inspecao, inspecionar, limparInspecao, modoJogador,
        movimentoPendente, pedirMovimento, confirmarMovimento, cancelarMovimento, removerTokenDoMapa, estouNoMapa, nomeMovimento, vooAqui, voarAqui, moverPorTeclado, movendoNpc: !!atorAtivo
    }), [
        minhaFicha, meuNome, personagens, feedCombate, isMestre, souCriador, alvoSelecionado, cenario, abaAtiva,
        fichaSegura, modo3D, tamanhoCelula, iniciativaInput, altitudeInput,
        turnoAtualIndex, feedIndexTurnoAtual, feedDescartados, jogadorHistory, mapQD, mapFD,
        mapBonus, mapStat, mapUsarProf, profGlobal, mapVantagens, mapDesvantagens, mapSemDefesa,
        novaCenaNome, novaCenaEscala, novaCenaTamanho, tamanhoMapa, novaCenaUnidade, novaCenaApenasCriador, uploadingMap, dadoAnim,
        cenaVisualizadaId, cenaAtivaIdGlobal, cenaRenderId, cenaAtual, isModoRP,
        mestreVendoRP, tavernaAtivos, isPresenteNaTaverna, overridesCompendio,
        cells, jogadores, cegueira, playersNaTaverna, ordemIniciativa, tokenMap, tokens3D,
        jogadorDaVez, infoDaVez, fmt, toggleModoRP, togglePresencaTaverna, changeVantagem,
        changeDesvantagem, handleUploadNovaCena, criarCenaComCenario, definirFundoDaCena, definirClimaDaCena, ativarCena, deletarCena, definirAcessoCena, corDoJogador, descansar, aplicarDanoRapido, arremessarPersonagem,
        getAvatarInfo, handleCellClick, alterarZoom, setMinhaIniciativa, rolarMinhaIniciativa, rolarIniciativaDosNpcs, avancarTurno,
        sairDoCombate, encerrarCombate, rolarAcertoRapido, deletarZona, toggleActionDot,
        combateAtivo, rodadaAtual, combateSemInicio, iniciarCombate, equipes, relacoes, definirEquipeDe, alternarLadoOculto, salvarEquipes, salvarRelacoes, racas, salvarRacas, definirRacaDoPersonagem,
        inspecao, inspecionar, limparInspecao, modoJogador,
        movimentoPendente, pedirMovimento, confirmarMovimento, cancelarMovimento, removerTokenDoMapa, estouNoMapa, nomeMovimento, vooAqui, voarAqui, moverPorTeclado, atorAtivo
    ]);

    return (
        <MapaFormContext.Provider value={value}>
            {children}
            {aprovacao && isMestre && <AprovacaoGanhosPermanentes itens={aprovacao.itens} titulo={aprovacao.titulo} aoConfirmar={aprovacao.aoConfirmar} aoCancelar={aprovacao.aoCancelar} />}
        </MapaFormContext.Provider>
    );
}