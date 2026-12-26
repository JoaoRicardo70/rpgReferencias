// 📜 Histórico de Pontos de Prestígio no Firebase (mesas/{mesa}/prestigioHistorico). A regra fica em core/prestigioHistorico.js.
import { ref, push, update, onValue, query, orderByKey, limitToLast } from 'firebase/database';
import { auth, db } from './firebase-config';
import useStore, { sanitizarNome } from '../stores/useStore';
import { montarRegistroPrestigio, motivoParaSalvar, PAGINA_HISTORICO_PRESTIGIO } from '../core/prestigioHistorico';

const caminho = (mesaId) => `mesas/${mesaId}/prestigioHistorico`;

// Conta logada: o Mestre pode estar com a ficha de um NPC aberta, então o personagem atual não serve.
function quemEstaDando() {
    let nick = '';
    try { nick = String(auth?.currentUser?.email || '').split('@')[0]; } catch (e) { /* sem conta */ }
    return nick || useStore.getState().meuNome || 'Mestre';
}

// Grava uma mudança { personagem, antes, depois }. Quem chama já conferiu que é o Mestre e NÃO deve esperar (await): sem conexão o
// push só resolve quando ela volta, e os pontos já foram dados. Se falhar, avisa na tela. Resolve com true/false.
export function registrarPrestigio(mudanca, { mesaId = useStore.getState().mesaId, origem, motivo, detalhe } = {}) {
    const personagem = sanitizarNome(mudanca?.personagem || '');
    const registro = montarRegistroPrestigio({ ...mudanca, personagem, por: quemEstaDando(), ts: Date.now(), origem, motivo, detalhe });
    if (!registro) return Promise.resolve(true);
    const falhou = (e) => {
        console.warn('Histórico de Prestígio: falha ao gravar', e && e.code ? e.code : e);
        useStore.getState().adicionarAviso?.(`Os pontos de ${personagem} mudaram, mas o histórico não foi gravado.`, 'alerta');
        return false;
    };
    if (!db || !mesaId) return Promise.resolve(falhou('sem conexão com a mesa'));
    try { return Promise.resolve(push(ref(db, caminho(mesaId)), registro)).then(() => true, falhou); } catch (e) { return Promise.resolve(falhou(e)); }
}

// Acompanha os últimos `limite` registros. Devolve a função que para de acompanhar.
export function acompanharHistoricoPrestigio(callback, limite = PAGINA_HISTORICO_PRESTIGIO, aoFalhar) {
    const { mesaId, isMestre } = useStore.getState();
    if (!db || !mesaId || !isMestre) return () => {};
    return onValue(query(ref(db, caminho(mesaId)), orderByKey(), limitToLast(limite)), (s) => callback(s.val() || {}), (e) => aoFalhar?.(e));
}

// Muda só o motivo e o detalhe de um registro (os números nunca mudam).
export async function mudarMotivoPrestigio(id, dados) {
    const { mesaId, isMestre } = useStore.getState();
    if (!db || !mesaId || !isMestre || !id) return false;
    try { await update(ref(db, `${caminho(mesaId)}/${id}`), motivoParaSalvar(dados)); return true; } catch (e) { return false; }
}
