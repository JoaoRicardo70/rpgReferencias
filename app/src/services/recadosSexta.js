// ==========================================
// 📨 RECADOS DA SEXTA-FEIRA — leituras/escritas no banco (regras em core/recadosSexta.js).
//   mesas/{mesaId}/sextaFeira/recados/{destino}/{push} = { de, para, texto, persona, em }
// ==========================================
import { ref, push, remove, onValue, query, limitToLast, update } from 'firebase/database';
import { db } from './firebase-config';
import { sanitizarNome } from '../stores/useStore';
import { normalizarRecado, listaDeRecados, MAX_RECADOS_ESPERANDO } from '../core/recadosSexta';

const caminho = (mesaId, nome) => `mesas/${mesaId}/sextaFeira/recados/${sanitizarNome(nome)}`;

// Grava o recado para `para`. Devolve { ok } ou { erro }.
export async function enviarRecado(mesaId, { de, para, texto, persona }) {
    if (!db || !mesaId) return { erro: 'Sem conexão com a mesa.' };
    const r = normalizarRecado({ de, para, texto, persona, em: Date.now() });
    if (!r || !sanitizarNome(para)) return { erro: 'Recado sem destinatário ou sem texto.' };
    await push(ref(db, caminho(mesaId, para)), r);
    return { ok: true };
}

// Escuta os recados de `nome`. Devolve a função de parar (cleanup do useEffect).
export function escutarRecados(mesaId, nome, aoMudar, aoErro) {
    if (!db || !mesaId || !sanitizarNome(nome)) return () => {};
    return onValue(
        query(ref(db, caminho(mesaId, nome)), limitToLast(MAX_RECADOS_ESPERANDO)),
        (snap) => aoMudar(listaDeRecados(snap.val())),
        (err) => { if (typeof aoErro === 'function') aoErro(err); },
    );
}

// Tira do banco os recados já entregues no chat.
export function apagarRecados(mesaId, nome, ids) {
    const lista = (Array.isArray(ids) ? ids : []).filter(Boolean);
    if (!db || !mesaId || !sanitizarNome(nome) || !lista.length) return Promise.resolve();
    if (lista.length === 1) return remove(ref(db, `${caminho(mesaId, nome)}/${sanitizarNome(lista[0])}`));
    const mudancas = {};
    lista.forEach((id) => { mudancas[sanitizarNome(id)] = null; });
    return update(ref(db, caminho(mesaId, nome)), mudancas);
}
