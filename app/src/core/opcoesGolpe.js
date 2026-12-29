// ==========================================
// ⚙️ OPÇÕES DO GOLPE NO ATALHO DO MAPA
//
// Os atalhos de ataque do Mapa (Ataques Salvos) rodam com a configuração que foi salva. Esta janelinha deixa mudar, SÓ naquele golpe:
//   - Energia: qual energia paga a combustão (Mana/Aura/Chakra/Corpo) em vez da salva;
//   - Débito: debitar ou não a energia da ficha;
//   - Conjurar como Poder: ligar/desligar (só onde a ficha tem a capacidade e a habilidade não é vetada, core/custoPoder.js).
// Nada disso é gravado no ataque salvo: vale só para este disparo.
// ==========================================
import { limitarPercCusto, podeConjurarComoPoder, limitarPercComoPoder, getMargemCusto } from './custoPoder.js';
import { gravarEnergiaNaTecnica } from './energiaTecnica.js';

export const ENERGIAS_GOLPE = ['mana', 'aura', 'chakra', 'corpo'];
export const ROTULO_ENERGIA_GOLPE = { mana: 'Mana', aura: 'Aura', chakra: 'Chakra', corpo: 'Corpo' };

// energia: 'padrao' (a do ataque salvo) | uma de ENERGIAS_GOLPE. debitar: false = não gasta energia nenhuma.
// comoPoder: 'padrao' (como salvo) | 'sim' | 'nao'. percComoPoder: % do benefício (vazio = máximo da habilidade).
export const OPCOES_GOLPE_PADRAO = { energia: 'padrao', debitar: true, comoPoder: 'padrao', percComoPoder: undefined };

export function normalizarOpcoesGolpe(o) {
    const base = { ...OPCOES_GOLPE_PADRAO, ...(o && typeof o === 'object' ? o : {}) };
    const energia = base.energia === 'padrao' || ENERGIAS_GOLPE.includes(base.energia) ? base.energia : 'padrao';
    const comoPoder = ['padrao', 'sim', 'nao'].includes(base.comoPoder) ? base.comoPoder : 'padrao';
    const perc = parseFloat(base.percComoPoder);
    return { energia, debitar: base.debitar !== false, comoPoder, percComoPoder: Number.isFinite(perc) ? perc : undefined };
}

// As opções mudam alguma coisa em relação ao ataque como foi salvo?
export function opcoesMudamGolpe(o) {
    const n = normalizarOpcoesGolpe(o);
    return n.energia !== 'padrao' || n.debitar === false || n.comoPoder !== 'padrao';
}

// A habilidade aceita "conjurar como Poder" nesta ficha (capacidade liberada, não vetada e com margem de custo)?
export function habilidadeAceitaComoPoder(ficha, hab) {
    return !!hab && podeConjurarComoPoder(ficha, hab) && getMargemCusto(hab).max > 0;
}

// Alguma das habilidades/magias deste golpe pode ser conjurada como Poder? (decide se a opção aparece)
export function algumaAceitaComoPoder(ficha, habilidades) {
    return (habilidades || []).some(h => habilidadeAceitaComoPoder(ficha, h));
}

// Maior % de benefício que o golpe aceita como Poder (entre as habilidades que aceitam), ou 0.
export function getMargemMaximaComoPoder(ficha, habilidades) {
    return (habilidades || []).filter(h => habilidadeAceitaComoPoder(ficha, h)).reduce((m, h) => Math.max(m, getMargemCusto(h).max), 0);
}

// Devolve um NOVO mapa de configs por habilidade com as opções aplicadas (o original não é alterado).
// `habilidades` = poderes e magias do golpe ({ id, ... }); `skillCfg` = { [id]: { statusUsados, energiaCombustao, comoPoder, percComoPoder } }.
export function aplicarOpcoesNasHabilidades(skillCfg, habilidades, ficha, opcoes) {
    const o = normalizarOpcoesGolpe(opcoes);
    const saida = { ...(skillCfg || {}) };
    (habilidades || []).forEach((h) => {
        if (!h) return;
        const atual = { ...(saida[h.id] || {}) };
        if (o.energia !== 'padrao') atual.energiaCombustao = o.energia;
        if (o.comoPoder !== 'padrao' && habilidadeAceitaComoPoder(ficha, h)) {
            atual.comoPoder = o.comoPoder === 'sim';
            if (atual.comoPoder) atual.percComoPoder = limitarPercComoPoder(h, o.percComoPoder !== undefined ? o.percComoPoder : atual.percComoPoder);
        }
        saida[h.id] = atual;
    });
    return saida;
}

// ⚙️ Técnica Elemental (atalho do Mapa): grava na própria técnica a energia da combustão e o "conjurar como Poder" (+ %), os MESMOS
// campos que a aba Ataque usa (energiaCombustao / comoPoder / percComoPoder). Muta a ficha (rascunho Immer ou cópia solta).
// Energia inválida é ignorada; como Poder só liga onde cabe (capacidade da ficha + técnica não vetada); o % fica na margem da técnica.
export function aplicarConfigNaTecnica(ficha, tecnica, { energiaCombustao, comoPoder, percComoPoder, percCusto } = {}) {
    if (!tecnica) return false;
    // ⇄ Flexível: grava a escolha; Kekkei (fixa): a energia não muda por aqui (core/energiaTecnica.js).
    if (energiaCombustao !== undefined && ENERGIAS_GOLPE.includes(energiaCombustao)) gravarEnergiaNaTecnica(tecnica, energiaCombustao);
    if (comoPoder !== undefined) tecnica.comoPoder = !!comoPoder && habilidadeAceitaComoPoder(ficha, tecnica);
    if (percComoPoder !== undefined) tecnica.percComoPoder = limitarPercComoPoder(tecnica, percComoPoder);
    if (percCusto !== undefined) tecnica.percCusto = limitarPercCusto(tecnica, percCusto);
    return true;
}

// Energia da arma neste golpe.
export function energiaDaArmaNoGolpe(energiaSalva, opcoes) {
    const o = normalizarOpcoesGolpe(opcoes);
    return o.energia !== 'padrao' ? o.energia : energiaSalva;
}

// Frase curta do que foi mudado (aviso na tela).
export function descreverOpcoesGolpe(opcoes) {
    const o = normalizarOpcoesGolpe(opcoes);
    const partes = [];
    if (o.energia !== 'padrao') partes.push(`Energia: ${ROTULO_ENERGIA_GOLPE[o.energia]}`);
    if (!o.debitar) partes.push('sem débito de energia');
    if (o.comoPoder === 'sim') partes.push('conjurado como Poder');
    else if (o.comoPoder === 'nao') partes.push('sem conjurar como Poder');
    return partes.join(' · ');
}
