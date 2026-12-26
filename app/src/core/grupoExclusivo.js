// ==========================================
// 🔀 SÓ UM POR VEZ — lógica pura. Poderes, Formas e Habilidades com o mesmo `poder.grupoExclusivo` (texto livre: "Espíritos",
// "Posturas") não ficam ligados juntos: ligar um desliga os outros do grupo. Quem liga e desliga é core/custoPorTurno.js e o
// togglePoder (components/poderes/PoderesFormContext.jsx).
// ==========================================
import { acharPoder, acharTecnica, normalizarRequisitos, semAcento } from './requisitosHabilidade.js';
import { conflitoDeFusao } from './fusao.js';

export const LIMITE_GRUPO_EXCLUSIVO = 40;

const listaPoderes = (ficha) => (ficha && Array.isArray(ficha.poderes) ? ficha.poderes.filter(p => p && typeof p === 'object') : []);

export const normalizarGrupoExclusivo = (v) => (typeof v === 'string' ? v.replace(/\s+/g, ' ').trim().slice(0, LIMITE_GRUPO_EXCLUSIVO) : '');

const chaveGrupo = (p) => semAcento(normalizarGrupoExclusivo(p && p.grupoExclusivo));

// Ids de tudo que `poder` precisa ter ligado, direto ou em cadeia (B exige C, que exige A; C pode ser uma Técnica equipada).
// A referência pode ter só o nome.
function exigidosPor(ficha, poder) {
    const ids = new Set();
    const vistas = new Set();
    const fila = [poder];
    while (fila.length) {
        normalizarRequisitos(fila.pop().requisitos).forEach((r) => {
            if (r.tipo !== 'ligado') return;
            if (r.ref.tipo === 'tecnica') {
                const t = acharTecnica(ficha, r.ref.id, r.ref.nome);
                if (t && !vistas.has(t)) { vistas.add(t); fila.push(t); }
                return;
            }
            const p = acharPoder(ficha, r.ref.id, r.ref.nome);
            if (!p || ids.has(String(p.id))) return;
            ids.add(String(p.id));
            fila.push(p);
        });
    }
    return ids;
}

// Os ligados que precisam sair quando `poder` liga: os do mesmo grupo e, numa Fusão (core/fusao.js), o que tem origem em comum com ela. O que ele exige ligado fica: sem ele, o próprio desligaria.
export function ligadosDoMesmoGrupo(ficha, poder) {
    const grupo = chaveGrupo(poder);
    const rivais = listaPoderes(ficha).filter(p => p.ativa && String(p.id) !== String(poder.id) && ((grupo && chaveGrupo(p) === grupo) || conflitoDeFusao(ficha, poder, p)));
    if (rivais.length === 0) return [];
    const exigidos = exigidosPor(ficha, poder);
    return rivais.filter(p => !exigidos.has(String(p.id)));
}

// Nomes de grupo já usados na ficha, sem repetir.
export function gruposDaFicha(ficha) {
    const vistos = new Map();
    listaPoderes(ficha).forEach((p) => { const k = chaveGrupo(p); if (k && !vistos.has(k)) vistos.set(k, normalizarGrupoExclusivo(p.grupoExclusivo)); });
    return [...vistos.values()].sort((a, b) => a.localeCompare(b, 'pt-BR'));
}

// Nomes dos outros itens do grupo (ligados ou não), para o cartão.
export function companheirosDeGrupo(ficha, poder) {
    const grupo = chaveGrupo(poder);
    return grupo ? listaPoderes(ficha).filter(p => String(p.id) !== String(poder.id) && chaveGrupo(p) === grupo).map(p => p.nome || 'Sem nome') : [];
}
