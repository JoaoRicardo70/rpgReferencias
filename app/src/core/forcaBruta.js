// ==========================================
// 💪 FORÇA BRUTA — o Poder deste golpe é "muito superior" ao do alvo? Mesmo degrau do Arremesso automático (o dobro ou mais).
// Sem Poder para comparar, não é.
// ==========================================
import { getPoderParaDisputa, getPoderDoAlvo, calcularDisputaPoder } from './disputaPoder.js';
import { golpeEquipado, limitePoderDoGolpe } from './classesMecanicas.js';
import { vantagemDePoder } from './arremessoAutomatico.js';

export function poderMuitoSuperior(fichaAtacante, alvo, divisorPoderMesa) {
    if (!fichaAtacante || !alvo) return false;
    const golpe = golpeEquipado(fichaAtacante);
    const disputa = calcularDisputaPoder(getPoderParaDisputa(fichaAtacante, divisorPoderMesa, { ...golpe, alvo }), getPoderDoAlvo(alvo), limitePoderDoGolpe(fichaAtacante, golpe));
    return disputa.ativa && vantagemDePoder(disputa.poderDeForca ?? disputa.poderAtacante, disputa.poderDefensor) >= 2;
}
