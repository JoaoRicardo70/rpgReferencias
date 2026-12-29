// ==========================================
// 🎧 MICROFONE E FONE PREFERIDOS (por aparelho, no localStorage).
//
// Guarda o deviceId E o nome do aparelho: o id muda quando o navegador "esquece" a permissão ou
// num navegador novo, e aí o nome ainda acha o mesmo microfone/fone. Sem preferência, a chamada usa o
// microfone do sistema (fora os de "mixagem"/virtuais) e a primeira saída.
// ==========================================

export const CHAVE_MIC = 'rpgMicPreferido';
export const CHAVE_FONE = 'rpgFonePreferido';

// Entradas que não são microfone de verdade (capturam o som do PC).
export const BLACKLIST_MIC = ['mixagem', 'stereo mix', 'wave out', 'loopback', 'virtual', 'cable', 'voicemeeter', 'what u hear', 'monitor', 'wasapi'];

export function micEhVirtual(rotulo) {
    const r = String(rotulo || '').toLowerCase();
    return !!r && BLACKLIST_MIC.some(b => r.includes(b));
}

// Primeiro microfone de verdade da lista (ou o primeiro, se todos parecerem virtuais).
export function encontrarMelhorMic(audioInputs) {
    const lista = Array.isArray(audioInputs) ? audioInputs : [];
    for (const mic of lista) {
        if (mic && mic.label && !micEhVirtual(mic.label)) return mic.deviceId;
    }
    return (lista[0] && lista[0].deviceId) || null;
}

export function lerDispositivoPreferido(chave) {
    try {
        const bruto = localStorage.getItem(chave);
        if (!bruto) return null;
        const d = JSON.parse(bruto);
        return d && typeof d === 'object' && (d.deviceId || d.label) ? { deviceId: String(d.deviceId || ''), label: String(d.label || '') } : null;
    } catch (e) { return null; }
}

// dispositivo = { deviceId, label } | null (null ou deviceId vazio = "Padrão do sistema", apaga a preferência).
export function salvarDispositivoPreferido(chave, dispositivo) {
    try {
        if (!dispositivo || !dispositivo.deviceId || dispositivo.deviceId === 'default') localStorage.removeItem(chave);
        else localStorage.setItem(chave, JSON.stringify({ deviceId: String(dispositivo.deviceId), label: String(dispositivo.label || '') }));
    } catch (e) { /* sem localStorage */ }
}

// O deviceId do aparelho preferido na lista atual: pelo id e, se o id mudou, pelo nome. null se não estiver ligado.
export function acharDispositivo(lista, preferido) {
    if (!preferido || !Array.isArray(lista)) return null;
    if (preferido.deviceId) {
        const porId = lista.find(d => d && d.deviceId === preferido.deviceId);
        if (porId) return porId.deviceId;
    }
    const nome = String(preferido.label || '').trim().toLowerCase();
    if (nome) {
        const porNome = lista.find(d => d && String(d.label || '').trim().toLowerCase() === nome);
        if (porNome) return porNome.deviceId;
    }
    return null;
}

// Qual microfone a chamada deve usar: o preferido (se ligado); senão o que o navegador abriu, a não ser que
// seja uma entrada virtual (aí o melhor microfone de verdade).
export function micParaUsar(audioInputs, preferido, atualId) {
    const lista = Array.isArray(audioInputs) ? audioInputs : [];
    const escolhido = acharDispositivo(lista, preferido);
    if (escolhido) return escolhido;
    const atual = lista.find(d => d && d.deviceId === atualId);
    if (atual && !micEhVirtual(atual.label)) return atual.deviceId;
    return encontrarMelhorMic(lista) || atualId || null;
}

// Qual saída a chamada deve usar: a preferida (se ligada); senão a primeira da lista ('' = a do sistema).
export function foneParaUsar(audioOutputs, preferido) {
    const lista = Array.isArray(audioOutputs) ? audioOutputs : [];
    return acharDispositivo(lista, preferido) || (lista[0] && lista[0].deviceId) || '';
}

// O navegador deixa escolher a saída de áudio? (Chrome/Edge sim; Firefox/Safari em geral não.)
export function podeEscolherSaida() {
    return typeof HTMLMediaElement !== 'undefined' && typeof HTMLMediaElement.prototype.setSinkId === 'function';
}

// Nome do aparelho pela lista (para guardar junto com o id).
export function rotuloDoDispositivo(lista, deviceId) {
    const d = (Array.isArray(lista) ? lista : []).find(x => x && x.deviceId === deviceId);
    return d ? String(d.label || '') : '';
}

// { deviceId: { ideal } } do microfone escolhido, para abrir fora da chamada (Sexta-Feira); vazio = o padrão do sistema.
export function deviceIdPreferido() {
    const mic = lerDispositivoPreferido(CHAVE_MIC);
    return mic && mic.deviceId ? { deviceId: { ideal: mic.deviceId } } : {};
}
