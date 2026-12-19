// ==========================================
// 📏 RÉGUA DO 3D — mede de um ponto do tabuleiro a outro com a MESMA conta das regras (core/alcance.js,
// distanciaQuadrados: a maior entre x, y e a altura convertida pela escala da cena), para o número da régua ser o
// mesmo que vale no alcance de um golpe ou no movimento. Só visual: nada é gravado.
// Pontos: { x, y } em casas e z em metros (como as posições das regras).
// ==========================================
import { distanciaQuadrados } from './alcance';

const numero = (v) => (Number.isFinite(Number(v)) ? Number(v) : 0);

// Um ponto da régua normalizado (casas inteiras no chão, altura em metros ≥ 0), ou null.
export function pontoDaRegua(p) {
    if (!p || !Number.isFinite(Number(p.x)) || !Number.isFinite(Number(p.y))) return null;
    return { x: Math.round(Number(p.x)), y: Math.round(Number(p.y)), z: Math.max(0, numero(p.z)), nome: p.nome || null };
}

// → { casas, metros, subida (metros, + para cima, − para baixo), alcance, dentro (true/false; null sem alcance) }
// `escala`: metros por casa da cena. `alcance`: o maior alcance da minha ficha em casas (null = não sei).
export function medirRegua(origem, destino, escala = 1.5, alcance = null) {
    const a = pontoDaRegua(origem); const b = pontoDaRegua(destino);
    if (!a || !b) return null;
    const e = numero(escala) > 0 ? numero(escala) : 1.5;
    const casas = distanciaQuadrados(a, b, e);
    const max = Number(alcance);
    const temAlcance = Number.isFinite(max) && max > 0;
    return {
        casas,
        metros: Math.round(casas * e * 10) / 10,
        subida: Math.round((b.z - a.z) * 10) / 10,
        alcance: temAlcance ? max : null,
        dentro: temAlcance ? casas <= max : null,
    };
}

const fmt = (v) => String(v).replace('.', ',');

// O texto da etiqueta: "6 casas · 9 m · ↑ 3 m · ✅ no alcance (8)".
export function textoDaRegua(medida, nomeDoAlvo = null) {
    if (!medida) return '';
    const partes = [`${medida.casas} ${medida.casas === 1 ? 'casa' : 'casas'}`, `${fmt(medida.metros)} m`];
    if (medida.subida > 0) partes.push(`↑ ${fmt(medida.subida)} m`);
    else if (medida.subida < 0) partes.push(`↓ ${fmt(-medida.subida)} m`);
    if (medida.dentro === true) partes.push(`✅ no alcance (${medida.alcance})`);
    else if (medida.dentro === false) partes.push(`❌ fora do alcance (${medida.alcance})`);
    return nomeDoAlvo ? `até ${nomeDoAlvo}: ${partes.join(' · ')}` : partes.join(' · ');
}

// A tecla R liga/desliga a régua (sem Ctrl/Alt/Meta, e não quando se escreve num campo).
export function teclaDaRegua(e) {
    if (!e || e.ctrlKey || e.altKey || e.metaKey || e.repeat) return false;
    const alvo = e.target;
    const tag = alvo && alvo.tagName ? String(alvo.tagName).toUpperCase() : '';
    if (tag === 'INPUT' || tag === 'TEXTAREA' || tag === 'SELECT' || (alvo && alvo.isContentEditable)) return false;
    return e.code === 'KeyR';
}
