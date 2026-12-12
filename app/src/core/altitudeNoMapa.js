// 🕊️ Altitude no Mapa: o campo Z (em metros) diz a que altura o personagem vai ficar no próximo movimento.
// Funções puras, usadas pelo 2D e pelo 3D.

// O valor do campo Z como número inteiro de metros (vazio ou inválido vale 0, como no movimento).
export function altitudeDoCampo(valor) {
    const n = parseInt(valor, 10);
    return Number.isFinite(n) ? n : 0;
}

// Subir ou descer sem sair da casa: devolve { x, y, de, para } quando quem se move está no Mapa e o campo Z
// pede uma altura diferente da atual; senão null.
export function vooNaMesmaCasa(posicao, valorDoCampo) {
    if (!posicao || posicao.x === undefined || posicao.x === null) return null;
    const de = Number(posicao.z) || 0;
    const para = altitudeDoCampo(valorDoCampo);
    if (de === para) return null;
    return { x: posicao.x, y: posicao.y ?? 0, de, para };
}

// Texto do botão ao lado do campo Z.
export function textoDoBotaoDeVoo(voo) {
    if (!voo) return '';
    if (voo.para === 0) return '🛬 Pousar aqui';
    return voo.para > voo.de ? '🕊️ Voar aqui' : '⬇️ Descer aqui';
}
