// ==========================================
// 🔇 SENTIDOS NA CALL — regras puras. Os estados do personagem valem na call do app:
// Mudo = o microfone fica fechado; Surdo (ou o antigo Cego/Surdo) = só ouve o Mestre.
// O Mestre nunca é calado nem ensurdecido. O chat escrito não muda.
// ==========================================
import { stacksDe, estadosEfetivos } from './condicoes.js';

export function bloqueiosDeVoz(ficha, ehMestre) {
    if (ehMestre) return { semFala: false, semAudicao: false };
    return { semFala: stacksDe(ficha, 'mudo') > 0, semAudicao: estadosEfetivos(ficha).surdo };
}

// A voz deste participante deve ficar em silêncio para mim?
export function vozSilenciada(voz, quemFalaEhMestre) {
    if (voz && voz.surdoForcado) return !quemFalaEhMestre;
    return !!(voz && voz.surdo);
}

export function avisoDeVoz(voz) {
    const frases = [];
    if (voz && voz.mudoForcado) frases.push('🤐 Mudo: ninguém te ouve na call (o chat escrito continua).');
    if (voz && voz.surdoForcado) frases.push('🔇 Surdo: na call, você só ouve o Mestre.');
    return frases;
}
