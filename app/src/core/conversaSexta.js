// 💬 Junta a conversa deste aparelho (com mensagens que ainda não chegaram à mesa) com a cópia da mesa.
// A cópia da mesa guarda só as últimas mensagens; a deste aparelho pode ser mais longa. Procura onde a da mesa
// se encaixa na local (o maior trecho igual a partir do começo da da mesa) e monta:
//   local até o fim do trecho igual + o que só a mesa tem depois dele + o que só a local tem depois dele.
// Assim: local à frente → fica a local; mesa à frente (outro aparelho escreveu) → entra o que a mesa tem a mais;
// as duas andaram → as da mesa e depois as deste aparelho, sem repetir.
// Duas mensagens são "a mesma" por quem falou + o texto (+ recado): o banco devolve os campos em outra ordem e tira
// os vazios, e um cartão muda de estado (nova → aplicada) sem virar outra mensagem. No trecho igual vale a versão local,
// que é a mais nova.
export function identidadeMensagem(m) {
    if (!m || typeof m !== 'object') return String(m);
    return `${m.role || ''}|${m.tipo || ''}|${m.recadoId || ''}|${typeof m.texto === 'string' ? m.texto : ''}`;
}

// Tira de `extras` as mensagens que já estão em `jaTem` (uma por uma, pela identidade).
function semRepetir(extras, idsExtras, jaTem) {
    const conta = new Map();
    jaTem.forEach((id) => conta.set(id, (conta.get(id) || 0) + 1));
    return extras.filter((msg, k) => {
        const n = conta.get(idsExtras[k]) || 0;
        if (n > 0) { conta.set(idsExtras[k], n - 1); return false; }
        return true;
    });
}

export function juntarConversas(local, mesa) {
    const l = Array.isArray(local) ? local : [];
    const m = Array.isArray(mesa) ? mesa : [];
    if (!m.length) return l;
    if (!l.length) return m;
    const idL = l.map(identidadeMensagem);
    const idM = m.map(identidadeMensagem);
    // Maior trecho igual entre as duas, começando em qualquer ponto de cada uma (o 1º da mesa pode não existir aqui).
    let iL = -1; let iM = -1; let tam = 0;
    for (let j = 0; j < m.length && m.length - j > tam; j += 1) {
        for (let i = 0; i < l.length; i += 1) {
            if (idL[i] !== idM[j]) continue;
            let n = 0;
            while (i + n < l.length && j + n < m.length && idL[i + n] === idM[j + n]) n += 1;
            if (n > tam) { tam = n; iL = i; iM = j; }
        }
    }
    if (tam === 0) return [...m, ...l];
    const fimL = iL + tam;
    const antesDaMesa = semRepetir(m.slice(0, iM), idM.slice(0, iM), idL.slice(0, iL));
    const depoisDaMesa = semRepetir(m.slice(iM + tam), idM.slice(iM + tam), idL.slice(fimL));
    return [...l.slice(0, iL), ...antesDaMesa, ...l.slice(iL, fimL), ...depoisDaMesa, ...l.slice(fimL)];
}
