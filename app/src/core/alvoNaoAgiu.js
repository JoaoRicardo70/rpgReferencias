// ==========================================
// 🗡️ ALVO QUE AINDA NÃO AGIU — "o alvo ainda não teve um turno neste combate?" (condição `alvo_nao_agiu`, core/efeitosCondicionais.js; ex.: Assassinar).
//   Quem já teve a vez fica marcado em cenario.combates[cena].agiram (core/combateEstado.js > marcarQueAgiu), gravado junto com a passagem de turno.
//   Vale o combate da CENA ATIVA (como core/aliadosEmCampo.js e core/estadoEmCampo.js).
//   Quem ainda não entrou na ordem de iniciativa também conta como "não agiu". Sem combate ativo, sem nome ou num combate iniciado antes de essa
//   marca existir a resposta é false (falha fechada).
// ==========================================
import { aindaNaoAgiu } from './combateEstado.js';
import useStore from '../stores/useStore.js';

export function alvoAindaNaoAgiuNaMesa(nome) {
    try {
        const { cenario } = useStore.getState();
        return aindaNaoAgiu(cenario, (cenario && cenario.ativa) || 'default', nome);
    } catch (e) { return false; }
}
