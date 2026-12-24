// ==========================================
// 🔔 DISPARAR EVENTOS DE GATILHO com o contexto do app (cena da mesa, store, Firebase).
// A lógica é de core/gatilhosAplicar.js > dispararEventoNaFicha. Aqui só se decide em QUAL ficha rodar e como gravar:
//   - minha ficha: dentro de updateFicha + salvarFichaSilencioso (debounce);
//   - ficha de OUTRO jogador: sobre uma cópia da ficha mais fresca do store, gravando só os caminhos tocados (salvarCamposPersonagem).
// Sem gatilhos que casem nada é gravado.
// ==========================================
import useStore from '../stores/useStore';
import { salvarFichaSilencioso, salvarCamposPersonagem } from './firebase-sync';
import { coletarGatilhos } from '../core/gatilhos';
import { dispararEventoNaFicha, camposParaGravar, temImunidadeTotal } from '../core/gatilhosAplicar';
import { cenaAtualDaMesa, aplicarDanoNaVidaDaFicha, criarEscolhaDoDono } from './danoVida';
import { aplicarDanoEmPersonagem } from './danoAlvo';
import { aplicarEstadoComDuracao, sortearDuracao, rotuloDuracao } from '../core/duracaoEstados';
import { nomeDoEstado } from '../core/condicoes';
import { imuneAoEstado } from '../core/efeitosCondicionais';
import { somarBuffTemporario } from '../core/suporte';
import { alvoDoGatilhoPorNome, alvoDoGatilhoPorItem, usaCondicaoDeAlvo } from './alvoDoGatilho';
import { danoExibidoParaBruto } from '../core/vitals';
import { combateAtivo as combateAtivoNoCenario } from '../core/combateEstado';
import { aprovarGanhosPermanentesLigado } from '../core/aprovacaoPermanente';

// Congelado: ninguém altera este objeto compartilhado (os chamadores só leem).
const SEM_EFEITO = Object.freeze({ textos: Object.freeze([]), caminhos: Object.freeze([]), chaves: Object.freeze([]), disparou: false });

// ✅ Modo do fimDeLuta para os ganhos permanentes (core/aprovacaoPermanente.js). Decisão explícita do Mestre (ctx.permanente) vale sempre. Sem ela:
// opção desligada = 'converter' (como antes); ligada = 'adiar' se a cena tem combate ativo (o Mestre decide ao encerrar) ou 'limpar' (sem combate).
function ctxDoFim(evento, ctx) {
    if (evento.tipo !== 'fimDeLuta' || (ctx && ctx.permanente)) return ctx;
    const cen = useStore.getState().cenario;
    if (!aprovarGanhosPermanentesLigado(cen)) return ctx;
    return { ...ctx, permanente: combateAtivoNoCenario(cen, (ctx && ctx.cenaId) || cenaAtualDaMesa()) ? 'adiar' : 'limpar' };
}

// Na MINHA ficha. Devolve { textos } (frases para o feed).
export function dispararEventoMeu(evento, ctx = {}) {
    const st = useStore.getState();
    if (!st.minhaFicha || typeof st.updateFicha !== 'function') return SEM_EFEITO;
    try {
        const sempre = evento.tipo === 'fimDeLuta';
        if (!sempre && coletarGatilhos(st.minhaFicha).length === 0) return SEM_EFEITO;
        let r = SEM_EFEITO;
        const escolhaDoDono = criarEscolhaDoDono();
        st.updateFicha((ficha) => { r = dispararEventoNaFicha(ficha, evento, { cenaId: cenaAtualDaMesa(), nome: st.meuNome, escolher: escolhaDoDono, ...ctxDoFim(evento, ctx) }); });
        if (r.disparou || r.caminhos.length > 0) salvarFichaSilencioso();
        return r;
    } catch (e) { console.error('Gatilho falhou', e); return SEM_EFEITO; }
}

// Na ficha de OUTRO personagem (ou na minha, se o nome for o meu). Usa a ficha mais fresca do store e grava só os caminhos tocados.
export function dispararEventoEmPersonagem(nome, evento, ctx = {}) {
    const st = useStore.getState();
    if (!nome) return SEM_EFEITO;
    if (nome === st.meuNome) return dispararEventoMeu(evento, ctx);
    const fresca = (st.personagens || {})[nome];
    if (!fresca) return SEM_EFEITO;
    try {
        const sempre = evento.tipo === 'fimDeLuta';
        if (!sempre && coletarGatilhos(fresca).length === 0) return SEM_EFEITO;
        const clone = JSON.parse(JSON.stringify(fresca));
        const r = dispararEventoNaFicha(clone, evento, { cenaId: cenaAtualDaMesa(), nome, ...ctxDoFim(evento, ctx) });
        if (r.caminhos.length > 0) salvarCamposPersonagem(nome, camposParaGravar(clone, r.caminhos));
        return r;
    } catch (e) { console.error('Gatilho falhou', e); return SEM_EFEITO; }
}

const ROTULO_DEBUFF = { evasiva: 'Evasiva', resistencia: 'Resistência', acerto: 'Acerto', cd: 'CD' };

// 🔔 estadoNoAtacante / debuffNoAtacante: muda o rascunho da ficha do atacante e devolve { texto, campos (tocados) }.
function mexerNoAtacante(ficha, nome, e) {
    const fonte = e.gatilhoNome || 'Gatilho';
    if (temImunidadeTotal(ficha)) return { texto: `${nome} está com Imunidade total: ${fonte} não surtiu efeito`, campos: [] };
    if (e.tipo === 'debuffNoAtacante') {
        const rotulo = ROTULO_DEBUFF[e.atributo] || e.atributo;
        const nomeBuff = `Enfraquecido (${rotulo})`;
        ficha.buffsTemporarios = somarBuffTemporario(ficha.buffsTemporarios, { id: `gt_${Date.now()}_${Math.floor(Math.random() * 1e6)}`, nome: nomeBuff, fonte, efeitos: [{ nome: nomeBuff, atributo: e.atributo, propriedade: 'base', valor: -e.valor }], duracao: e.duracao, duracaoModo: 'turnos' });
        return { texto: `${fonte}: ${nome} com -${e.valor} de ${rotulo} por ${e.duracao} turno(s)`, campos: ['buffsTemporarios'] };
    }
    if (imuneAoEstado(ficha, e.estado)) return { texto: `${fonte}: ${nome} é imune a ${nomeDoEstado(e.estado)}`, campos: [] };
    const duracao = e.duracao === undefined ? null : sortearDuracao(e.duracao);
    aplicarEstadoComDuracao(ficha, e.estado, e.stacks, fonte, duracao);
    return { texto: `${fonte}: ${nome} ficou com ${e.stacks}x ${nomeDoEstado(e.estado)}${duracao ? ` (${rotuloDuracao(duracao)})` : ''}`, campos: ['condicoes', 'duracaoEstados'] };
}

function aplicarNoAtacante(e) {
    const nome = e.atacante && e.atacante.nome;
    if (!nome) return [];
    const st = useStore.getState();
    let r = null;
    if (nome === st.meuNome) {
        st.updateFicha((f) => { r = mexerNoAtacante(f, nome, e); });
        salvarFichaSilencioso();
    } else {
        const fresca = (st.personagens || {})[nome];
        if (!fresca) return [];
        const clone = JSON.parse(JSON.stringify(fresca));
        r = mexerNoAtacante(clone, nome, e);
        if (r.campos.length > 0) salvarCamposPersonagem(nome, camposParaGravar(clone, r.campos));
    }
    return r ? [r.texto] : [];
}

// Efeitos de gatilhos em OUTRA ficha (`externos` de aplicarDanoNaVida / dispararEvento...): estadoNoAtacante, debuffNoAtacante e 'danoNoAtacante' (dano pelo ponto único de dano do atacante:
// God Mode dele zera, escudo dele absorve, gatilhos dele podem disparar). Atacante sem ficha (desconhecido) é ignorado com aviso. Devolve textos do feed.
export function aplicarExternosDeGatilhos(externos) {
    const textos = [];
    (Array.isArray(externos) ? externos : []).forEach((e) => {
        if (e && (e.tipo === 'estadoNoAtacante' || e.tipo === 'debuffNoAtacante')) {
            try { textos.push(...aplicarNoAtacante(e)); } catch (err) { console.error('Efeito externo de gatilho falhou', err); }
            return;
        }
        if (!e || e.tipo !== 'danoNoAtacante') return;
        const nome = e.atacante && e.atacante.nome;
        const dano = Math.floor(Number(e.dano) || 0);
        if (!nome || dano <= 0) return;
        try {
            const st = useStore.getState();
            if (nome === st.meuNome) {
                let r = null; const escolhaDoDono = criarEscolhaDoDono();
                st.updateFicha((f) => { if (f.vida) r = aplicarDanoNaVidaDaFicha(f, dano, { nome, nomeEscudo: nome, escolher: escolhaDoDono }); });
                salvarFichaSilencioso();
                textos.push(r && r.imune ? `${nome} está com Imunidade total: o dano devolvido não surtiu efeito` : `${nome} sofreu ${dano.toLocaleString('pt-BR')} de dano devolvido por ${e.gatilhoNome || 'um gatilho'}`);
                if (r && r.textos.length > 0 && !r.imune) r.textos.forEach(t => textos.push(t));
                return;
            }
            const fresca = (st.personagens || {})[nome];
            if (!fresca || !fresca.vida) { textos.push(`${e.gatilhoNome || 'Gatilho'}: ${nome} não tem ficha, o dano devolvido foi ignorado`); return; }
            const r = aplicarDanoEmPersonagem(nome, fresca, dano, danoExibidoParaBruto(dano), {});
            textos.push(r.texto || `${nome} sofreu ${dano.toLocaleString('pt-BR')} de dano devolvido por ${e.gatilhoNome || 'um gatilho'}`);
            r.textos.forEach(t => textos.push(`${nome}: ${t}`));
        } catch (err) { console.error('Efeito externo de gatilho falhou', err); }
    });
    return textos;
}

// Frase única para o feed ('' se nada disparou).
export const textoDosEventos = (r) => (r && r.textos && r.textos.length > 0 ? `🔔 ${r.textos.join(' · ')}` : '');

// Depois de um teste de acerto: `errou` para quem atacou (se TODOS os alvos escaparam) e `inimigoErrou` para cada alvo-personagem
// que escapou. `alvos` = itens de resolverAcertoNoAlvo ({ nome, acertou, alvoId? }). `atacanteSouEu`: false quando o Mestre age por um NPC.
// Devolve as frases (feed). Sem gatilhos nada é gravado.
export function dispararResultadoDoAcerto(alvos, { atacanteSouEu = true, nomeAtacante = '' } = {}) {
    const textos = [];
    const lista = Array.isArray(alvos) ? alvos : [];
    if (lista.length === 0) return textos;
    const st = useStore.getState();
    if (atacanteSouEu && lista.every(a => a && a.acertou === false)) {
        dispararEventoMeu({ tipo: 'errou', falhaCritica: lista.some(a => a.natural === 1) }, { nome: st.meuNome, alvo: usaCondicaoDeAlvo(st.minhaFicha) ? alvoDoGatilhoPorItem(lista[0]) : null }).textos.forEach(t => textos.push(t));
    }
    lista.forEach((a) => {
        if (!a || a.acertou !== false) return;
        const id = String(a.alvoId || '');
        // Com alvoId, só 'pj:Nome' é personagem; sem alvoId, pelo nome.
        const nome = id ? (id.startsWith('pj:') ? id.slice(3) : '') : (((st.personagens || {})[a.nome] || a.nome === st.meuNome) ? a.nome : '');
        if (!nome || nome === nomeAtacante) return;
        const atacante = nomeAtacante === st.meuNome || (st.personagens || {})[nomeAtacante] ? { atacante: { nome: nomeAtacante } } : {};
        const r = dispararEventoEmPersonagem(nome, { tipo: 'inimigoErrou', falhaCritica: a.natural === 1 }, { ...atacante, alvo: usaCondicaoDeAlvo(nome === st.meuNome ? st.minhaFicha : (st.personagens || {})[nome]) ? alvoDoGatilhoPorNome(nomeAtacante) : null });
        r.textos.forEach(t => textos.push(`${nome}: ${t}`));
        aplicarExternosDeGatilhos(r.externos).forEach(t => textos.push(t));
    });
    return textos;
}
