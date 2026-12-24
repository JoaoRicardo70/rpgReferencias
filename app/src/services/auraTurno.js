// 🌩️ Aplica as Auras por turno (core/auraTurno.js) em quem está começando o turno. Chamado pelo início de turno do Mapa, no app de quem
// passou o turno: um app só, então cada aura age uma vez (dois apps passando o MESMO turno juntos repetiriam o início de turno inteiro).
// O início de turno acabou de gravar a ficha do alvo e o Firebase atualiza o store na mesma hora: cada leitura aqui já vem fresca.
import useStore, { sanitizarNome } from '../stores/useStore';
import { enviarParaFeed, salvarCamposPersonagem, salvarFichaSilencioso } from './firebase-sync';
import { aplicarEfeitosDaHabilidade, motivoNaoAgredir } from './habilidadesEfeitos';
import { aurasSobre } from '../core/auraTurno';
import { habilidadeDoItem } from '../core/usoDireto';
import { aplicarRoubadoNoRascunho, resolverAoAcertarNoAlvo } from '../core/aoAcertar';
import { temImunidadeTotal } from '../core/gatilhosAplicar';
import { habilidadeEhSecreta } from '../core/habilidadesPoder';
import { ocultoPara } from '../core/invocacao';
import { bloqueioPorImunidade } from '../core/marcas';

const fichaDe = (st, nome) => (nome === st.meuNome ? st.minhaFicha : (st.personagens || {})[nome]);

// Tira a energia do alvo e, com `roubar`, entrega ao dono. Devolve a frase do Feed ('' se nada saiu).
function drenar(alvo, dono, dreno, poder) {
    const st = useStore.getState();
    const ficha = fichaDe(st, alvo);
    if (!ficha || temImunidadeTotal(ficha) || motivoNaoAgredir(dono, alvo, false) || bloqueioPorImunidade(ficha, poder.marcas, alvo)) return '';
    const r = resolverAoAcertarNoAlvo([{ tipo: 'drenarEnergiaAlvo', modo: 'percMax', valor: dreno.pct, energia: dreno.energia, ...(dreno.roubar ? { roubar: true } : {}) }], ficha);
    const caminho = `${dreno.energia}/atual`;
    if (!Number.isFinite(r.campos[caminho])) return '';
    if (alvo === st.meuNome) { st.updateFicha((f) => { f[dreno.energia].atual = r.campos[caminho]; }); salvarFichaSilencioso(); } else salvarCamposPersonagem(alvo, r.campos);
    if (r.roubado) {
        if (dono === st.meuNome) { st.updateFicha((f) => { aplicarRoubadoNoRascunho(f, r.roubado); }); salvarFichaSilencioso(); } else {
            const copia = JSON.parse(JSON.stringify(fichaDe(st, dono)));
            if (aplicarRoubadoNoRascunho(copia, r.roubado).length > 0) salvarCamposPersonagem(dono, { [caminho]: copia[dreno.energia].atual });
        }
    }
    return `🕳️ perdeu ${dreno.pct}% de ${dreno.energia}${dreno.roubar ? ' para o dono da aura' : ''}`;
}

export function aplicarAurasNoTurno(nome, cenaId) {
    const st = useStore.getState();
    const fichas = { ...(st.personagens || {}) };
    // A minha é a do store; a cópia dela em `personagens` (chave sanitizada) sai para a mesma aura não agir duas vezes.
    if (st.meuNome && st.minhaFicha) { delete fichas[sanitizarNome(st.meuNome)]; fichas[st.meuNome] = st.minhaFicha; }
    aurasSobre(nome, fichas, st.cenario, cenaId).forEach(({ dono, poder, aura }) => {
        try {
            const textos = []; const textosMestre = [];
            if (aura.efeitos) {
                // A aura nunca cai no dono, então a ficha dele não é gravada por aqui (a de outro jogador iria inteira para o servidor).
                const usuario = { nome: dono, comoMestre: false, updateFicha: () => {}, salvar: () => {} };
                const hab = habilidadeDoItem({ ...poder, direto: aura.efeitos });
                const r = aplicarEfeitosDaHabilidade({ hab, poder, alvos: [nome], usuario, semArremesso: true });
                textos.push(...r.textos); textosMestre.push(...r.textosMestre);
            }
            if (aura.dreno) { const t = drenar(nome, dono, aura.dreno, poder); if (t) textos.push(t); }
            if (textos.length === 0) return;
            // Dono oculto no Mapa ou Habilidade secreta: só o Mestre lê de quem é.
            const segredo = habilidadeEhSecreta(poder) || ocultoPara({ nome: dono, ficha: fichaDe(st, dono), tokensOcultos: st.cenario && st.cenario.tokensOcultos });
            if (segredo) textosMestre.unshift(`${poder.nome}, de ${dono}`);
            enviarParaFeed({ tipo: 'sistema', nome: 'SISTEMA', ts: Date.now(), texto: `🌩️ ${nome} começa o turno dentro de ${segredo ? 'uma aura' : `${poder.nome}, a aura de ${dono}`}: ${textos.join(' · ')}`, ...(textosMestre.length ? { textoMestre: textosMestre.join(' · ') } : {}) });
        } catch (e) { console.error('Aura por turno falhou', e); }
    });
}
