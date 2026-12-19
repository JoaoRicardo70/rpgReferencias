// ==========================================
// 🌪️ ZONAS NO 3D — o volume que uma Zona de Efeito ocupa no tabuleiro 3D, pela MESMA conta das regras
// (core/hud3D.js dentroDaZona / AcertoFormContext): está dentro quem tem a maior diferença entre x, y e a altura
// convertida pela escala (arredondada para baixo) ≤ raio. No chão isso é o quadrado de (2·raio+1) casas; na altura,
// |Δz| < (raio+1)·escala metros, ou seja (raio+1) casas para cima e para baixo do centro. Só visual.
// Unidades: casas (x, z do chão; altura em casas).
// ==========================================

const numero = (v, padrao = 0) => (Number.isFinite(Number(v)) ? Number(v) : padrao);

// "255,0,60" (o rgb guardado na zona) → '#ff003c'. Inválido: o vermelho padrão das zonas.
export function corDaZona(rgb) {
    const partes = String(rgb || '').split(',').map(p => Number(p.trim()));
    if (partes.length !== 3 || !partes.every(p => Number.isFinite(p))) return '#ff003c';
    return '#' + partes.map(p => Math.max(0, Math.min(255, Math.round(p))).toString(16).padStart(2, '0')).join('');
}

// → { x0, x1, z0, z1, base, topo, centro: [x, altura, z] } em casas (x1/z1 exclusivos), recortado ao tabuleiro;
// null se a zona não tem posição ou fica toda fora do tabuleiro.
export function volumeDaZona(zona, { escala = 1.5, mapSize = 30 } = {}) {
    if (!zona || !Number.isFinite(Number(zona.x)) || !Number.isFinite(Number(zona.y))) return null;
    const r = Math.max(0, Math.floor(numero(zona.raio)));
    const lado = Math.max(1, numero(mapSize, 30));
    const e = numero(escala) > 0 ? numero(escala) : 1.5;
    const cx = Math.round(Number(zona.x)); const cy = Math.round(Number(zona.y));
    const x0 = Math.max(0, cx - r); const x1 = Math.min(lado, cx + r + 1);
    const z0 = Math.max(0, cy - r); const z1 = Math.min(lado, cy + r + 1);
    if (x1 <= x0 || z1 <= z0) return null;
    const alt = Math.max(0, numero(zona.z)) / e; // casas
    const base = Math.max(0, alt - (r + 1));
    const topo = alt + (r + 1);
    return { x0, x1, z0, z1, base, topo, centro: [(x0 + x1) / 2, alt, (z0 + z1) / 2] };
}

// As zonas desta cena, prontas para o 3D: [{ id, nome, cor, volume, duracao }]. `semNome` (quem não distingue o
// que vê, como o Cego com vultos) mostra "?" no lugar do nome. `cenaId: null` = a lista já vem só desta cena.
export function zonasParaO3D(zonas, { cenaId = 'default', escala = 1.5, mapSize = 30, semNome = false } = {}) {
    return (Array.isArray(zonas) ? zonas : [])
        .filter(z => z && (cenaId === null || (z.cenaId || 'default') === (cenaId || 'default')))
        .map((z, i) => {
            const volume = volumeDaZona(z, { escala, mapSize });
            if (!volume) return null;
            return {
                id: z.id ?? `zona-${i}`,
                nome: semNome ? '?' : (z.nome || 'Zona'),
                semNome: !!semNome,
                cor: corDaZona(z.rgb),
                raio: Math.max(0, Math.floor(numero(z.raio))),
                duracao: Number.isFinite(Number(z.duracao)) ? Number(z.duracao) : null,
                volume,
            };
        })
        .filter(Boolean);
}

// A etiqueta: "Névoa Tóxica · raio 3 · 2 turnos".
export function textoDaZona(zona) {
    if (!zona) return '';
    const partes = [zona.nome || 'Zona'];
    if (!zona.semNome) {
        partes.push(`raio ${zona.raio}`);
        if (zona.duracao !== null && zona.duracao !== undefined) partes.push(`${zona.duracao} ${zona.duracao === 1 ? 'turno' : 'turnos'}`);
    }
    return partes.join(' · ');
}

// 🔦 Destaque vindo da lista de zonas do Mestre (passar o mouse): um evento da janela com o id (ou null).
export const EVENTO_DESTAQUE_DA_ZONA = 'rpg:zona-destaque';
export function destacarZona(id) {
    if (typeof window === 'undefined' || typeof window.dispatchEvent !== 'function') return;
    window.dispatchEvent(new CustomEvent(EVENTO_DESTAQUE_DA_ZONA, { detail: { id: id ?? null } }));
}
