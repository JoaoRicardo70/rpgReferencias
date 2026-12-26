// 🧠 Sistema Nervoso (core/sistemaNervoso.js): cria e solta os Nervos lendo o Feed, e devolve ao dono parte da dor dos ligados. Quem age: o app do
// dono, para a própria ficha; para os NPCs, só o app do criador da mesa.
import { useEffect, useRef } from 'react';
import useStore, { sanitizarNome } from '../stores/useStore';
import { ehNpc } from '../core/tipoPersonagem';
import { sistemaNervosoDe } from '../core/sistemaNervoso';
import { estaNaLuta } from '../core/golpesNaLuta';
import { acompanharNervos, devolverDano, limparOrfas } from '../services/sistemaNervoso';

// Nada a fazer: sem ligação aberta e (fora da luta ou sem o efeito). Evita refazer a conta de cada ficha a cada entrada do Feed.
const temOEfeito = new WeakMap();
function usaNervos(ficha) {
    if (!ficha) return false;
    if (ficha.combate && ficha.combate.sistemaNervoso) return true;
    if (!estaNaLuta(ficha)) return false;
    if (!temOEfeito.has(ficha)) temOEfeito.set(ficha, !!sistemaNervosoDe(ficha));
    return temOEfeito.get(ficha);
}

export default function useSistemaNervoso() {
    const feed = useStore(s => s.feedCombate);
    const minhaFicha = useStore(s => s.minhaFicha);
    const meuNome = useStore(s => s.meuNome);
    const personagens = useStore(s => s.personagens);
    const cuidoDosNpcs = useStore(s => !!s.isMestre && !!s.userLogado && s.userLogado === s.mesaCriador);
    const processado = useRef(new Map());
    const vidas = useRef(new Map());

    useEffect(() => {
        const eu = sanitizarNome(meuNome || '');
        const npcs = cuidoDosNpcs ? Object.keys(personagens || {}).filter(n => n !== meuNome && n !== eu && ehNpc(personagens[n])) : [];
        [...(meuNome && minhaFicha?.combate?.nervos ? [meuNome] : []), ...npcs.filter(n => personagens[n].combate?.nervos)].forEach((n) => {
            try { limparOrfas(n); } catch (e) { console.error('Limpeza dos Nervos falhou', e); }
        });
        const donos = [
            ...(meuNome && usaNervos(minhaFicha) ? [meuNome] : []),
            ...npcs.filter(n => usaNervos(personagens[n])),
        ];
        donos.forEach((dono) => {
            // Um erro aqui não pode derrubar os outros efeitos de fundo.
            try { acompanharNervos(dono, feed, processado.current); devolverDano(dono, vidas.current); } catch (e) { console.error('Sistema Nervoso falhou', e); }
        });
    }, [feed, minhaFicha, meuNome, personagens, cuidoDosNpcs]);
}
