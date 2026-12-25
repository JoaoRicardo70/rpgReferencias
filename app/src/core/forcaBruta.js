// ==========================================
// 💪 FORÇA BRUTA — o Poder deste golpe é "muito superior" ao do alvo? Mesmo degrau do Arremesso automático (o dobro ou mais).
// Sem Poder para comparar, não é.
// ==========================================
import { getPoderParaDisputa, getPoderDoAlvo } from './disputaPoder.js';
import { golpeEquipado } from './classesMecanicas.js';
import { vantagemDePoder } from './arremessoAutomatico.js';

export function poderMuitoSuperior(fichaAtacante, alvo, divisorPoderMesa) {
    if (!fichaAtacante || !alvo) return false;
    return vantagemDePoder(getPoderParaDisputa(fichaAtacante, divisorPoderMesa, { ...golpeEquipado(fichaAtacante), alvo }), getPoderDoAlvo(alvo)) >= 2;
}
