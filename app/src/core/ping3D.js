// ==========================================
// 📍 "OLHEM AQUI" — um jogador (ou o Mestre) marca uma casa do tabuleiro 3D e todo mundo vê por alguns segundos uma
// coluna de luz e ondas no chão com o nome de quem marcou. Só um aviso visual: não move ninguém nem muda regras.
// Cada pessoa tem um ping só (o último) em cenario.pings[nome]; cada um é mostrado por DURACAO_DO_PING a partir de
// quando CHEGOU aqui (não do relógio de quem marcou, que pode estar adiantado ou atrasado).
// ==========================================

export const DURACAO_DO_PING = 5000; // ms na tela
export const INTERVALO_ENTRE_PINGS = 1500; // ms: no máximo um ping por pessoa nesse tempo (poupa o Firebase)
export const PING_VELHO = 5 * 60 * 1000; // ms: ping com mais idade que isso pelo relógio de quem marcou (folga grande: relógios de PC erram) não aparece

const inteiro = (v) => (Number.isFinite(Number(v)) ? Math.round(Number(v)) : null);

// O ping a gravar. null se faltar a casa ou quem marcou.
export function criarPing({ autor, cenaId, x, y, z = 0, agora = Date.now(), sorteio = Math.random() } = {}) {
    const cx = inteiro(x); const cy = inteiro(y);
    if (!autor || cx === null || cy === null) return null;
    return {
        id: `ping_${Math.floor(agora).toString(36)}_${Math.floor(sorteio * 1e6).toString(36)}`,
        autor: String(autor),
        cenaId: cenaId || 'default',
        x: cx, y: cy, z: Math.max(0, Number(z) || 0),
        ts: Math.floor(agora),
    };
}

// Pode marcar de novo? (o último ping desta pessoa foi há pelo menos INTERVALO_ENTRE_PINGS)
export function podePingar(ultimoEm, agora = Date.now(), intervalo = INTERVALO_ENTRE_PINGS) {
    return !Number.isFinite(Number(ultimoEm)) || agora - Number(ultimoEm) >= intervalo;
}

// Atualiza quando cada ping chegou aqui: { [id]: chegouEm }. Na PRIMEIRA vez (`chegadas` ainda null: o tabuleiro
// acabou de abrir) tudo o que já existia conta como velho; depois, cada id novo conta de agora, seja qual for a hora
// de quem marcou (relógios de PC erram). Só um ping absurdamente velho ao chegar (PING_VELHO) fica de fora.
// Nada novo: devolve o mesmo objeto. Ids que já não existem saem.
export function registrarChegadas(chegadas, pings, agora = Date.now()) {
    const lista = Object.values(pings || {}).filter(p => p && p.id);
    if (!chegadas) {
        const base = {};
        lista.forEach(p => { base[p.id] = -Infinity; });
        return base;
    }
    const ids = new Set(lista.map(p => p.id));
    const novos = lista.filter(p => chegadas[p.id] === undefined);
    const sobrando = Object.keys(chegadas).some(id => !ids.has(id));
    if (novos.length === 0 && !sobrando) return chegadas;
    const novo = {};
    Object.keys(chegadas).forEach(id => { if (ids.has(id)) novo[id] = chegadas[id]; });
    novos.forEach(p => { novo[p.id] = Math.abs(agora - (Number(p.ts) || 0)) > PING_VELHO ? -Infinity : agora; });
    return novo;
}

// Os pings para mostrar agora nesta cena: [{ ...ping, chegouEm, idade (ms), fracao (0 → 1 até sumir) }].
export function pingsAtivos(pings, chegadas, cenaId = 'default', agora = Date.now()) {
    return Object.values(pings || {})
        .filter(p => p && p.id && Number.isFinite(Number(p.x)) && Number.isFinite(Number(p.y)) && (p.cenaId || 'default') === (cenaId || 'default'))
        .map(p => {
            const chegouEm = chegadas ? chegadas[p.id] : undefined;
            if (!Number.isFinite(chegouEm)) return null;
            const idade = agora - chegouEm;
            if (idade < 0 || idade > DURACAO_DO_PING) return null;
            return { ...p, x: Number(p.x), y: Number(p.y), z: Math.max(0, Number(p.z) || 0), chegouEm, idade, fracao: idade / DURACAO_DO_PING };
        })
        .filter(Boolean)
        .sort((a, b) => a.chegouEm - b.chegouEm);
}

// A tecla G marca (sem Ctrl/Alt/Meta, sem repetir segurando, e não escrevendo num campo).
export function teclaDoPing(e) {
    if (!e || e.ctrlKey || e.altKey || e.metaKey || e.repeat) return false;
    const alvo = e.target;
    const tag = alvo && alvo.tagName ? String(alvo.tagName).toUpperCase() : '';
    if (tag === 'INPUT' || tag === 'TEXTAREA' || tag === 'SELECT' || (alvo && alvo.isContentEditable)) return false;
    return e.code === 'KeyG';
}
