// ==========================================
// 🔑 CHAVES DE push() DO FIREBASE x INSTANTE — lógica pura e leve (sem depender da Sexta-Feira).
// Toda chave criada por push() começa com o instante da criação (8 caracteres em base 64): chaveFirebaseDoInstante gera a
// menor chave daquele instante (para consultas com startAt) e instanteDaChaveFirebase lê o horário de volta.
// Mora aqui (e não só em core/sextaFeiraSessao.js, que reexporta) para o carregamento inicial do app não puxar a Sexta inteira.
// ==========================================
const ALFABETO_PUSH = '-0123456789ABCDEFGHIJKLMNOPQRSTUVWXYZ_abcdefghijklmnopqrstuvwxyz';

// Menor chave de push() possível no instante `ms` (os 12 caracteres aleatórios no mínimo).
export function chaveFirebaseDoInstante(ms) {
    let t = Math.max(0, Math.floor(Number(ms) || 0));
    let prefixo = '';
    for (let i = 0; i < 8; i++) {
        prefixo = ALFABETO_PUSH.charAt(t % 64) + prefixo;
        t = Math.floor(t / 64);
    }
    return prefixo + '-'.repeat(12);
}

// Instante (ms) em que uma chave de push() foi criada, ou null se não parecer uma.
export function instanteDaChaveFirebase(chave) {
    if (typeof chave !== 'string' || chave.length < 8) return null;
    let t = 0;
    for (let i = 0; i < 8; i++) {
        const v = ALFABETO_PUSH.indexOf(chave.charAt(i));
        if (v < 0) return null;
        t = t * 64 + v;
    }
    return t;
}
