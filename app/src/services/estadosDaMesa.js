// ==========================================
// 🧪 Mantém em dia o catálogo das condições criadas no Compêndio (core/estadosDaMesa.js). Escuta o store fora do React, antes de
// qualquer tela redesenhar: quando a mesa muda uma condição, seletores e contas já leem a versão nova.
// ==========================================
import useStore from '../stores/useStore';
import { registrarEstadosDaMesa } from '../core/condicoes';

const daFicha = (f) => (f && f.compendioOverrides && f.compendioOverrides.condicoes) || null;

// A mesma mescla do Compêndio: todas as fichas da mesa e, por cima, a minha.
export function condicoesDoCompendio({ personagens, minhaFicha } = {}) {
    return [...Object.values(personagens || {}), minhaFicha].reduce((tudo, f) => ({ ...tudo, ...(daFicha(f) || {}) }), {});
}

let ultimo = '{}';
export function sincronizarEstadosDaMesa(estado) {
    const condicoes = condicoesDoCompendio(estado);
    const chave = JSON.stringify(condicoes);
    if (chave === ultimo) return false;
    ultimo = chave;
    registrarEstadosDaMesa(condicoes);
    return true;
}

// Liga a escuta (uma vez, no app). Devolve como desligar.
export function ligarEstadosDaMesa() {
    sincronizarEstadosDaMesa(useStore.getState());
    return useStore.subscribe((s, antes) => {
        if (antes && s.personagens === antes.personagens && daFicha(s.minhaFicha) === daFicha(antes.minhaFicha)) return;
        sincronizarEstadosDaMesa(s);
    });
}
