// 🌩️ Aplica as Auras por turno (core/auraTurno.js) em quem está começando o turno. Chamado pelo início de turno do Mapa, no app de quem
// passou o turno: um app só, então cada aura age uma vez (dois apps passando o MESMO turno juntos repetiriam o início de turno inteiro).
// O início de turno acabou de gravar a ficha do alvo e o Firebase atualiza o store na mesma hora: cada leitura aqui já vem fresca.
import useStore, { sanitizarNome } from '../stores/useStore';
import { enviarParaFeed, salvarCamposPersonagem, salvarFichaAlvoSilencioso, salvarFichaSilencioso } from './firebase-sync';
import { aplicarEfeitosDaHabilidade, motivoNaoAgredir } from './habilidadesEfeitos';
import { alvosNaAura, aurasSobre, normalizarAura } from '../core/auraTurno';
import { alternarAcao, getAcoesExibicao, getCreditoAcaoSegurada, resolverTipoAGastar } from '../core/acoes';
import { habilidadeDoItem } from '../core/usoDireto';
import { motivoItemAnulado } from '../core/anulacao';
import { desligarPoderNoRascunho } from '../core/custoPorTurno';
import { ajustarAoAcertarPelaEnergia } from '../core/efeitoEnergia';
import { separarEnergias } from '../core/energiaEscondida';
import { energiasDaHabilidade } from '../core/modoLogia';
import { aplicarRoubadoNoRascunho, resolverAoAcertarNoAlvo } from '../core/aoAcertar';
import { temImunidadeTotal } from '../core/gatilhosAplicar';
import { habilidadeEhSecreta } from '../core/habilidadesPoder';
import { ocultoPara } from '../core/invocacao';
import { bloqueioPorImunidade } from '../core/marcas';

const fichaDe = (st, nome) => (nome === st.meuNome ? st.minhaFicha : (st.personagens || {})[nome]);

// Tira a energia do alvo e, com `roubar`, entrega ao dono. Devolve a frase do Feed ('' se nada saiu). A energia da aura muda a força do
// dreno (core/efeitoEnergia.js); o aviso disso entra em `avisosEnergia`.
function drenar(alvo, dono, dreno, poder, { avisosEnergia, textosMestre }) {
    const st = useStore.getState();
    const ficha = fichaDe(st, alvo);
    if (!ficha || temImunidadeTotal(ficha) || motivoNaoAgredir(dono, alvo, false) || bloqueioPorImunidade(ficha, poder.marcas, alvo)) return '';
    const energias = alvo === dono ? [] : energiasDaHabilidade(habilidadeDoItem({ ...poder, direto: {} }), poder, true);
    const ajuste = ajustarAoAcertarPelaEnergia([{ tipo: 'drenarEnergiaAlvo', modo: 'percMax', valor: dreno.pct, energia: dreno.energia, ...(dreno.roubar ? { roubar: true } : {}) }], {
        energias, fichaAlvo: ficha, nomeAlvo: alvo, cenario: st.cenario, oculta: habilidadeEhSecreta(poder) || separarEnergias(fichaDe(st, dono), energias).escondidas.length > 0,
    });
    const r = resolverAoAcertarNoAlvo(ajuste.entradas, ficha);
    const caminho = `${dreno.energia}/atual`;
    if (!Number.isFinite(r.campos[caminho])) return '';
    avisosEnergia.push(...ajuste.avisos);
    if (alvo === st.meuNome) { st.updateFicha((f) => { f[dreno.energia].atual = r.campos[caminho]; }); salvarFichaSilencioso(); } else salvarCamposPersonagem(alvo, r.campos);
    if (r.roubado) {
        if (dono === st.meuNome) { st.updateFicha((f) => { aplicarRoubadoNoRascunho(f, r.roubado); }); salvarFichaSilencioso(); } else {
            const copia = JSON.parse(JSON.stringify(fichaDe(st, dono)));
            if (aplicarRoubadoNoRascunho(copia, r.roubado).length > 0) salvarCamposPersonagem(dono, { [caminho]: copia[dreno.energia].atual });
        }
    }
    // Com a energia mudando o dreno, o número denunciaria isso: vai só para o Mestre.
    const pct = `${Math.round(ajuste.entradas[0].valor * 10) / 10}%`;
    if (ajuste.avisos.length > 0) textosMestre.push(`${alvo}: dreno de ${pct}`);
    return `🕳️ perdeu ${ajuste.avisos.length > 0 ? '' : `${pct} de `}${dreno.energia}${dreno.roubar ? ' para o dono da aura' : ''}`;
}

// Todas as fichas da mesa. A minha é a do store; a cópia dela em `personagens` (chave sanitizada) sai para a mesma aura não agir duas vezes.
function fichasDaMesa(st) {
    const fichas = { ...(st.personagens || {}) };
    if (st.meuNome && st.minhaFicha) { delete fichas[sanitizarNome(st.meuNome)]; fichas[st.meuNome] = st.minhaFicha; }
    return fichas;
}

// Uma aura agindo em um alvo. `quando`: 'começa o turno dentro de' | 'é pego por' | 'está dentro de'.
function agirNoAlvo(nome, { dono, poder, aura }, quando) {
    const st = useStore.getState();
    try {
        const textos = []; const textosMestre = []; const avisosEnergia = [];
        if (aura.efeitos) {
            // A aura nunca cai no dono, então a ficha dele não é gravada por aqui (a de outro jogador iria inteira para o servidor).
            const usuario = { nome: dono, comoMestre: false, updateFicha: () => {}, salvar: () => {} };
            const hab = habilidadeDoItem({ ...poder, direto: aura.efeitos });
            const r = aplicarEfeitosDaHabilidade({ hab, poder, alvos: [nome], usuario, semArremesso: true });
            textos.push(...r.textos); textosMestre.push(...r.textosMestre); avisosEnergia.push(...(r.avisosEnergia || []));
        }
        if (aura.dreno) { const t = drenar(nome, dono, aura.dreno, poder, { avisosEnergia, textosMestre }); if (t) textos.push(t); }
        if (textos.length === 0) return;
        // Dono oculto no Mapa ou Habilidade secreta: só o Mestre lê de quem é.
        const segredo = habilidadeEhSecreta(poder) || ocultoPara({ nome: dono, ficha: fichaDe(st, dono), tokensOcultos: st.cenario && st.cenario.tokensOcultos });
        if (segredo) textosMestre.unshift(`${poder.nome}, de ${dono}`);
        // Alvo com o token oculto pelo Mestre: a linha inteira é só dele (o nome no Feed denunciaria quem está ali).
        const alvoOculto = ocultoPara({ nome, ficha: fichaDe(st, nome), tokensOcultos: st.cenario && st.cenario.tokensOcultos });
        enviarParaFeed({ ...(alvoOculto ? { privado: true } : {}), ...(avisosEnergia.length > 0 ? { avisosEnergia } : {}), tipo: 'sistema', nome: 'SISTEMA', ts: Date.now(), texto: `🌩️ ${nome} ${quando} ${segredo ? `uma ${aura.fixa ? 'área' : 'aura'}` : `${poder.nome}, a ${aura.fixa ? 'área' : 'aura'} de ${dono}`}: ${textos.join(' · ')}`, ...(textosMestre.length ? { textoMestre: textosMestre.join(' · ') } : {}) });
    } catch (e) { console.error('Aura por turno falhou', e); }
}

export function aplicarAurasNoTurno(nome, cenaId) {
    const st = useStore.getState();
    aurasSobre(nome, fichasDaMesa(st), st.cenario, cenaId).forEach(a => agirNoAlvo(nome, a, 'começa o turno dentro de'));
}

// 📍 Área fixa que acabou de abrir com `aoAbrir`: age uma vez em quem já está dentro (hooks/useAurasNoChao.js).
export function aplicarAuraAoAbrir(dono, poder) {
    const st = useStore.getState();
    const aura = normalizarAura(poder && poder.auraTurno);
    if (!aura || !aura.aoAbrir) return [];
    const alvos = alvosNaAura(dono, poder.id, fichasDaMesa(st), st.cenario);
    alvos.forEach(n => agirNoAlvo(n, { dono, poder, aura }, 'é pego por'));
    return alvos;
}

// 💥 Detonar uma área fixa (a minha, ou a do NPC `nome` aberto pelo Mestre): gasta a Ação, desliga o item (a área some) e age em quem está dentro.
// Devolve { ok, motivo?, alvos? }.
export function detonarAura(poderId, nome = '') {
    const st = useStore.getState();
    const propria = !nome || nome === st.meuNome;
    const dono = propria ? st.meuNome : nome;
    const ficha = fichaDe(st, dono);
    const poder = ((ficha && ficha.poderes) || []).find(p => p && String(p.id) === String(poderId));
    const aura = normalizarAura(poder && poder.auraTurno);
    if (!poder || !poder.ativa || !aura || aura.age !== 'detonar') return { ok: false, motivo: 'Ligue a Habilidade antes de detonar.' };
    const anulada = motivoItemAnulado(ficha, 'poderes', poder);
    if (anulada) return { ok: false, motivo: anulada };
    if (!poder.auraNoChao) return { ok: false, motivo: 'A área ainda não está no Mapa: coloque o seu personagem na cena.' };
    const emCombate = Number(ficha.iniciativa) > 0;
    const acao = emCombate && aura.acaoDetonar ? resolverTipoAGastar(ficha, aura.acaoDetonar) : '';
    if (acao && getAcoesExibicao(ficha)[acao].atual + (acao === 'padrao' ? getCreditoAcaoSegurada(ficha) : 0) <= 0) return { ok: false, motivo: `Sem ${acao === 'bonus' ? 'Ação Bônus' : 'Ação'} para detonar.` };
    // Quem está dentro é visto ANTES de a área sumir; a cópia do item segue com o lugar gravado.
    const alvos = alvosNaAura(dono, poderId, fichasDaMesa(st), st.cenario);
    const copia = JSON.parse(JSON.stringify(poder));
    st.updateFichaAlvo(dono, (f) => {
        if (acao) alternarAcao(f, acao, true);
        desligarPoderNoRascunho(f, poderId);
        const p = (f.poderes || []).find(x => x && String(x.id) === String(poderId));
        if (p) { delete p.auraNoChao; delete p.auraAlvo; }
    });
    if (propria) salvarFichaSilencioso(); else salvarFichaAlvoSilencioso(dono);
    const segredo = habilidadeEhSecreta(poder) || ocultoPara({ nome: dono, ficha, tokensOcultos: st.cenario && st.cenario.tokensOcultos });
    // Só conta quem está à vista: dizer "ninguém" (ou deixar de dizer) não pode denunciar um token oculto.
    const aVista = alvos.filter(n => !ocultoPara({ nome: n, ficha: fichaDe(st, n), tokensOcultos: st.cenario && st.cenario.tokensOcultos }));
    if (!segredo) enviarParaFeed({ tipo: 'sistema', nome: 'SISTEMA', ts: Date.now(), texto: `💥 ${dono} detonou ${poder.nome}${aVista.length ? '' : ', mas não havia ninguém à vista na área'}.` });
    alvos.forEach(n => agirNoAlvo(n, { dono, poder: copia, aura }, 'está dentro de'));
    return { ok: true, alvos };
}
