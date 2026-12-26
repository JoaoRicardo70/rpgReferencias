// ==========================================
// ⚔️ DANO RÁPIDO — aplica um dano num personagem pelo Mestre (usado pelo Mapa e pelo arremesso, com o Mapa fechado ou não).
// Passa antes pela Disputa de Poder e pelas Reduções/Domínio (core/danoRapido.js), escudos e gatilhos.
// ==========================================
import { normalizarTiposDano } from '../core/tiposDano';
import useStore from '../stores/useStore';
import { salvarFichaSilencioso, enviarParaFeed } from './firebase-sync';
import { aplicarDanoEmPersonagem } from './danoAlvo';
import { aplicarDanoNaVidaDaFicha, textoDosGatilhos, perguntarGatilhosDeDano, criarEscolhaDoDono } from './danoVida';
import { fatorDaFicha } from './vidaCombate';
import { calcularDanoRapido } from '../core/danoRapido';
import { getPontosVidaTotal } from '../core/danoProporcional';
import { descreverDisputa } from '../core/disputaPoder';
import { calcularGanhoFadigaDinamico } from '../core/fadiga';
import { textoNaBarra } from '../core/vidaCombate';

const golpeDoDanoRapido = (elemento, tiposDano) => ({ nivel: 'normal', elemento: elemento || '', tiposDano: normalizarTiposDano(tiposDano) });

export function aplicarDanoRapidoNaMesa({ meuNome, minhaFicha, updateFicha }, alvo, dano, elemento, nivelDominioOverride, nivelDominioAtacante, atacante, danoDeDado, danoVerdadeiro, extras = {}) {
    if (!alvo) return;
    const valorDigitado = Math.max(0, Math.floor(Number(dano)) || 0);
    if (valorDigitado <= 0) return;

    const fichaDoAlvo = alvo.nome === meuNome ? minhaFicha : alvo.ficha;
    // O cálculo inteiro (dado proporcional → Disputa de Poder → reduções em sequência + Domínio) vive em
    // core/danoRapido.js, o MESMO que alimenta a prévia do Mestre.
    const calculo = calcularDanoRapido({
        alvo, fichaDoAlvo, dano: valorDigitado, elemento, nivelDominioOverride, nivelDominioAtacante, atacante, danoDeDado, verdadeiro: danoVerdadeiro === true,
        divisorMesa: useStore.getState().divisorPoderMesa, pontosVida: getPontosVidaTotal(useStore.getState().cenario),
        fatorVida: fatorDaFicha(fichaDoAlvo),
        tiposDano: extras.tiposDano, ajuste: extras.ajuste, cenario: useStore.getState?.()?.cenario
    });
    const { disputa, valorBruto, valor, valorRaw, nivelOverride } = calculo;
    // valor/valorBruto estão na escala EXIBIDA; vida.atual/hpAtual são gravados na escala BRUTA
    // (FATOR_EXIBICAO_VITAIS maior): valorRaw já é o dano convertido (core/vitals.js > danoExibidoParaBruto).

    // ⚖️ Golpe anulado pela Disputa de Poder: só registra no feed — não mexe na Vida, não gera
    // Fadiga nem troca o "último elemento recebido" do alvo.
    if (disputa && disputa.ativa && valorBruto <= 0) {
        enviarParaFeed({ tipo: 'sistema', nome: 'SISTEMA', ...(extras.privado ? { privado: true } : {}), texto: `⚔️ O golpe${atacante && atacante.nome ? ` de ${atacante.nome}` : ''} em ${alvo.nome} não surtiu efeito!`, textoMestre: `${descreverDisputa(disputa)} (digitado: ${valorDigitado})` });
        return;
    }

    const golpe = golpeDoDanoRapido(elemento, extras.tiposDano);
    let textoEscudo = ''; let textoGatilhos = ''; let textoBarra = '';
    let vidaAntes = 0; let vidaDepois = null; // escala gravada: é o que o Reverter do arremesso devolve
    let escudosDepois; // como os escudos ficaram, se algum absorveu
    if (alvo.nome === meuNome) {
        const decisoesRapido = perguntarGatilhosDeDano(useStore.getState().minhaFicha, valor, { nome: alvo.nome, nomeEscudo: alvo.nome, golpe });
        const escolhaDoDono = criarEscolhaDoDono();
        updateFicha(f => {
            vidaAntes = Number(f.vida?.atual) || 0;
            // 🛡️ Escudos e Vida temporária absorvem antes (core/escudos.js); o que sobra vai para a Vida.
            // 🔔 Ponto único de dano na Vida (core/danoVida.js): Imunidade total, escudo e gatilhos.
            const r = aplicarDanoNaVidaDaFicha(f, valor, { nome: alvo.nome, nomeEscudo: alvo.nome, decisoes: decisoesRapido, escolher: escolhaDoDono, golpe, ...(atacante && atacante.nome === alvo.nome ? { autoInfligido: true } : {}) }); // 💥 Zenkai: dano em si mesmo não conta
            textoEscudo = r.textoEscudo; textoGatilhos = textoDosGatilhos(r);
            textoBarra = r.imune || r.anulado ? '' : textoNaBarra(r.restante, r.danoNaBarra);
            if (!f.combate) f.combate = {};
            f.combate.ultimoElementoRecebido = elemento || null;
            f.combate.ultimoElementoRecebidoNivel = nivelOverride;
            f.combate.fadigaExtra = Math.max(0, (Number(f.combate.fadigaExtra) || 0) + calcularGanhoFadigaDinamico(f));
            vidaDepois = Number(f.vida?.atual) || 0;
            escudosDepois = JSON.parse(JSON.stringify(f.escudos || []));
        });
        salvarFichaSilencioso();
    } else {
        // 🛡️ Escudos e Vida temporária do alvo absorvem antes (services/danoAlvo.js).
        const r = aplicarDanoEmPersonagem(alvo.nome, alvo.ficha, valor, valorRaw, { elemento, nivelOverride, golpe, ...(atacante && atacante.nome === alvo.nome ? { autoInfligido: true } : {}) });
        textoEscudo = r.texto;
        vidaAntes = Number(alvo.ficha?.vida?.atual) || 0;
        escudosDepois = r.escudosNovos;
        vidaDepois = Number.isFinite(r.vidaFinalBruta) ? r.vidaFinalBruta : null;
        textoBarra = r.anulado ? '' : textoNaBarra(r.sobra, r.naBarra);
        if (r.textos.length > 0) textoGatilhos = `🔔 ${r.textos.join(' · ')}`;
    }

    const textoReducao = calculo.textoReducao;
    // Com ajuste de circunstância, os números também são só do Mestre.
    const houveDisputaRapida = !!(disputa && disputa.ativa) || !!danoDeDado || !!extras.ajuste;
    const deQuem = atacante ? ` (golpe de ${atacante.nome})` : '';
    // 💥 Impacto de arremesso: a mesa vê que houve o impacto; o número (e o que o escudo absorveu) é só do Mestre.
    if (extras.soMestre) {
        enviarParaFeed({
            tipo: 'sistema', nome: 'SISTEMA',
            ...(extras.privado ? { privado: true } : {}),
            texto: `💥 ${alvo.nome} sofreu o impacto!${textoGatilhos ? ` ${textoGatilhos}` : ''}`,
            textoMestre: [`Impacto: ${valor}${textoReducao}`, textoEscudo ? `🛡️ ${textoEscudo}` : '', textoBarra].filter(Boolean).join(' | '),
        });
        return { vidaAntes, vidaDepois, escudosDepois };
    }
    // Dano que não foi o Mestre que digitou (ex.: Curto-Circuito): a mesa vê o que houve; os números são só do Mestre.
    if (extras.titulo) {
        enviarParaFeed({
            tipo: 'sistema', nome: 'SISTEMA', ...(extras.privado ? { privado: true } : {}),
            texto: `${extras.titulo}${textoGatilhos ? ` ${textoGatilhos}` : ''}`,
            textoMestre: [`Dano: ${valor} (de ${valorDigitado})${textoReducao}`, disputa && disputa.ativa ? descreverDisputa(disputa) : '', textoEscudo ? `🛡️ ${textoEscudo}` : '', textoBarra].filter(Boolean).join(' | '),
        });
        return { vidaAntes, vidaDepois, escudosDepois };
    }
    // Com Disputa de Poder o número que chegou no alvo (e o digitado) é só do Mestre.
    enviarParaFeed({
        tipo: 'sistema', nome: 'SISTEMA',
        ...(extras.privado ? { privado: true } : {}),
        texto: (houveDisputaRapida ? `⚔️ O Mestre aplicou dano em ${alvo.nome}${deQuem}!` : `⚔️ O Mestre aplicou ${valor} de dano em ${alvo.nome}${deQuem}!${textoReducao}`) + (textoEscudo ? ` 🛡️ ${textoEscudo}` : '') + (textoGatilhos ? ` ${textoGatilhos}` : '') ,
        // O número na barra revela a régua do alvo: só o Mestre lê.
        ...(houveDisputaRapida ? { textoMestre: `Aplicado: ${valor} (digitado ${valorDigitado})${textoReducao}${disputa && disputa.ativa ? ` | ${descreverDisputa(disputa)}` : ''}${textoBarra ? ` | ${textoBarra}` : ''}` } : (textoBarra ? { textoMestre: textoBarra } : {})),
    });
    return { vidaAntes, vidaDepois, escudosDepois };
}
