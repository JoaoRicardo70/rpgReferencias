// ==========================================
// 📍 "OLHEM AQUI" — grava o ping de quem marcou em cenario.pings[nome] (core/ping3D.js monta e limita).
// Só o caminho do próprio ping vai para o Firebase (salvarCaminhosDoCenario), no máximo um a cada
// INTERVALO_ENTRE_PINGS: ninguém sobrescreve o ping de outro e a cota não estoura.
// ==========================================
import useStore, { sanitizarNome } from '../stores/useStore';
import { salvarCaminhosDoCenario } from './firebase-sync';
import { criarPing, podePingar } from '../core/ping3D';

let ultimoPingEm = -Infinity;

// Marca a casa (x, y) na altura z (metros) da cena. Devolve o ping gravado, ou null (cedo demais, sem nome...).
export function enviarPing({ x, y, z = 0, cenaId } = {}) {
    const st = useStore.getState();
    const autor = st.meuNome;
    const chave = sanitizarNome(autor);
    const agora = Date.now();
    if (!chave || !podePingar(ultimoPingEm, agora)) return null;
    const ping = criarPing({ autor, cenaId: cenaId || st.cenario?.ativa || 'default', x, y, z, agora });
    if (!ping) return null;
    ultimoPingEm = agora;
    Promise.resolve(salvarCaminhosDoCenario({ [`pings/${chave}`]: ping })).catch(() => {});
    return ping;
}

// Exceção consciente à regra do debounce de 500 ms: o ping é um clique só (debounce atrasaria/juntaria avisos); o
// limite de um a cada 1,5 s e o caminho minúsculo já protegem a cota.
// Só para os testes: esquece o último ping.
export function _reiniciarPing() { ultimoPingEm = -Infinity; }
